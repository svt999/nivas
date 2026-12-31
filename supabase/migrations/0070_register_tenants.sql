-- 0070_register_tenants: the maintenance register names the tenant of a rented flat, as recorded on the
-- last billed month of the range. It still holds no phone number or email. Feature 017 (FR-023, FR-025).
drop function public.block_register(uuid, date, date);
create function public.block_register(p_block_id uuid, p_from date, p_to date)
 RETURNS TABLE(flat_id uuid, flat_number text, owner_name text, previous_reading bigint, current_reading bigint, litres bigint, water_charge_paise bigint, fixed_maintenance_paise bigint, total_paise bigint, months_billed integer, meter_replaced boolean, status text, due_paise bigint, tenant_name text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_all_status boolean;
begin
  if p_block_id is null
     or not (public.is_block_member(p_block_id) or public.is_block_admin(p_block_id)) then
    perform public.raise_not_allowed();
  end if;
  if p_from is null or p_to is null
     or extract(day from p_from) <> 1 or extract(day from p_to) <> 1
     or p_to < p_from
     or p_to > (p_from + interval '11 months')::date then
    perform public.raise_app_error('INVALID_PERIOD');
  end if;

  v_all_status := public.is_block_admin(p_block_id) or public.can_block_task(p_block_id, 'payments');

  return query
    with b as (
      select bl.*, r.previous_reading as prev_r, r.current_reading as cur_r,
             (r.handling = 'replaced') as replaced, s.status as st, s.due_paise as due,
             bp.tenant_name as tenant, public.is_my_tenancy(bp.tenancy_id) as my_tenancy
        from public.bills bl
        join public.meter_readings r on r.id = bl.reading_id
        join public.bill_payers bp on bp.bill_id = bl.id
        cross join lateral public.bill_payment_state(bl.id) s
       where bl.block_id = p_block_id
         and bl.billing_month between p_from and p_to
    ), agg as (
      select b.flat_id as fid,
             (array_agg(b.prev_r order by b.billing_month))[1]::bigint as prev_r,
             (array_agg(b.cur_r order by b.billing_month desc))[1]::bigint as cur_r,
             sum(b.litres_used)::bigint as litres,
             sum(b.water_charge_paise)::bigint as water,
             sum(b.fixed_maintenance_paise)::bigint as fixed,
             sum(b.total_paise)::bigint as total,
             count(*)::int as months,
             bool_or(b.replaced) as replaced,
             (array_agg(b.tenant order by b.billing_month desc))[1] as tenant,
             -- A tenant sees a status only when every bill in the range is from their own tenancy.
             bool_and(b.my_tenancy) as my_tenancy,
             sum(b.due)::bigint as due,
             case
               when sum(b.due) = 0 then 'paid'
               when bool_or(b.st = 'waiting') then 'waiting'
               when bool_or(b.st in ('paid', 'partly_paid')) then 'partly_paid'
               when count(*) = 1 then min(b.st)
               else 'unpaid'
             end as st
        from b
       group by b.flat_id
    )
    select f.id, f.flat_number::text, nullif(btrim(coalesce(f.owner_name, '')), ''),
           a.prev_r, a.cur_r, a.litres, a.water, a.fixed, a.total, a.months, a.replaced,
           case when v_all_status or public.is_flat_owner(f.id) or a.my_tenancy then a.st end,
           case when v_all_status or public.is_flat_owner(f.id) or a.my_tenancy then a.due end,
           a.tenant
      from agg a
      join public.flats f on f.id = a.fid
     order by f.flat_number;
end;
$function$;

revoke all on function public.block_register(uuid, date, date) from public, anon;
grant execute on function public.block_register(uuid, date, date) to authenticated;
