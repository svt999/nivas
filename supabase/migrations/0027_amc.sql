-- 0027_amc (006 US2): lift/generator maintenance contracts, paid in full on a payment date that is
-- independent of the contract term; a paid AMC counts as spending in its payment month only.
-- research R2–R6; data-model.md § amc_contracts; spec clarifications 2026-12-27.

create table public.amc_contracts (
  id            uuid primary key default gen_random_uuid(),
  apartment_id  uuid not null,
  block_id      uuid not null,
  amc_type      text not null check (amc_type in ('lift', 'generator')),
  vendor        text not null check (vendor = btrim(vendor) and char_length(vendor) between 1 and 100),
  start_date    date not null,
  end_date      date not null,
  amount_paise  bigint not null check (amount_paise > 0),
  note          text check (note is null or (note = btrim(note) and char_length(note) between 1 and 500)),
  paid_on       date,
  created_by    uuid references auth.users (id) on delete set null default auth.uid(),
  created_at    timestamptz not null default clock_timestamp(),
  updated_at    timestamptz not null default now(),
  constraint amc_contracts_term check (end_date > start_date),
  constraint amc_contracts_block_fk
    foreign key (apartment_id, block_id) references public.blocks (apartment_id, id) on delete restrict
);

create index amc_contracts_block_type_end_idx on public.amc_contracts (block_id, amc_type, end_date);
create index amc_contracts_block_paid_idx on public.amc_contracts (block_id, paid_on);

create trigger amc_contracts_set_updated_at before update on public.amc_contracts
  for each row execute function public.set_updated_at();
create trigger amc_contracts_audit after insert or update or delete on public.amc_contracts
  for each row execute function public.audit_row_change();

-- Closed months (Principle VIII, research R4): only changes that move money in or out of a month
-- are refused — the payment date, the amount, or the type (its spending category) of a paid
-- contract. Start/end dates, vendor and note never change any month's spending.
create or replace function public.amc_guard_closed_month()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.paid_on is not null
       and public.month_is_closed(new.block_id, date_trunc('month', new.paid_on)::date) then
      perform public.raise_app_error('MONTH_CLOSED');
    end if;
  elsif tg_op = 'DELETE' then
    if old.paid_on is not null
       and public.month_is_closed(old.block_id, date_trunc('month', old.paid_on)::date) then
      perform public.raise_app_error('MONTH_CLOSED');
    end if;
  elsif old.paid_on is distinct from new.paid_on
        or old.amount_paise is distinct from new.amount_paise
        or old.amc_type is distinct from new.amc_type then
    if old.paid_on is not null
       and public.month_is_closed(old.block_id, date_trunc('month', old.paid_on)::date) then
      perform public.raise_app_error('MONTH_CLOSED');
    end if;
    if new.paid_on is not null
       and public.month_is_closed(new.block_id, date_trunc('month', new.paid_on)::date) then
      perform public.raise_app_error('MONTH_CLOSED');
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

create trigger amc_contracts_guard_closed_month
  before insert or update or delete on public.amc_contracts
  for each row execute function public.amc_guard_closed_month();

alter table public.amc_contracts enable row level security;
revoke all on table public.amc_contracts from anon;
grant select, insert, update, delete on table public.amc_contracts to authenticated;
grant all on table public.amc_contracts to service_role;

-- Block members read; only the block admin (or the apartment admin) writes. The super admin has no
-- table policy: date corrections go through update_amc_dates() under a support grant.
create policy amc_contracts_select on public.amc_contracts
  for select to authenticated using ((select public.is_block_member(block_id)));
create policy amc_contracts_insert on public.amc_contracts
  for insert to authenticated with check ((select public.is_block_admin(block_id)));
create policy amc_contracts_update on public.amc_contracts
  for update to authenticated
  using ((select public.is_block_admin(block_id)))
  with check ((select public.is_block_admin(block_id)));
create policy amc_contracts_delete on public.amc_contracts
  for delete to authenticated using ((select public.is_block_admin(block_id)));

-- ---------------------------------------------------------------------------
-- Field validation shared by add and update.
-- ---------------------------------------------------------------------------
create or replace function public.amc_check_fields(
  p_amc_type text, p_vendor text, p_start_date date, p_end_date date, p_amount numeric, p_note text)
returns table (amount_paise bigint, vendor text, note text)
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_vendor text := btrim(coalesce(p_vendor, ''));
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if p_amc_type is null or p_amc_type not in ('lift', 'generator') then
    perform public.raise_app_error('INVALID_AMC_TYPE');
  end if;
  if char_length(v_vendor) not between 1 and 100 then
    perform public.raise_app_error('INVALID_VENDOR');
  end if;
  if p_start_date is null or p_end_date is null or p_end_date <= p_start_date then
    perform public.raise_app_error('INVALID_DATES');
  end if;
  if v_note is not null and char_length(v_note) > 500 then
    perform public.raise_app_error('INVALID_NOTE');
  end if;
  return query select public.amount_to_paise(p_amount), v_vendor, v_note;
