-- 0057_secretary_task_access (feature 014 US4): each secretary permission unlocks exactly its own
-- functions and policies. Bodies are copied unchanged from their latest migrations; the ONLY change
-- is is_block_admin(x) -> can_block_task(x, '<permission>'). Every other admin-only function keeps
-- is_block_admin, so a secretary can never change payment options, close a month, or change roles,
-- settings or locked values (constitution III). research R3; contracts/rpc.md.

-- ===========================================================================
-- readings: save_meter_reading (from 0044)
-- ===========================================================================
create or replace function public.save_meter_reading(
  p_flat_id uuid, p_month date, p_current_reading integer, p_handling text,
  p_new_start_reading integer default null, p_note text default null, p_confirm boolean default false,
  p_old_final_reading integer default null)
returns table (saved boolean, litres_used integer, warning text)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_flat record;
  v_digits integer;
  v_previous integer;
  v_litres integer;
  v_usual numeric;
  v_warning text;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_new_start integer := case when p_handling = 'replaced' then p_new_start_reading end;
  v_old_final integer := case when p_handling = 'replaced' then p_old_final_reading end;
begin
  select f.id, f.apartment_id, f.block_id, f.is_active into v_flat
    from public.flats f where f.id = p_flat_id;
  if v_flat.id is null or not public.can_block_task(v_flat.block_id, 'readings') then
    perform public.raise_not_allowed();
  end if;
  if not v_flat.is_active then
    perform public.raise_app_error('NOT_FOUND');
  end if;
  if p_month is null or extract(day from p_month) <> 1 then
    perform public.raise_app_error('INVALID_MONTH');
  end if;
  if v_note is not null and char_length(v_note) > 500 then
    perform public.raise_app_error('INVALID_NOTE');
  end if;
  if p_handling = 'replaced' and v_note is null then
    perform public.raise_app_error('INVALID_REPLACEMENT');
  end if;

  select m.digits into v_digits
    from public.meters m where m.flat_id = p_flat_id and m.replaced_at is null;
  if v_digits is null then
    perform public.raise_app_error('NOT_FOUND');
  end if;

  -- Carried forward; never taken from the caller.
  v_previous := public.flat_previous_reading(p_flat_id, p_month);
  v_litres := public.meter_litres_used(v_previous, p_current_reading, v_digits, p_handling, v_new_start);

  if v_old_final is not null then
    if v_old_final < v_previous or v_old_final >= (10::numeric ^ v_digits) then
      perform public.raise_app_error('INVALID_REPLACEMENT');
    end if;
    v_litres := v_litres + (v_old_final - v_previous);
  end if;

  v_usual := public.flat_usual_usage(p_flat_id, p_month);
  v_warning := case
    when v_litres < 100 then 'low'
    when v_usual is not null and v_litres::numeric > 2 * v_usual then 'high'
  end;

  if v_warning is not null and not coalesce(p_confirm, false) then
    return query select false, v_litres, v_warning;
    return;
  end if;

  insert into public.meter_readings as r
    (apartment_id, block_id, flat_id, billing_month, previous_reading, current_reading, handling,
     new_start_reading, old_meter_final_reading, note, litres_used, warning, warning_confirmed)
  values
    (v_flat.apartment_id, v_flat.block_id, p_flat_id, p_month, v_previous, p_current_reading, p_handling,
     v_new_start, v_old_final, v_note, v_litres, v_warning, v_warning is not null)
  on conflict on constraint meter_readings_flat_month_key do update
     set previous_reading = excluded.previous_reading,
         current_reading = excluded.current_reading,
         handling = excluded.handling,
         new_start_reading = excluded.new_start_reading,
         old_meter_final_reading = excluded.old_meter_final_reading,
         note = excluded.note,
         litres_used = excluded.litres_used,
         warning = excluded.warning,
         warning_confirmed = excluded.warning_confirmed,
         entered_by = auth.uid();

  update public.meters m
     set locked_at = now()
   where m.flat_id = p_flat_id and m.replaced_at is null and m.locked_at is null;

  return query select true, v_litres, v_warning;
