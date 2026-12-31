-- Allocate tanker expenses across all water recorded by active flat meters.
-- Other water sources may contribute to metered usage, but only recorded tanker
-- expenses are included in the allocated cost.
alter table public.bills
  add column metered_litres bigint check (metered_litres is null or metered_litres > 0);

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
  v_total_usage bigint;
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

  select coalesce(sum(r.litres_used), 0)::bigint into v_total_usage
    from public.flats f
    join public.meter_readings r on r.flat_id = f.id and r.billing_month = p_month
   where f.block_id = p_block_id and f.is_active;
  if v_total_usage = 0 then
    perform public.raise_app_error('NO_METERED_USAGE');
  end if;

  select e.fixed_maintenance_paise into v_fixed
    from public.effective_block_settings e where e.block_id = p_block_id;

  return query
    with exact as (
      select f.id as fid, f.flat_number::text as fnum, f.apartment_id as apt, r.id as rid,
             r.litres_used as lu,
             r.litres_used::numeric * s.total_cost_paise::numeric / v_total_usage::numeric as wx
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
         tanker_litres, metered_litres, fixed_maintenance_paise, water_charge_paise,
         water_charge_exact_paise, total_paise)
      select c.apt, p_block_id, c.fid, p_month, c.rid, c.lu, s.total_cost_paise, s.total_litres,
             v_total_usage, v_fixed, c.water, c.wx, c.total
        from calc c
      on conflict on constraint bills_flat_month_key do update
         set reading_id = excluded.reading_id,
             litres_used = excluded.litres_used,
             tanker_cost_paise = excluded.tanker_cost_paise,
             tanker_litres = excluded.tanker_litres,
             metered_litres = excluded.metered_litres,
             fixed_maintenance_paise = excluded.fixed_maintenance_paise,
             water_charge_paise = excluded.water_charge_paise,
             water_charge_exact_paise = excluded.water_charge_exact_paise,
             total_paise = excluded.total_paise,
             generated_at = now(),
             generated_by = auth.uid()
       where (b.reading_id, b.litres_used, b.tanker_cost_paise, b.tanker_litres,
              b.metered_litres, b.fixed_maintenance_paise, b.water_charge_paise,
              b.water_charge_exact_paise, b.total_paise)
             is distinct from
             (excluded.reading_id, excluded.litres_used, excluded.tanker_cost_paise, excluded.tanker_litres,
              excluded.metered_litres, excluded.fixed_maintenance_paise, excluded.water_charge_paise,
              excluded.water_charge_exact_paise, excluded.total_paise)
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
                  from public.effective_block_settings e where e.block_id = p_block_id),
         current_usage as (
           select coalesce(sum(r.litres_used), 0)::bigint as total_litres
             from public.flats f
             join public.meter_readings r on r.flat_id = f.id and r.billing_month = p_month
            where f.block_id = p_block_id and f.is_active
         )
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
                or b.fixed_maintenance_paise <> fm.fixed
                or (not public.month_is_closed(p_block_id, p_month)
                    and b.metered_litres is distinct from current_usage.total_litres) then 'out_of_date'
              else 'current'
            end)::text
      from public.flats f
      join public.meters m on m.flat_id = f.id and m.replaced_at is null
      left join public.meter_readings r on r.flat_id = f.id and r.billing_month = p_month
      left join public.bills b on b.flat_id = f.id and b.billing_month = p_month
      cross join s
      cross join fm
      cross join current_usage
     where f.block_id = p_block_id and f.is_active
     order by f.flat_number;
end;
$$;
