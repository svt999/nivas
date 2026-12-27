-- 0025_expense_functions (006): expense RPCs, month spending, history, support read.
-- research R1, R2, R7, R8; contracts/database-api.md. Money is whole paise.

-- ---------------------------------------------------------------------------
-- Rupee text/numeric → whole paise. > 0 and at most 2 decimals, else INVALID_AMOUNT.
-- ---------------------------------------------------------------------------
create or replace function public.amount_to_paise(p_amount numeric)
returns bigint
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_amount is null or p_amount <= 0 or p_amount <> round(p_amount, 2)
     or p_amount >= 1000000000000 then
    perform public.raise_app_error('INVALID_AMOUNT');
  end if;
  return (p_amount * 100)::bigint;
end;
$$;

-- ---------------------------------------------------------------------------
-- Field validation shared by add and update.
-- ---------------------------------------------------------------------------
create or replace function public.expense_check_fields(
  p_apartment_id uuid, p_block_id uuid, p_month date, p_category text, p_amount numeric,
  p_expense_date date, p_note text, p_receipt_path text)
returns table (amount_paise bigint, note text, receipt_path text)
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_path text := nullif(btrim(coalesce(p_receipt_path, '')), '');
begin
  if p_month is null or p_expense_date is null
     or p_month <> date_trunc('month', p_month)::date
     or date_trunc('month', p_expense_date)::date <> p_month then
    perform public.raise_app_error('DATE_OUT_OF_MONTH');
  end if;
  if p_category is null or p_category not in
     ('common_electricity', 'watchman_salary', 'mops', 'phenyl', 'repairs', 'other') then
    perform public.raise_app_error('INVALID_CATEGORY');
  end if;
  if v_note is not null and char_length(v_note) > 500 then
    perform public.raise_app_error('INVALID_NOTE');
  end if;
  if p_category = 'other' and v_note is null then
    perform public.raise_app_error('NOTE_REQUIRED');
  end if;
  -- Receipts must live under this block's folder in the receipts bucket (research R7).
  if v_path is not null and v_path !~ ('^' || p_apartment_id::text || '/' || p_block_id::text
                                        || '/[A-Za-z0-9_-]{1,80}\.jpg$') then
    perform public.raise_app_error('INVALID_RECEIPT_PATH');
  end if;

  return query select public.amount_to_paise(p_amount), v_note, v_path;
end;
$$;

-- ---------------------------------------------------------------------------
-- add / update / delete (SECURITY INVOKER: RLS and the closed-month trigger still apply)
-- ---------------------------------------------------------------------------
create or replace function public.add_expense(
  p_block_id uuid, p_month date, p_category text, p_amount numeric, p_expense_date date,
  p_note text default null, p_receipt_path text default null)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_apartment uuid;
  v_f record;
  v_id uuid;
begin
  if p_block_id is null or not public.is_block_admin(p_block_id) then
    perform public.raise_not_allowed();
  end if;
  select b.apartment_id into v_apartment from public.blocks b where b.id = p_block_id;

  select * into v_f from public.expense_check_fields(
    v_apartment, p_block_id, p_month, p_category, p_amount, p_expense_date, p_note, p_receipt_path);

  insert into public.expenses
    (apartment_id, block_id, category, amount_paise, expense_date, note, receipt_path)
  values (v_apartment, p_block_id, p_category, v_f.amount_paise, p_expense_date, v_f.note, v_f.receipt_path)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.update_expense(
  p_expense_id uuid, p_month date, p_category text, p_amount numeric, p_expense_date date,
  p_note text default null, p_receipt_path text default null)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_row record;
  v_f record;
begin
  select e.apartment_id, e.block_id into v_row from public.expenses e where e.id = p_expense_id;
  if v_row.block_id is null then
    perform public.raise_app_error('NOT_FOUND');
  end if;
  if not public.is_block_admin(v_row.block_id) then
    perform public.raise_not_allowed();
  end if;

  select * into v_f from public.expense_check_fields(
    v_row.apartment_id, v_row.block_id, p_month, p_category, p_amount, p_expense_date, p_note,
    p_receipt_path);

  update public.expenses
     set category = p_category,
         amount_paise = v_f.amount_paise,
         expense_date = p_expense_date,
         note = v_f.note,
         receipt_path = v_f.receipt_path
   where id = p_expense_id;
end;
$$;

