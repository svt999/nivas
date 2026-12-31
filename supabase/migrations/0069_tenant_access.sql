-- 0069_tenant_access: what a tenant can read, and each person's own part on the owner screens.
-- Tenants see only bills and payments of their own active tenancy. On a split bill they see only
-- their part. Feature 017 (research R7; contracts/rpc.md § Reading).

-- ---------------------------------------------------------------------------
-- Row access
-- ---------------------------------------------------------------------------
create function public.is_my_tenancy_bill(p_bill_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.bill_payers bp
                  where bp.bill_id = p_bill_id and public.is_my_tenancy(bp.tenancy_id));
$$;

-- As above, leaving out split bills: a tenant reads those through functions that return their part.
create function public.is_my_whole_bill(p_bill_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.bill_payers bp
                  where bp.bill_id = p_bill_id and bp.payer <> 'split'
                    and public.is_my_tenancy(bp.tenancy_id));
$$;

create function public.is_my_tenancy_reading(p_reading_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.bills b join public.bill_payers bp on bp.bill_id = b.id
                  where b.reading_id = p_reading_id and public.is_my_tenancy(bp.tenancy_id));
$$;

revoke all on function public.is_my_tenancy_bill(uuid), public.is_my_whole_bill(uuid),
  public.is_my_tenancy_reading(uuid) from public, anon;
grant execute on function public.is_my_tenancy_bill(uuid), public.is_my_whole_bill(uuid),
  public.is_my_tenancy_reading(uuid) to authenticated;

create policy bills_select_tenant on public.bills
  for select to authenticated
  using ((select public.is_flat_tenant(flat_id)) and (select public.is_my_whole_bill(id)));
create policy payments_select_tenant on public.payments
  for select to authenticated
  using (party = 'tenant' and (select public.is_flat_tenant(flat_id))
         and (select public.is_my_tenancy_bill(bill_id)));
create policy meter_readings_select_tenant on public.meter_readings
  for select to authenticated
  using ((select public.is_flat_tenant(flat_id)) and (select public.is_my_tenancy_reading(id)));

-- ---------------------------------------------------------------------------
-- Payment screenshots: a tenant adds files to the flat's folder and reads or removes only their own.
-- An owner may still read every file of the flat, but removes only their own (read-only access).
-- ---------------------------------------------------------------------------
drop policy payment_screenshots_insert on storage.objects;
create policy payment_screenshots_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'payment-screenshots'
    and ((select public.can_use_payment_screenshot(name))
         or (select public.is_flat_tenant(public.payment_screenshot_flat_id(name)))));

drop policy payment_screenshots_select on storage.objects;
create policy payment_screenshots_select on storage.objects
  for select to authenticated
  using (bucket_id = 'payment-screenshots'
    and ((select public.can_read_payment_screenshot(name))
         or (owner_id = (select auth.uid())::text
             and (select public.is_flat_tenant(public.payment_screenshot_flat_id(name))))));

create function public.can_remove_payment_screenshot(p_name text, p_owner_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select public.is_block_admin(f.block_id)
           or (public.is_flat_owner(f.id) and coalesce(p_owner_id, auth.uid()::text) = auth.uid()::text)
           or (public.is_flat_tenant(f.id) and p_owner_id = auth.uid()::text)
      from public.flats f where f.id = public.payment_screenshot_flat_id(p_name)), false);
$$;
revoke all on function public.can_remove_payment_screenshot(text, text) from public, anon;
grant execute on function public.can_remove_payment_screenshot(text, text) to authenticated;

drop policy payment_screenshots_delete on storage.objects;
create policy payment_screenshots_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'payment-screenshots'
    and (select public.can_remove_payment_screenshot(name, owner_id)));

-- ---------------------------------------------------------------------------
-- my_bill_payments: the latest (or given) bill of each owned or rented flat. A payer sees the amounts
-- of their part; anyone else sees the whole bill, read-only.
-- ---------------------------------------------------------------------------
drop function public.my_bill_payments(uuid, date);
create function public.my_bill_payments(p_block_id uuid, p_month date default null)
returns table (
  bill_id uuid, flat_id uuid, flat_number text, billing_month date, total_paise bigint,
  verified_paise bigint, due_paise bigint, upi_amount text, status text, latest_reason text,
  paid_by_cash boolean, payments jsonb, bill_total_paise bigint, payer text, party text,
  can_pay boolean, payer_name text)
