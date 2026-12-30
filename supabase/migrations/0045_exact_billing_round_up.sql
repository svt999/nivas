-- 0045_exact_billing_round_up (010 US4): exact numeric billing; only the flat's final amount is
-- rounded, always UP to the next whole rupee (constitution Principle VI).
--   water_exact = litres_used * total_tanker_cost_paise / total_tanker_litres   (numeric, no rounding)
--   total       = ceil((fixed_maintenance_paise + water_exact) / 100) * 100     (whole rupees, paise)
--   water_charge_paise = total - fixed_maintenance_paise  (the water part as charged)
-- Examples: 2,100.20 -> 2,101; 1,995.65 -> 1,996; 2,000.00 -> 2,000.
-- Bills generated before this migration keep their stored amounts (closed months are immutable);
-- their water_charge_exact_paise stays null.

alter table public.bills
  add column water_charge_exact_paise numeric check (water_charge_exact_paise is null or water_charge_exact_paise >= 0);

-- The water part is no longer required to be whole rupees on its own; the total is.
alter table public.bills drop constraint if exists bills_water_charge_paise_check;
alter table public.bills
  add constraint bills_water_charge_nonnegative check (water_charge_paise >= 0),
  add constraint bills_total_whole_rupees check (total_paise % 100 = 0) not valid;

-- Rounds an exact paise amount up to the next whole rupee, in paise.
create or replace function public.round_up_to_rupee(p_paise numeric)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select (ceil(p_paise / 100) * 100)::bigint;
$$;

revoke execute on function public.round_up_to_rupee(numeric) from public, anon;
grant execute on function public.round_up_to_rupee(numeric) to authenticated;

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
  if p_block_id is null or not public.is_block_admin(p_block_id) then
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