create or replace function public.delete_expense(p_expense_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_block uuid;
begin
  select e.block_id into v_block from public.expenses e where e.id = p_expense_id;
  if v_block is null then
    perform public.raise_app_error('NOT_FOUND');
  end if;
  if not public.is_block_admin(v_block) then
    perform public.raise_not_allowed();
  end if;
  delete from public.expenses where id = p_expense_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Month spending (research R2). Items: one row per expense; feature 006 US2 adds paid AMCs.
-- Totals: zero-filled per category plus the month total, exact integer sums.
-- ---------------------------------------------------------------------------
create or replace function public.block_month_spending_items(p_block_id uuid, p_month date)
returns table (
  item_id uuid,
  source text,
  category text,
  item_date date,
  amount_paise bigint,
  note text,
  vendor text,
  receipt_path text)
language sql
stable
security invoker
set search_path = ''
as $$
  select e.id, 'expense'::text, e.category, e.expense_date, e.amount_paise, e.note, null::text,
         e.receipt_path
    from public.expenses e
   where e.block_id = p_block_id
     and e.expense_date >= date_trunc('month', p_month)::date
     and e.expense_date < (date_trunc('month', p_month) + interval '1 month')::date
   order by e.expense_date, e.created_at;
$$;

create or replace function public.block_month_spending_totals(p_block_id uuid, p_month date)
returns table (category text, total_paise bigint, month_total_paise bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  with items as (
    select i.category, i.amount_paise from public.block_month_spending_items(p_block_id, p_month) i
  ), cats as (
    select c.category, c.ord
      from unnest(array['common_electricity', 'watchman_salary', 'mops', 'phenyl', 'repairs',
                        'other', 'lift_amc', 'generator_amc']) with ordinality as c(category, ord)
  )
  select c.category,
         coalesce((select sum(i.amount_paise) from items i where i.category = c.category), 0)::bigint,
         (select coalesce(sum(i.amount_paise), 0) from items i)::bigint
    from cats c
   order by c.ord;
$$;

-- ---------------------------------------------------------------------------
-- History for expenses and AMCs, including deleted rows (the audit log outlives the rows).
-- ---------------------------------------------------------------------------
create or replace function public.spending_history(p_block_id uuid, p_limit integer default 50)
returns table (
  id bigint,
  table_name text,
  row_id uuid,
  action text,
  created_at timestamptz,
  actor_email text,
  old_values jsonb,
  new_values jsonb)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_block_id is null or not public.is_block_admin(p_block_id) then
    perform public.raise_not_allowed();
  end if;
  return query
    select a.id, a.table_name, a.row_id, a.action, a.created_at, u.email::text, a.old_values,
           a.new_values
      from public.audit_log a
      left join auth.users u on u.id = a.actor_id
     where a.table_name in ('expenses', 'amc_contracts') and a.block_id = p_block_id
     order by a.created_at desc, a.id desc
     limit least(greatest(coalesce(p_limit, 50), 1), 200);
end;
$$;

-- ---------------------------------------------------------------------------
-- Super admin: totals only, under an active support grant, always logged (Principle V).
-- ---------------------------------------------------------------------------
create or replace function public.support_read_block_spending(p_block_id uuid, p_month date)
returns table (category text, total_paise bigint, month_total_paise bigint)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_apartment uuid;
  v_grant uuid;
begin
  select b.apartment_id into v_apartment from public.blocks b where b.id = p_block_id;
  if v_apartment is null or not public.has_support_access(v_apartment) then
    perform public.raise_not_allowed();
  end if;

  select s.id into v_grant
    from public.support_access s
   where s.apartment_id = v_apartment and s.revoked_at is null and now() < s.expires_at
   limit 1;

  insert into public.support_access_log (apartment_id, support_access_id, event, actor_id, detail)
  values (v_apartment, v_grant, 'used', auth.uid(),
          jsonb_build_object('read', 'block_month_spending', 'block_id', p_block_id, 'month', p_month));

  return query select * from public.block_month_spending_totals(p_block_id, p_month);
end;
$$;

revoke execute on function public.amount_to_paise(numeric) from public, anon;
revoke execute on function public.expense_check_fields(uuid, uuid, date, text, numeric, date, text, text)
  from public, anon;
revoke execute on function public.add_expense(uuid, date, text, numeric, date, text, text) from public, anon;
revoke execute on function public.update_expense(uuid, date, text, numeric, date, text, text) from public, anon;
revoke execute on function public.delete_expense(uuid) from public, anon;
revoke execute on function public.block_month_spending_items(uuid, date) from public, anon;
revoke execute on function public.block_month_spending_totals(uuid, date) from public, anon;
revoke execute on function public.spending_history(uuid, integer) from public, anon;
revoke execute on function public.support_read_block_spending(uuid, date) from public, anon;

grant execute on function public.add_expense(uuid, date, text, numeric, date, text, text) to authenticated;
grant execute on function public.update_expense(uuid, date, text, numeric, date, text, text) to authenticated;
grant execute on function public.delete_expense(uuid) to authenticated;
grant execute on function public.block_month_spending_items(uuid, date) to authenticated;
grant execute on function public.block_month_spending_totals(uuid, date) to authenticated;
grant execute on function public.spending_history(uuid, integer) to authenticated;
grant execute on function public.support_read_block_spending(uuid, date) to authenticated;
