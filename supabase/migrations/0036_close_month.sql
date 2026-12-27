-- 0036_close_month (008 US2–US4): starting balance, month close with snapshot, adjustment entries.
-- research R2, R4, R5; contracts/database-api.md.

create or replace function public.require_block_admin(p_block_id uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_apartment uuid;
begin
  if p_block_id is null or not public.is_block_admin(p_block_id) then
    perform public.raise_not_allowed();
  end if;
  select b.apartment_id into v_apartment from public.blocks b where b.id = p_block_id;
  return v_apartment;
end;
$$;

revoke execute on function public.require_block_admin(uuid) from public, anon, authenticated;

create or replace function public.month_from_text(p_month date)
returns date
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_month is null or p_month <> date_trunc('month', p_month)::date then
    perform public.raise_app_error('INVALID_MONTH');
  end if;
  return p_month;
end;
$$;

-- Signed rupees (may be negative or zero) → paise, at most 2 decimals.
create or replace function public.signed_amount_to_paise(p_amount numeric)
returns bigint
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_amount is null or p_amount <> round(p_amount, 2) or abs(p_amount) >= 1000000000000 then
    perform public.raise_app_error('INVALID_AMOUNT');
  end if;
  return (p_amount * 100)::bigint;
end;
$$;

-- ===========================================================================
-- Starting balance (US2)
-- ===========================================================================
create or replace function public.set_starting_balance(p_block_id uuid, p_start_month date, p_amount numeric)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_apartment uuid := public.require_block_admin(p_block_id);
  v_month date := public.month_from_text(p_start_month);
  v_paise bigint := public.signed_amount_to_paise(p_amount);
begin
  insert into public.block_balance_starts (block_id, apartment_id, start_month, opening_paise, created_by, updated_by)
  values (p_block_id, v_apartment, v_month, v_paise, auth.uid(), auth.uid())
  on conflict (block_id) do update
    set start_month = excluded.start_month, opening_paise = excluded.opening_paise, updated_by = auth.uid();
end;
$$;

create or replace function public.block_starting_balance(p_block_id uuid)
returns table (start_month date, opening_paise bigint, updated_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.require_block_admin(p_block_id);
  return query select s.start_month, s.opening_paise, s.updated_at
    from public.block_balance_starts s where s.block_id = p_block_id;
end;
$$;

-- ===========================================================================
-- Month close (US3)
-- ===========================================================================
-- The reason a month cannot be closed, or null.
create or replace function public.close_blocker(p_block_id uuid, p_month date)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when s.block_id is null then 'NO_STARTING_BALANCE'
    when public.month_is_closed(p_block_id, p_month) then 'ALREADY_CLOSED'
    when p_month < s.start_month then 'BEFORE_START'
    when p_month > date_trunc('month', public.today_ist())::date then 'FUTURE_MONTH'
    when p_month > s.start_month
         and not public.month_is_closed(p_block_id, (p_month - interval '1 month')::date) then 'PREVIOUS_OPEN'
  end
  from (select 1) one
  left join public.block_balance_starts s on s.block_id = p_block_id;
$$;

revoke execute on function public.close_blocker(uuid, date) from public, anon, authenticated;

create or replace function public.close_month_preview(p_block_id uuid, p_month date)
returns table (
  can_close boolean, blocker text, waiting_payments integer, out_of_date_bills integer,
  flats_without_reading integer, summary jsonb)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_month date;
  v_blocker text;
begin
  perform public.require_block_admin(p_block_id);
  v_month := public.month_from_text(p_month);
  v_blocker := public.close_blocker(p_block_id, v_month);
  return query select
    v_blocker is null,
    v_blocker,
    (select count(*)::int from public.payments p
       join public.bills b on b.id = p.bill_id
      where p.block_id = p_block_id and p.status = 'waiting' and b.billing_month <= v_month),
    (select count(*)::int from public.billing_sheet(p_block_id, v_month) bs where bs.bill_status = 'out_of_date'),
    (select count(*)::int from public.billing_sheet(p_block_id, v_month) bs where bs.current_reading is null),
    public.month_summary_any(p_block_id, v_month);
end;
$$;

create or replace function public.close_month(p_block_id uuid, p_month date)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_apartment uuid := public.require_block_admin(p_block_id);
  v_month date := public.month_from_text(p_month);
  v_blocker text;
  v_snapshot jsonb;
begin
  -- Serialise closes for the block.
  perform 1 from public.block_balance_starts s where s.block_id = p_block_id for update;
  v_blocker := public.close_blocker(p_block_id, v_month);
  if v_blocker is not null then
    perform public.raise_app_error(v_blocker);
  end if;
  v_snapshot := public.month_summary_live(p_block_id, v_month);
  insert into public.month_closes (block_id, month, apartment_id, snapshot, closed_by)
  values (p_block_id, v_month, v_apartment, v_snapshot, auth.uid());
  return v_snapshot;
end;
$$;

-- ===========================================================================
-- Adjustments (US4)
-- ===========================================================================
create or replace function public.adjustment_check(
  p_entry_month date, p_amount numeric, p_reason text, p_corrects_month date)
returns table (amount_paise bigint, reason text)
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_reason text := btrim(coalesce(p_reason, ''));
  v_paise bigint := public.signed_amount_to_paise(p_amount);
begin
  if v_paise = 0 then
    perform public.raise_app_error('INVALID_AMOUNT');
  end if;
  if char_length(v_reason) not between 1 and 300 then
    perform public.raise_app_error('REASON_REQUIRED');
  end if;
  if p_corrects_month is not null
     and (p_corrects_month <> date_trunc('month', p_corrects_month)::date or p_corrects_month >= p_entry_month) then
    perform public.raise_app_error('INVALID_MONTH');
  end if;
  return query select v_paise, v_reason;
end;
$$;

create or replace function public.add_adjustment(
  p_block_id uuid, p_entry_month date, p_amount numeric, p_reason text, p_corrects_month date default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_apartment uuid := public.require_block_admin(p_block_id);
  v_month date := public.month_from_text(p_entry_month);
  v_c record;
  v_id uuid;
begin
  select * into v_c from public.adjustment_check(v_month, p_amount, p_reason, p_corrects_month);
  insert into public.balance_adjustments
    (apartment_id, block_id, entry_month, amount_paise, reason, corrects_month, created_by)
  values (v_apartment, p_block_id, v_month, v_c.amount_paise, v_c.reason, p_corrects_month, auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.update_adjustment(
  p_adjustment_id uuid, p_amount numeric, p_reason text, p_corrects_month date default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.balance_adjustments;
  v_c record;
begin
  select * into v_row from public.balance_adjustments a where a.id = p_adjustment_id;
  if v_row.id is null then
    perform public.raise_app_error('NOT_FOUND');
  end if;
  perform public.require_block_admin(v_row.block_id);
  select * into v_c from public.adjustment_check(v_row.entry_month, p_amount, p_reason, p_corrects_month);
  update public.balance_adjustments
     set amount_paise = v_c.amount_paise, reason = v_c.reason, corrects_month = p_corrects_month
   where id = p_adjustment_id;
end;
$$;

create or replace function public.delete_adjustment(p_adjustment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.balance_adjustments;
begin
  select * into v_row from public.balance_adjustments a where a.id = p_adjustment_id;
  if v_row.id is null then
    perform public.raise_app_error('NOT_FOUND');
  end if;
  perform public.require_block_admin(v_row.block_id);
  delete from public.balance_adjustments where id = p_adjustment_id;
end;
$$;

create or replace function public.list_adjustments(p_block_id uuid, p_month date)
returns table (
  id uuid, entry_month date, amount_paise bigint, reason text, corrects_month date,
  created_at timestamptz, created_by_email text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.require_block_admin(p_block_id);
  return query
    select a.id, a.entry_month, a.amount_paise, a.reason, a.corrects_month, a.created_at, u.email::text
      from public.balance_adjustments a
      left join auth.users u on u.id = a.created_by
     where a.block_id = p_block_id and a.entry_month = date_trunc('month', p_month)::date
     order by a.created_at;
end;
$$;

revoke execute on function public.month_from_text(date) from public, anon, authenticated;
revoke execute on function public.signed_amount_to_paise(numeric) from public, anon, authenticated;
revoke execute on function public.adjustment_check(date, numeric, text, date) from public, anon, authenticated;
revoke execute on function public.set_starting_balance(uuid, date, numeric) from public, anon;
revoke execute on function public.block_starting_balance(uuid) from public, anon;
revoke execute on function public.close_month_preview(uuid, date) from public, anon;
revoke execute on function public.close_month(uuid, date) from public, anon;
revoke execute on function public.add_adjustment(uuid, date, numeric, text, date) from public, anon;
revoke execute on function public.update_adjustment(uuid, numeric, text, date) from public, anon;
revoke execute on function public.delete_adjustment(uuid) from public, anon;
revoke execute on function public.list_adjustments(uuid, date) from public, anon;
grant execute on function public.set_starting_balance(uuid, date, numeric) to authenticated;
grant execute on function public.block_starting_balance(uuid) to authenticated;
grant execute on function public.close_month_preview(uuid, date) to authenticated;
grant execute on function public.close_month(uuid, date) to authenticated;
grant execute on function public.add_adjustment(uuid, date, numeric, text, date) to authenticated;
grant execute on function public.update_adjustment(uuid, numeric, text, date) to authenticated;
grant execute on function public.delete_adjustment(uuid) to authenticated;
grant execute on function public.list_adjustments(uuid, date) to authenticated;
