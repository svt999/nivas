-- 0020_billing_functions (004): litres, warnings, save reading, billing sheet, bills and regeneration.
-- research R2-R5, R7; contracts/database-api.md. Money is whole paise, water whole litres, and the
-- water charge is rounded once, to the nearest rupee, at the very end.

-- ---------------------------------------------------------------------------
-- Litres used for one reading (research R3).
-- ---------------------------------------------------------------------------
create or replace function public.meter_litres_used(
  p_previous integer, p_current integer, p_digits integer, p_handling text, p_new_start integer)
returns integer
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_limit bigint := (10::numeric ^ p_digits)::bigint;
begin
  if p_current is null or p_current < 0 or p_current >= v_limit then
    perform public.raise_app_error('INVALID_READING', jsonb_build_object('digits', p_digits));
  end if;

  if p_handling = 'none' then
    if p_current < p_previous then
      perform public.raise_app_error('LOWER_READING_NEEDS_CHOICE');
    end if;
    return p_current - p_previous;
  elsif p_handling = 'rollover' then
    if p_current >= p_previous then
      perform public.raise_app_error('INVALID_ROLLOVER');
    end if;
    return (v_limit - p_previous + p_current)::integer;
  elsif p_handling = 'replaced' then
    if p_new_start is null then
      perform public.raise_app_error('INVALID_REPLACEMENT');
    end if;
    if p_new_start < 0 or p_new_start >= v_limit then
      perform public.raise_app_error('INVALID_READING', jsonb_build_object('digits', p_digits));
    end if;
    if p_current < p_new_start then
      perform public.raise_app_error('INVALID_REPLACEMENT');
    end if;
    return p_current - p_new_start;
  end if;

  perform public.raise_app_error('INVALID_READING', jsonb_build_object('digits', p_digits));
  return null;
end;
$$;

-- Last saved current reading before the month, else the meter's starting reading.
create or replace function public.flat_previous_reading(p_flat_id uuid, p_month date)
returns integer
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (select r.current_reading
       from public.meter_readings r
      where r.flat_id = p_flat_id and r.billing_month < p_month
      order by r.billing_month desc
      limit 1),
    (select m.starting_reading
       from public.meters m
      where m.flat_id = p_flat_id and m.replaced_at is null));
$$;

-- Average litres of the flat's previous three readings; null when there are none.
create or replace function public.flat_usual_usage(p_flat_id uuid, p_month date)
returns numeric
language sql
stable
set search_path = ''
as $$
  select avg(t.litres_used)::numeric
    from (select r.litres_used
            from public.meter_readings r
           where r.flat_id = p_flat_id and r.billing_month < p_month
           order by r.billing_month desc
           limit 3) t;
$$;

-- ---------------------------------------------------------------------------
-- One row per active flat for the month: previous reading, saved reading and bill status.
-- ---------------------------------------------------------------------------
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
  if p_block_id is null or not public.is_block_admin(p_block_id) then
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

-- ---------------------------------------------------------------------------
-- Save one flat's reading. Computes previous reading, litres and warnings itself; with a warning
-- and no confirmation nothing is written (research R4).
-- ---------------------------------------------------------------------------
create or replace function public.save_meter_reading(
  p_flat_id uuid, p_month date, p_current_reading integer, p_handling text,
  p_new_start_reading integer default null, p_note text default null, p_confirm boolean default false)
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
begin
  select f.id, f.apartment_id, f.block_id, f.is_active into v_flat
    from public.flats f where f.id = p_flat_id;
  if v_flat.id is null or not public.is_block_admin(v_flat.block_id) then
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

  v_previous := public.flat_previous_reading(p_flat_id, p_month);
  v_litres := public.meter_litres_used(v_previous, p_current_reading, v_digits, p_handling, v_new_start);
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
     new_start_reading, note, litres_used, warning, warning_confirmed)
  values
    (v_flat.apartment_id, v_flat.block_id, p_flat_id, p_month, v_previous, p_current_reading, p_handling,
     v_new_start, v_note, v_litres, v_warning, v_warning is not null)
  on conflict on constraint meter_readings_flat_month_key do update
     set previous_reading = excluded.previous_reading,
         current_reading = excluded.current_reading,
         handling = excluded.handling,
         new_start_reading = excluded.new_start_reading,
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