end;
$$;

-- ===========================================================================
-- tankers (from 0018; SECURITY INVOKER, so the RLS policies below also change)
-- ===========================================================================
create or replace function public.add_tanker_delivery(
  p_block_id uuid, p_month date, p_delivery_date date, p_tanker_count integer,
  p_rate numeric, p_capacity_kl numeric, p_vendor text, p_note text default null)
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
  if p_block_id is null or not public.can_block_task(p_block_id, 'tankers') then
    perform public.raise_not_allowed();
  end if;
  select b.apartment_id into v_apartment from public.blocks b where b.id = p_block_id;

  select * into v_f from public.tanker_check_fields(
    p_month, p_delivery_date, p_tanker_count, p_rate, p_capacity_kl, p_vendor, p_note);

  insert into public.tanker_deliveries
    (apartment_id, block_id, delivery_date, tanker_count, rate_paise, capacity_litres, vendor, note)
  values
    (v_apartment, p_block_id, p_delivery_date, p_tanker_count, v_f.rate_paise, v_f.capacity_litres,
     v_f.vendor, v_f.note)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.update_tanker_delivery(
  p_delivery_id uuid, p_month date, p_delivery_date date, p_tanker_count integer,
  p_rate numeric, p_capacity_kl numeric, p_vendor text, p_note text default null)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_block uuid;
  v_f record;
begin
  select d.block_id into v_block from public.tanker_deliveries d where d.id = p_delivery_id;
  if v_block is null then
    perform public.raise_app_error('NOT_FOUND');
  end if;
  if not public.can_block_task(v_block, 'tankers') then
    perform public.raise_not_allowed();
  end if;

  select * into v_f from public.tanker_check_fields(
    p_month, p_delivery_date, p_tanker_count, p_rate, p_capacity_kl, p_vendor, p_note);

  update public.tanker_deliveries
     set delivery_date = p_delivery_date,
         tanker_count = p_tanker_count,
         rate_paise = v_f.rate_paise,
         capacity_litres = v_f.capacity_litres,
         vendor = v_f.vendor,
         note = v_f.note
   where id = p_delivery_id;
end;
$$;