end;
$$;

-- Loads a contract visible to the caller and checks they may change it (invoker RPCs).
create or replace function public.amc_for_admin(p_amc_id uuid)
returns public.amc_contracts
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_row public.amc_contracts;
begin
  select * into v_row from public.amc_contracts c where c.id = p_amc_id;
  if v_row.id is null then
    perform public.raise_app_error('NOT_FOUND');
  end if;
  if not public.is_block_admin(v_row.block_id) then
    perform public.raise_not_allowed();
  end if;
  return v_row;
end;
$$;

-- ---------------------------------------------------------------------------
-- add / update / mark paid / mark unpaid / delete (SECURITY INVOKER: RLS and triggers apply)
-- ---------------------------------------------------------------------------
create or replace function public.add_amc(
  p_block_id uuid, p_amc_type text, p_vendor text, p_start_date date, p_end_date date,
  p_amount numeric, p_note text default null)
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
  select * into v_f from public.amc_check_fields(p_amc_type, p_vendor, p_start_date, p_end_date, p_amount, p_note);

  insert into public.amc_contracts
    (apartment_id, block_id, amc_type, vendor, start_date, end_date, amount_paise, note)
  values (v_apartment, p_block_id, p_amc_type, v_f.vendor, p_start_date, p_end_date, v_f.amount_paise, v_f.note)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.update_amc(
  p_amc_id uuid, p_amc_type text, p_vendor text, p_start_date date, p_end_date date,
  p_amount numeric, p_note text default null)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_f record;
begin
  perform public.amc_for_admin(p_amc_id);
  select * into v_f from public.amc_check_fields(p_amc_type, p_vendor, p_start_date, p_end_date, p_amount, p_note);
  update public.amc_contracts
     set amc_type = p_amc_type,
         vendor = v_f.vendor,
         start_date = p_start_date,
         end_date = p_end_date,
         amount_paise = v_f.amount_paise,
         note = v_f.note
   where id = p_amc_id;
end;
$$;

-- Paid in full on p_paid_on. When paid after the term ended, the app pre-fills a new term starting
-- on the payment date (FR-007a) and passes it here; omitted dates keep the current term.
create or replace function public.mark_amc_paid(
  p_amc_id uuid, p_paid_on date, p_start_date date default null, p_end_date date default null)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_row public.amc_contracts;
  v_start date;
  v_end date;
begin
  v_row := public.amc_for_admin(p_amc_id);
  if v_row.paid_on is not null then
    perform public.raise_app_error('ALREADY_PAID');
  end if;
  if p_paid_on is null then
    perform public.raise_app_error('INVALID_DATES');
  end if;
  v_start := coalesce(p_start_date, v_row.start_date);
  v_end := coalesce(p_end_date, v_row.end_date);
  if v_end <= v_start then
    perform public.raise_app_error('INVALID_DATES');
  end if;
  update public.amc_contracts
     set paid_on = p_paid_on, start_date = v_start, end_date = v_end
   where id = p_amc_id;
end;
$$;