-- ---------------------------------------------------------------------------
-- Generate or regenerate the month's bills. Water charge per flat:
--   round(litres_used * total_tanker_cost / total_litres / 100) * 100   (paise, rounded once)
-- Unchanged bills are not rewritten, so a no-change regeneration leaves no audit rows.
-- ---------------------------------------------------------------------------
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

  select * into s from public.tanker_month_summary(p_block_id, p_month);
  if s.total_tankers = 0 then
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
    with calc as (
      select f.id as fid, f.flat_number::text as fnum, f.apartment_id as apt, r.id as rid,
             r.litres_used as lu,
             (round(r.litres_used::numeric * s.total_cost_paise / s.total_litres / 100) * 100)::bigint as water
        from public.flats f
        join public.meter_readings r on r.flat_id = f.id and r.billing_month = p_month
       where f.block_id = p_block_id and f.is_active
    ),
    old as (
      select b.flat_id as fid, b.water_charge_paise as water, b.total_paise as total
        from public.bills b
       where b.block_id = p_block_id and b.billing_month = p_month
    ),
    up as (
      insert into public.bills as b
        (apartment_id, block_id, flat_id, billing_month, reading_id, litres_used, tanker_cost_paise,
         tanker_litres, fixed_maintenance_paise, water_charge_paise, total_paise)
      select c.apt, p_block_id, c.fid, p_month, c.rid, c.lu, s.total_cost_paise, s.total_litres,
             v_fixed, c.water, v_fixed + c.water
        from calc c
      on conflict on constraint bills_flat_month_key do update
         set reading_id = excluded.reading_id,
             litres_used = excluded.litres_used,
             tanker_cost_paise = excluded.tanker_cost_paise,
             tanker_litres = excluded.tanker_litres,
             fixed_maintenance_paise = excluded.fixed_maintenance_paise,
             water_charge_paise = excluded.water_charge_paise,
             total_paise = excluded.total_paise,
             generated_at = now(),
             generated_by = auth.uid()
       where (b.reading_id, b.litres_used, b.tanker_cost_paise, b.tanker_litres,
              b.fixed_maintenance_paise, b.water_charge_paise)
             is distinct from
             (excluded.reading_id, excluded.litres_used, excluded.tanker_cost_paise, excluded.tanker_litres,
              excluded.fixed_maintenance_paise, excluded.water_charge_paise)
      returning b.flat_id as fid
    )
    select c.fid, c.fnum,
           (case
              when o.fid is null then 'new'
              when u.fid is not null and (o.water <> c.water or o.total <> v_fixed + c.water) then 'changed'
              else 'unchanged'
            end)::text,
           c.lu, o.water, c.water, o.total, v_fixed + c.water
      from calc c
      left join old o on o.fid = c.fid
      left join up u on u.fid = c.fid
     order by c.fnum;
end;
$$;

-- Flats whose bill no longer matches the tanker totals, fixed maintenance or reading.
create or replace function public.bills_out_of_date(p_block_id uuid, p_month date)
returns table (flat_id uuid, flat_number text)
language sql
stable
security invoker
set search_path = ''
as $$
  select s.flat_id, s.flat_number
    from public.billing_sheet(p_block_id, p_month) s
   where s.bill_status = 'out_of_date';
$$;

-- An owner's own bill for the month (RLS limits the rows to the caller's flat).
create or replace function public.my_flat_bills(p_month date)
returns table (
  flat_id uuid,
  flat_number text,
  previous_reading integer,
  current_reading integer,
  litres_used integer,
  fixed_maintenance_paise bigint,
  water_charge_paise bigint,
  total_paise bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select f.id, f.flat_number::text, r.previous_reading, r.current_reading, b.litres_used,
         b.fixed_maintenance_paise, b.water_charge_paise, b.total_paise
    from public.bills b
    join public.meter_readings r on r.id = b.reading_id
    join public.flats f on f.id = b.flat_id
   where b.billing_month = p_month
   order by f.flat_number;
$$;

-- Super admin: the month's bills under an active support grant, always logged (research R7).
create or replace function public.support_read_bills(p_block_id uuid, p_month date)
returns table (
  flat_id uuid,
  flat_number text,
  litres_used integer,
  fixed_maintenance_paise bigint,
  water_charge_paise bigint,
  total_paise bigint)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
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
          jsonb_build_object('read', 'bills', 'block_id', p_block_id, 'month', p_month));

  return query
    select f.id, f.flat_number::text, b.litres_used, b.fixed_maintenance_paise, b.water_charge_paise,
           b.total_paise
      from public.bills b
      join public.flats f on f.id = b.flat_id
     where b.block_id = p_block_id and b.billing_month = p_month
     order by f.flat_number;
end;
$$;

revoke execute on function public.meter_litres_used(integer, integer, integer, text, integer) from public, anon;
revoke execute on function public.flat_previous_reading(uuid, date) from public, anon;
revoke execute on function public.flat_usual_usage(uuid, date) from public, anon;
revoke execute on function public.billing_sheet(uuid, date) from public, anon;
revoke execute on function public.save_meter_reading(uuid, date, integer, text, integer, text, boolean) from public, anon;
revoke execute on function public.generate_bills(uuid, date) from public, anon;
revoke execute on function public.bills_out_of_date(uuid, date) from public, anon;
revoke execute on function public.my_flat_bills(date) from public, anon;
revoke execute on function public.support_read_bills(uuid, date) from public, anon;

grant execute on function public.meter_litres_used(integer, integer, integer, text, integer) to authenticated;
grant execute on function public.flat_previous_reading(uuid, date) to authenticated;
grant execute on function public.flat_usual_usage(uuid, date) to authenticated;
grant execute on function public.billing_sheet(uuid, date) to authenticated;
grant execute on function public.save_meter_reading(uuid, date, integer, text, integer, text, boolean) to authenticated;
grant execute on function public.generate_bills(uuid, date) to authenticated;
grant execute on function public.bills_out_of_date(uuid, date) to authenticated;
grant execute on function public.my_flat_bills(date) to authenticated;
grant execute on function public.support_read_bills(uuid, date) to authenticated;