create or replace function public.delete_tanker_delivery(p_delivery_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_block uuid;
begin
  select d.block_id into v_block from public.tanker_deliveries d where d.id = p_delivery_id;
  if v_block is null then
    perform public.raise_app_error('NOT_FOUND');
  end if;
  if not public.can_block_task(v_block, 'tankers') then
    perform public.raise_not_allowed();
  end if;
  delete from public.tanker_deliveries where id = p_delivery_id;
end;
$$;

create or replace function public.tanker_prefill(p_block_id uuid)
returns table (rate_paise bigint, capacity_litres integer, source text)
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if p_block_id is null or not public.can_block_task(p_block_id, 'tankers') then
    perform public.raise_not_allowed();
  end if;

  return query
    select d.rate_paise, d.capacity_litres, 'last_entry'::text
      from public.tanker_deliveries d
     where d.block_id = p_block_id
     order by d.delivery_date desc, d.created_at desc
     limit 1;
  if found then
    return;
  end if;

  return query
    select s.tanker_rate_paise, s.tanker_capacity_litres, 'block_default'::text
      from public.effective_block_settings s
     where s.block_id = p_block_id;
end;
$$;

drop policy tanker_deliveries_insert on public.tanker_deliveries;
drop policy tanker_deliveries_update on public.tanker_deliveries;
drop policy tanker_deliveries_delete on public.tanker_deliveries;
create policy tanker_deliveries_insert on public.tanker_deliveries
  for insert to authenticated with check ((select public.can_block_task(block_id, 'tankers')));
create policy tanker_deliveries_update on public.tanker_deliveries
  for update to authenticated
  using ((select public.can_block_task(block_id, 'tankers')))
  with check ((select public.can_block_task(block_id, 'tankers')));
create policy tanker_deliveries_delete on public.tanker_deliveries
  for delete to authenticated using ((select public.can_block_task(block_id, 'tankers')));

-- ===========================================================================
-- expenses (from 0025; SECURITY INVOKER) and receipts storage (from 0026)
-- ===========================================================================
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
  if p_block_id is null or not public.can_block_task(p_block_id, 'expenses') then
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
  if not public.can_block_task(v_row.block_id, 'expenses') then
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
  if not public.can_block_task(v_block, 'expenses') then
    perform public.raise_not_allowed();
  end if;
  delete from public.expenses where id = p_expense_id;
end;
$$;

drop policy expenses_insert on public.expenses;
drop policy expenses_update on public.expenses;
drop policy expenses_delete on public.expenses;
create policy expenses_insert on public.expenses
  for insert to authenticated with check ((select public.can_block_task(block_id, 'expenses')));
create policy expenses_update on public.expenses
  for update to authenticated
  using ((select public.can_block_task(block_id, 'expenses')))
  with check ((select public.can_block_task(block_id, 'expenses')));
create policy expenses_delete on public.expenses
  for delete to authenticated using ((select public.can_block_task(block_id, 'expenses')));

drop policy receipts_insert on storage.objects;
drop policy receipts_update on storage.objects;
drop policy receipts_delete on storage.objects;
create policy receipts_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'receipts'
              and (select public.can_block_task(public.receipt_block_id(name), 'expenses')));
create policy receipts_update on storage.objects
  for update to authenticated
  using (bucket_id = 'receipts' and (select public.can_block_task(public.receipt_block_id(name), 'expenses')))
  with check (bucket_id = 'receipts'
              and (select public.can_block_task(public.receipt_block_id(name), 'expenses')));
create policy receipts_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'receipts' and (select public.can_block_task(public.receipt_block_id(name), 'expenses')));

-- ===========================================================================
-- payments (from 0031, 0032, 0030). block_payment_overview also returns each payment's
-- reviewed_by in its jsonb (same signature) for "Entered by" (US5).
-- ===========================================================================
create or replace function public.payment_for_admin(p_payment_id uuid)
returns public.payments
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_row public.payments;
begin
  select * into v_row from public.payments p where p.id = p_payment_id;
  if v_row.id is null then
    perform public.raise_app_error('NOT_FOUND');
  end if;
  if not public.can_block_task(v_row.block_id, 'payments') then
    perform public.raise_not_allowed();
  end if;
  return v_row;
end;
$$;
revoke execute on function public.payment_for_admin(uuid) from public, anon, authenticated;