language sql
stable
security definer
set search_path = ''
as $$
  with mine as (
    select f.id, f.flat_number, 'owner'::text as party
      from public.flats f where f.block_id = p_block_id and public.is_flat_owner(f.id)
    union all
    select f.id, f.flat_number, 'tenant'::text
      from public.flats f
     where f.block_id = p_block_id and public.is_flat_tenant(f.id) and not public.is_flat_owner(f.id)
  )
  select bl.id, m.id, m.flat_number::text, bl.billing_month,
         coalesce(ps.amount_paise, s.total_paise), coalesce(ps.verified_paise, s.verified_paise),
         coalesce(ps.due_paise, s.due_paise), coalesce(ps.upi_amount, s.upi_amount),
         coalesce(ps.status, s.status),
         case when ps.amount_paise is not null then ps.latest_reason else s.latest_reason end,
         coalesce(ps.paid_by_cash, s.paid_by_cash),
         coalesce((
           select jsonb_agg(jsonb_build_object(
                    'id', p.id, 'method', p.method, 'amount_paise', p.amount_paise,
                    'paid_on', p.paid_on, 'upi_ref', p.upi_ref, 'status', p.status,
                    'reason', p.reason, 'created_at', p.created_at, 'party', p.party,
                    'payer_name', public.payment_payer_name(p))
                  order by p.created_at desc)
             from public.payments p
            where p.bill_id = bl.id and (m.party = 'owner' or p.party = 'tenant')), '[]'::jsonb),
         case when m.party = 'owner' or bl.payer <> 'split' then s.total_paise end,
         bl.payer, m.party, ps.amount_paise is not null,
         case bl.payer when 'tenant' then bl.tenant_name when 'owner' then bl.owner_name end
    from mine m
    join lateral (
      select b.id, b.billing_month, bp.payer, bp.owner_name, bp.tenant_name
        from public.bills b join public.bill_payers bp on bp.bill_id = b.id
       where b.flat_id = m.id and (p_month is null or b.billing_month = p_month)
         and (m.party = 'owner' or public.is_my_tenancy(bp.tenancy_id))
       order by b.billing_month desc limit 1
    ) bl on true
    cross join lateral public.bill_payment_state(bl.id) s
    left join lateral public.bill_party_state(bl.id, m.party) ps on true
   order by m.flat_number;
$$;