create or replace function public.mark_amc_unpaid(p_amc_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_row public.amc_contracts;
begin
  v_row := public.amc_for_admin(p_amc_id);
  if v_row.paid_on is null then
    perform public.raise_app_error('NOT_PAID');
  end if;
  update public.amc_contracts set paid_on = null where id = p_amc_id;
end;
$$;

create or replace function public.delete_amc(p_amc_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform public.amc_for_admin(p_amc_id);
  delete from public.amc_contracts where id = p_amc_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Date corrections (FR-007b, research R5). Block admin and apartment admin always; the super admin
-- only while the apartment has granted support access, and every such use is logged. SECURITY
-- DEFINER so the super admin needs no table policy; the closed-month and audit triggers still run.
-- ---------------------------------------------------------------------------
create or replace function public.update_amc_dates(
  p_amc_id uuid, p_start_date date, p_end_date date, p_paid_on date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.amc_contracts;
  v_grant uuid;
begin
  select * into v_row from public.amc_contracts c where c.id = p_amc_id;
  if v_row.id is null then
    perform public.raise_app_error('NOT_FOUND');
  end if;

  if not public.is_block_admin(v_row.block_id) then
    if not public.has_support_access(v_row.apartment_id) then
      perform public.raise_not_allowed();
    end if;
    select s.id into v_grant
      from public.support_access s
     where s.apartment_id = v_row.apartment_id and s.revoked_at is null and now() < s.expires_at
     limit 1;
    insert into public.support_access_log (apartment_id, support_access_id, event, actor_id, detail)
    values (v_row.apartment_id, v_grant, 'used', auth.uid(),
            jsonb_build_object('action', 'update_amc_dates', 'amc_id', p_amc_id, 'block_id', v_row.block_id));
  end if;

  if p_start_date is null or p_end_date is null or p_end_date <= p_start_date then
    perform public.raise_app_error('INVALID_DATES');
  end if;

  update public.amc_contracts
     set start_date = p_start_date, end_date = p_end_date, paid_on = p_paid_on
   where id = p_amc_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Contracts with status in India time (research R6). p_today is for tests; the app omits it.
-- ---------------------------------------------------------------------------
create or replace function public.list_amc_contracts(p_block_id uuid, p_today date default null)
returns table (
  id uuid,
  block_id uuid,
  amc_type text,
  vendor text,
  start_date date,
  end_date date,
  amount_paise bigint,
  note text,
  paid_on date,
  status text,
  days_left integer,
  is_superseded boolean)
language sql
stable
security invoker
set search_path = ''
as $$
  with t as (select coalesce(p_today, public.today_ist()) as today)
  select c.id, c.block_id, c.amc_type, c.vendor, c.start_date, c.end_date, c.amount_paise, c.note,
         c.paid_on,
         case when t.today < c.start_date then 'upcoming'
              when t.today > c.end_date then 'ended'
              when c.end_date - t.today <= 30 then 'ending_soon'
              else 'active' end,
         (c.end_date - t.today)::integer,
         exists (select 1 from public.amc_contracts o
                  where o.block_id = c.block_id and o.amc_type = c.amc_type and o.end_date > c.end_date)
    from public.amc_contracts c cross join t
   where c.block_id = p_block_id
   order by c.amc_type, c.end_date desc, c.created_at desc;
$$;

-- Super admin: the block's contracts (to find the one to correct), under a grant, logged.
create or replace function public.support_list_amc_contracts(p_block_id uuid)
returns table (
  id uuid,
  amc_type text,
  vendor text,
  start_date date,
  end_date date,
  amount_paise bigint,
  paid_on date)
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
          jsonb_build_object('read', 'amc_contracts', 'block_id', p_block_id));

  return query
    select c.id, c.amc_type, c.vendor, c.start_date, c.end_date, c.amount_paise, c.paid_on
      from public.amc_contracts c
     where c.block_id = p_block_id
     order by c.amc_type, c.end_date desc;
end;
$$;

-- ---------------------------------------------------------------------------
-- Month spending now includes paid AMCs in their payment month, exactly once (research R2).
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
  select x.item_id, x.source, x.category, x.item_date, x.amount_paise, x.note, x.vendor, x.receipt_path
    from (
      select e.id as item_id, 'expense'::text as source, e.category, e.expense_date as item_date,
             e.amount_paise, e.note, null::text as vendor, e.receipt_path, e.created_at
        from public.expenses e
       where e.block_id = p_block_id
         and e.expense_date >= date_trunc('month', p_month)::date
         and e.expense_date < (date_trunc('month', p_month) + interval '1 month')::date
      union all
      select c.id, 'amc'::text, c.amc_type || '_amc', c.paid_on, c.amount_paise, c.note, c.vendor,
             null::text, c.created_at
        from public.amc_contracts c
       where c.block_id = p_block_id
         and c.paid_on >= date_trunc('month', p_month)::date
         and c.paid_on < (date_trunc('month', p_month) + interval '1 month')::date
    ) x
   order by x.item_date, x.created_at;
$$;

revoke execute on function public.amc_check_fields(text, text, date, date, numeric, text) from public, anon;
revoke execute on function public.amc_for_admin(uuid) from public, anon;
revoke execute on function public.add_amc(uuid, text, text, date, date, numeric, text) from public, anon;
revoke execute on function public.update_amc(uuid, text, text, date, date, numeric, text) from public, anon;
revoke execute on function public.mark_amc_paid(uuid, date, date, date) from public, anon;
revoke execute on function public.mark_amc_unpaid(uuid) from public, anon;
revoke execute on function public.delete_amc(uuid) from public, anon;
revoke execute on function public.update_amc_dates(uuid, date, date, date) from public, anon;
revoke execute on function public.list_amc_contracts(uuid, date) from public, anon;
revoke execute on function public.support_list_amc_contracts(uuid) from public, anon;

grant execute on function public.add_amc(uuid, text, text, date, date, numeric, text) to authenticated;
grant execute on function public.update_amc(uuid, text, text, date, date, numeric, text) to authenticated;
grant execute on function public.mark_amc_paid(uuid, date, date, date) to authenticated;
grant execute on function public.mark_amc_unpaid(uuid) to authenticated;
grant execute on function public.delete_amc(uuid) to authenticated;
grant execute on function public.update_amc_dates(uuid, date, date, date) to authenticated;
grant execute on function public.list_amc_contracts(uuid, date) to authenticated;
grant execute on function public.support_list_amc_contracts(uuid) to authenticated;