create or replace function public.waiting_payments(p_block_id uuid)
returns table (
  payment_id uuid, bill_id uuid, flat_id uuid, flat_number text, billing_month date,
  bill_total_paise bigint, amount_paise bigint, upi_ref text, paid_on date,
  screenshot_path text, submitted_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_block_id is null or not public.can_block_task(p_block_id, 'payments') then
    perform public.raise_not_allowed();
  end if;
  return query
    select p.id, p.bill_id, f.id, f.flat_number::text, b.billing_month, b.total_paise,
           p.amount_paise, p.upi_ref, p.paid_on, p.screenshot_path, p.created_at
      from public.payments p
      join public.bills b on b.id = p.bill_id
      join public.flats f on f.id = p.flat_id
     where p.block_id = p_block_id and p.status = 'waiting'
     order by p.created_at;
end;
$$;

create or replace function public.block_payment_overview(p_block_id uuid, p_month date)
returns table (
  bill_id uuid, flat_id uuid, flat_number text, total_paise bigint, verified_paise bigint,
  due_paise bigint, upi_amount text, status text, paid_by_cash boolean, payments jsonb)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_block_id is null or not public.can_block_task(p_block_id, 'payments') then
    perform public.raise_not_allowed();
  end if;
  return query
    select b.id, f.id, f.flat_number::text, s.total_paise, s.verified_paise, s.due_paise,
           s.upi_amount, s.status, s.paid_by_cash,
           coalesce((
             select jsonb_agg(jsonb_build_object(
                      'id', p.id, 'method', p.method, 'amount_paise', p.amount_paise,
                      'paid_on', p.paid_on, 'upi_ref', p.upi_ref, 'status', p.status,
                      'reason', p.reason, 'note', p.note, 'created_at', p.created_at,
                      'reviewed_by', p.reviewed_by)
                    order by p.created_at desc)
               from public.payments p where p.bill_id = b.id), '[]'::jsonb)
      from public.bills b
      join public.flats f on f.id = b.flat_id
      cross join lateral public.bill_payment_state(b.id) s
     where b.block_id = p_block_id and b.billing_month = p_month
     order by f.flat_number;
end;
$$;

create or replace function public.block_month_collections(p_block_id uuid, p_month date)
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_block_id is null or not public.can_block_task(p_block_id, 'payments') then
    perform public.raise_not_allowed();
  end if;
  return coalesce((
    select sum(p.amount_paise) from public.payments p
     where p.block_id = p_block_id and p.status = 'verified'
       and p.paid_on >= p_month and p.paid_on < (p_month + interval '1 month')::date), 0)::bigint;
end;
$$;

create or replace function public.record_cash_payment(
  p_bill_id uuid, p_amount numeric, p_paid_on date, p_note text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_bill public.bills;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_paise bigint;
  v_state record;
  v_id uuid;
begin
  select * into v_bill from public.bills b where b.id = p_bill_id;
  if v_bill.id is null then
    perform public.raise_app_error('NOT_FOUND');
  end if;
  if not public.can_block_task(v_bill.block_id, 'payments') then
    perform public.raise_not_allowed();
  end if;
  v_paise := public.amount_to_paise(p_amount);
  if p_paid_on is null or p_paid_on > public.today_ist() then
    perform public.raise_app_error('INVALID_PAYMENT_DATE');
  end if;
  if v_note is not null and char_length(v_note) > 500 then
    perform public.raise_app_error('INVALID_NOTE');
  end if;

  perform 1 from public.bills b where b.id = p_bill_id for update;
  select * into v_state from public.bill_payment_state(p_bill_id);
  if v_state.status = 'paid' then
    perform public.raise_app_error('BILL_ALREADY_PAID');
  end if;
  if v_state.status = 'waiting' then
    perform public.raise_app_error('PAYMENT_WAITING');
  end if;

  insert into public.payments
    (apartment_id, block_id, flat_id, bill_id, method, amount_paise, paid_on, note, status,
     submitted_by, reviewed_by, reviewed_at)
  values (v_bill.apartment_id, v_bill.block_id, v_bill.flat_id, v_bill.id, 'cash', v_paise, p_paid_on,
          v_note, 'verified', auth.uid(), auth.uid(), now())
  returning id into v_id;
  return v_id;
end;
$$;

-- A secretary who verifies payments must see the payment and its screenshot; owners keep their own.
drop policy payments_select on public.payments;
create policy payments_select on public.payments
  for select to authenticated
  using ((select public.can_block_task(block_id, 'payments')) or (select public.is_flat_owner(flat_id)));

create or replace function public.can_read_payment_screenshot(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select public.is_flat_owner(f.id) or public.can_block_task(f.block_id, 'payments')
      from public.flats f where f.id = public.payment_screenshot_flat_id(p_name)), false);
$$;
revoke execute on function public.can_read_payment_screenshot(text) from public, anon;
grant execute on function public.can_read_payment_screenshot(text) to authenticated;

-- Only reading changes for the secretary; upload and delete stay with the owner and the admin.
drop policy payment_screenshots_select on storage.objects;
create policy payment_screenshots_select on storage.objects
  for select to authenticated
  using (bucket_id = 'payment-screenshots' and (select public.can_read_payment_screenshot(name)));

-- ===========================================================================
-- bills: generate_bills (from 0045) and reading bills / readings
-- ===========================================================================
create or replace function public.generate_bills(p_block_id uuid, p_month date)
returns table (
  flat_id uuid,
  flat_number text,
  status text,
  litres_used integer,
  old_water_paise bigint,
  new_water_paise bigint,
  old_total_paise bigint,
  new_total_paise bigint)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  s record;
  v_fixed bigint;
  v_missing text[];
begin
  if p_block_id is null or not public.can_block_task(p_block_id, 'bills') then
    perform public.raise_not_allowed();
  end if;
  if p_month is null or extract(day from p_month) <> 1 then
    perform public.raise_app_error('INVALID_MONTH');
  end if;

  select array_agg(f.flat_number::text order by f.flat_number) into v_missing
    from public.flats f
   where f.block_id = p_block_id and f.is_active
     and not exists (select 1 from public.meters m where m.flat_id = f.id and m.replaced_at is null);
  if v_missing is not null then
    perform public.raise_app_error('MISSING_STARTING_READING', jsonb_build_object('flats', to_jsonb(v_missing)));
  end if;

  select * into s from public.tanker_month_summary(p_block_id, p_month);
  if s.total_tankers = 0 or coalesce(s.total_litres, 0) = 0 then
    perform public.raise_app_error('NO_TANKER_ENTRIES');
  end if;

  select array_agg(f.flat_number::text order by f.flat_number) into v_missing
    from public.flats f
   where f.block_id = p_block_id and f.is_active
     and not exists (select 1 from public.meter_readings r
                      where r.flat_id = f.id and r.billing_month = p_month);
  if v_missing is not null then
    perform public.raise_app_error('MISSING_READINGS', jsonb_build_object('flats', to_jsonb(v_missing)));
  end if;

  select e.fixed_maintenance_paise into v_fixed
    from public.effective_block_settings e where e.block_id = p_block_id;

  return query
    with exact as (
      select f.id as fid, f.flat_number::text as fnum, f.apartment_id as apt, r.id as rid,
             r.litres_used as lu,
             r.litres_used::numeric * s.total_cost_paise::numeric / s.total_litres::numeric as wx
        from public.flats f
        join public.meter_readings r on r.flat_id = f.id and r.billing_month = p_month
       where f.block_id = p_block_id and f.is_active
    ),
    calc as (
      select e.*, public.round_up_to_rupee(v_fixed + e.wx) as total,
             public.round_up_to_rupee(v_fixed + e.wx) - v_fixed as water
        from exact e
    ),
    old as (
      select b.flat_id as fid, b.water_charge_paise as water, b.total_paise as total
        from public.bills b
       where b.block_id = p_block_id and b.billing_month = p_month
    ),
    up as (
      insert into public.bills as b
        (apartment_id, block_id, flat_id, billing_month, reading_id, litres_used, tanker_cost_paise,
         tanker_litres, fixed_maintenance_paise, water_charge_paise, water_charge_exact_paise, total_paise)
      select c.apt, p_block_id, c.fid, p_month, c.rid, c.lu, s.total_cost_paise, s.total_litres,
             v_fixed, c.water, c.wx, c.total
        from calc c
      on conflict on constraint bills_flat_month_key do update
         set reading_id = excluded.reading_id,
             litres_used = excluded.litres_used,
             tanker_cost_paise = excluded.tanker_cost_paise,
             tanker_litres = excluded.tanker_litres,
             fixed_maintenance_paise = excluded.fixed_maintenance_paise,
             water_charge_paise = excluded.water_charge_paise,
             water_charge_exact_paise = excluded.water_charge_exact_paise,
             total_paise = excluded.total_paise,
             generated_at = now(),
             generated_by = auth.uid()
       where (b.reading_id, b.litres_used, b.tanker_cost_paise, b.tanker_litres,
              b.fixed_maintenance_paise, b.water_charge_paise, b.water_charge_exact_paise, b.total_paise)
             is distinct from
             (excluded.reading_id, excluded.litres_used, excluded.tanker_cost_paise, excluded.tanker_litres,
              excluded.fixed_maintenance_paise, excluded.water_charge_paise, excluded.water_charge_exact_paise,
              excluded.total_paise)
      returning b.flat_id as fid
    )
    select c.fid, c.fnum,
           (case
              when o.fid is null then 'new'
              when u.fid is not null and (o.water <> c.water or o.total <> c.total) then 'changed'
              else 'unchanged'
            end)::text,
           c.lu, o.water, c.water, o.total, c.total
      from calc c
      left join old o on o.fid = c.fid
      left join up u on u.fid = c.fid
     order by c.fnum;
end;
$$;

-- Readings are read by whoever may enter them or generate bills from them; bills by whoever may
-- generate them or verify payments against them. Owners keep their own flat.
drop policy meter_readings_select on public.meter_readings;
create policy meter_readings_select on public.meter_readings
  for select to authenticated
  using ((select public.can_block_task(block_id, 'readings'))
         or (select public.secretary_can(block_id, 'bills'))
         or (select public.is_flat_owner(flat_id)));

drop policy bills_select on public.bills;
create policy bills_select on public.bills
  for select to authenticated
  using ((select public.can_block_task(block_id, 'bills'))
         or (select public.secretary_can(block_id, 'payments'))
         or (select public.is_flat_owner(flat_id)));

-- The readings / billing sheet (from 0020): for whoever may enter readings or generate bills.
create or replace function public.billing_sheet(p_block_id uuid, p_month date)
returns table (
  flat_id uuid,
  flat_number text,
  owner_name text,
  digits smallint,
  previous_reading integer,
  reading_id uuid,
  current_reading integer,
  handling text,
  new_start_reading integer,
  note text,
  litres_used integer,
  warning_confirmed boolean,
  photo_path text,
  bill_status text)
language plpgsql
stable
security invoker
set search_path = ''
as $$
#variable_conflict use_column
begin
  if p_block_id is null or not (public.can_block_task(p_block_id, 'readings')
                                 or public.secretary_can(p_block_id, 'bills')) then
    perform public.raise_not_allowed();
  end if;

  return query
    with s as (select * from public.tanker_month_summary(p_block_id, p_month)),
         fm as (select e.fixed_maintenance_paise as fixed
                  from public.effective_block_settings e where e.block_id = p_block_id)
    select f.id, f.flat_number::text, f.owner_name::text, m.digits,
           coalesce(r.previous_reading, public.flat_previous_reading(f.id, p_month)),
           r.id, r.current_reading, r.handling::text, r.new_start_reading, r.note::text,
           r.litres_used, r.warning_confirmed, r.photo_path::text,
           (case
              when b.id is null then 'none'
              when b.reading_id is distinct from r.id
                or b.litres_used is distinct from r.litres_used
                or b.tanker_cost_paise <> s.total_cost_paise
                or b.tanker_litres <> s.total_litres
                or b.fixed_maintenance_paise <> fm.fixed then 'out_of_date'
              else 'current'
            end)::text
      from public.flats f
      join public.meters m on m.flat_id = f.id and m.replaced_at is null
      left join public.meter_readings r on r.flat_id = f.id and r.billing_month = p_month
      left join public.bills b on b.flat_id = f.id and b.billing_month = p_month
      cross join s
      cross join fm
     where f.block_id = p_block_id and f.is_active

     order by f.flat_number;
end;
$$;