-- ---------------------------------------------------------------------------
-- my_flat_bills: still filtered by row access, plus the tenant's part of split bills.
-- ---------------------------------------------------------------------------
create function public.my_split_bill_parts(p_month date)
returns table (
  flat_id uuid, flat_number text, previous_reading integer, current_reading integer,
  litres_used integer, water_charge_paise bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select f.id, f.flat_number::text, r.previous_reading, r.current_reading, b.litres_used,
         b.water_charge_paise
    from public.memberships m
    join public.bill_payers bp on bp.flat_id = m.flat_id and bp.billing_month = p_month and bp.payer = 'split'
    join public.bills b on b.id = bp.bill_id
    join public.meter_readings r on r.id = b.reading_id
    join public.flats f on f.id = b.flat_id
   where m.user_id = (select auth.uid()) and m.role = 'tenant' and m.ended_at is null
     and public.is_my_tenancy(bp.tenancy_id) and not public.is_flat_owner(f.id);
$$;
revoke all on function public.my_split_bill_parts(date) from public, anon;
grant execute on function public.my_split_bill_parts(date) to authenticated;

create or replace function public.my_flat_bills(p_month date)
returns table (
  flat_id uuid, flat_number text, previous_reading integer, current_reading integer,
  litres_used integer, fixed_maintenance_paise bigint, water_charge_paise bigint, total_paise bigint)
language sql
stable
set search_path = ''
as $$
  select x.* from (
    select f.id, f.flat_number::text as flat_number, r.previous_reading, r.current_reading, b.litres_used,
           b.fixed_maintenance_paise, b.water_charge_paise, b.total_paise
      from public.bills b
      join public.meter_readings r on r.id = b.reading_id
      join public.flats f on f.id = b.flat_id
     where b.billing_month = p_month
    union all
    select s.flat_id, s.flat_number, s.previous_reading, s.current_reading, s.litres_used,
           null::bigint, s.water_charge_paise, s.water_charge_paise
      from public.my_split_bill_parts(p_month) s
  ) x
  order by x.flat_number;
$$;

-- ---------------------------------------------------------------------------
-- my_payment_history: owners see every payment of their flat; tenants see their own.
-- ---------------------------------------------------------------------------
drop function public.my_payment_history(uuid);
create function public.my_payment_history(p_block_id uuid)
returns table (
  id uuid, flat_number text, billing_month date, paid_on date, method text, amount_paise bigint,
  upi_ref text, status text, reason text, party text, payer_name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_block_id is null or not public.is_block_member(p_block_id) then
    perform public.raise_not_allowed();
  end if;

  return query
    select p.id, f.flat_number::text, b.billing_month, p.paid_on, p.method,
           p.amount_paise, p.upi_ref, p.status, p.reason, p.party, public.payment_payer_name(p)
      from public.payments p
      join public.flats f on f.id = p.flat_id
      join public.bills b on b.id = p.bill_id
     where p.block_id = p_block_id
       and (public.is_flat_owner(p.flat_id)
            or (p.party = 'tenant' and public.is_flat_tenant(p.flat_id)
                and public.is_my_tenancy_bill(p.bill_id)))
     order by p.paid_on desc, p.created_at desc
     limit 200;
end;
$$;

-- ---------------------------------------------------------------------------
-- my_statement: tenants open bills of their own tenancy. On a split bill a tenant gets only their part.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.my_statement(p_flat_id uuid, p_month date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_month date := date_trunc('month', p_month)::date;
  v_bill public.bills%rowtype;
  v_reading public.meter_readings%rowtype;
  v_state record;
  v_apartment text;
  v_block text;
  v_flat text;
  v_plan text;
  v_payer public.bill_payers%rowtype;
  v_part record;
  v_party text := 'owner';
  v_only_part boolean;
begin
  if p_flat_id is null
     or not (public.is_flat_owner(p_flat_id) or public.is_flat_tenant(p_flat_id)) then
    perform public.raise_not_allowed();
  end if;
  if p_month is null then
    perform public.raise_app_error('INVALID_MONTH');
  end if;

  select * into v_bill from public.bills b where b.flat_id = p_flat_id and b.billing_month = v_month;
  if not found then
    perform public.raise_app_error('NOT_FOUND');
  end if;

  select * into v_payer from public.bill_payers bp where bp.bill_id = v_bill.id;
  if not public.is_flat_owner(p_flat_id) then
    v_party := 'tenant';
    -- An earlier resident's bill looks the same as no bill.
    if not public.is_my_tenancy(v_payer.tenancy_id) then
      perform public.raise_app_error('NOT_FOUND');
    end if;
  end if;
  v_only_part := v_party = 'tenant' and v_payer.payer = 'split';

  select * into v_reading from public.meter_readings r where r.id = v_bill.reading_id;
  select * into v_part from public.bill_party_state(v_bill.id, v_party);
  if v_only_part then
    v_state := v_part;
  else
    select * into v_state from public.bill_payment_state(v_bill.id);
  end if;
  select a.name, bl.name, f.flat_number, a.plan
    into v_apartment, v_block, v_flat, v_plan
    from public.flats f
    join public.blocks bl on bl.id = f.block_id
    join public.apartments a on a.id = bl.apartment_id
   where f.id = p_flat_id;

  return jsonb_build_object(
    'apartment_name', v_apartment,
    'block_name', v_block,
    'flat_number', v_flat,
    'month', v_month,
    'bill', jsonb_build_object(
      'litres_used', v_bill.litres_used,
      'previous_reading', v_reading.previous_reading,
      'current_reading', v_reading.current_reading,
      'water_charge_paise', v_bill.water_charge_paise,
      'fixed_maintenance_paise', case when not v_only_part then v_bill.fixed_maintenance_paise end,
      'total_paise', case when v_only_part then v_bill.water_charge_paise else v_bill.total_paise end),
    'party', v_party,
    'payer', v_payer.payer,
    'payer_name', case v_payer.payer when 'tenant' then v_payer.tenant_name
                                     when 'owner' then v_payer.owner_name end,
    'part_paise', v_part.amount_paise,
    'part_due_paise', v_part.due_paise,
    'payments', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id, 'paid_on', p.paid_on, 'method', p.method, 'amount_paise', p.amount_paise,
               'upi_ref', p.upi_ref, 'status', p.status, 'reason', p.reason, 'party', p.party,
               'payer_name', public.payment_payer_name(p))
             order by p.paid_on, p.created_at)
        from public.payments p
       where p.bill_id = v_bill.id and (v_party = 'owner' or p.party = 'tenant')), '[]'::jsonb),
    'verified_paise', v_state.verified_paise,
    'due_paise', v_state.due_paise,
    'status', v_state.status,
    'accounts', public.month_summary_any(v_bill.block_id, v_month)
                - 'unpaid_flats' - 'pending_paise' - 'closed_by_email',
    'is_closed', exists (select 1 from public.month_closes c
                          where c.block_id = v_bill.block_id and c.month = v_month),
    'generated_at', now(),
    'can_download', v_plan = 'paid');
end;
$function$;

-- ---------------------------------------------------------------------------
-- owner_block_bills: the rented flat is the tenant's own flat. The statement opens for their bills only.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.owner_block_bills(p_block_id uuid, p_month date)
 RETURNS TABLE(flat_number text, is_mine boolean, own_flat_id uuid, litres_used integer, water_charge_paise bigint, fixed_maintenance_paise bigint, total_paise bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if p_block_id is null or not public.is_block_member(p_block_id) then
    perform public.raise_not_allowed();
  end if;
  if p_month is null then
    perform public.raise_app_error('INVALID_MONTH');
  end if;

  return query
    select f.flat_number::text,
           public.is_flat_owner(f.id) or public.is_flat_tenant(f.id),
           case when public.is_flat_owner(f.id) or public.is_my_tenancy_bill(b.id) then f.id end,
           b.litres_used, b.water_charge_paise, b.fixed_maintenance_paise, b.total_paise
      from public.bills b
      join public.flats f on f.id = b.flat_id
     where b.block_id = p_block_id
       and b.billing_month = date_trunc('month', p_month)::date
     order by (public.is_flat_owner(f.id) or public.is_flat_tenant(f.id)) desc, f.flat_number;
end;
$function$;

revoke all on function public.my_bill_payments(uuid, date), public.my_payment_history(uuid) from public, anon;
grant execute on function public.my_bill_payments(uuid, date), public.my_payment_history(uuid) to authenticated;
