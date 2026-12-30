-- 0044_meter_replaced_old_final (010 US2): the previous reading is always carried forward by the
-- server (flat_previous_reading, 0020) and is never accepted from the app. A replaced meter may now
-- record the old meter's final reading so the litres used on the old meter are not lost:
--   litres = (old_final - previous) + (current - new_start)
-- Without old_final the earlier rule (current - new_start) still applies.

alter table public.meter_readings
  add column old_meter_final_reading integer
    check (old_meter_final_reading is null or old_meter_final_reading >= 0),
  add constraint meter_readings_old_final_only_replaced
    check (old_meter_final_reading is null or handling = 'replaced'),
  add constraint meter_readings_old_final_not_below_previous
    check (old_meter_final_reading is null or old_meter_final_reading >= previous_reading);

-- Replaced by an 8-argument version (the new argument has a default, so existing 7-argument calls
-- keep working). Dropped first so the two signatures cannot be ambiguous.
drop function public.save_meter_reading(uuid, date, integer, text, integer, text, boolean);

create function public.save_meter_reading(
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

revoke execute on function public.save_meter_reading(uuid, date, integer, text, integer, text, boolean, integer)
  from public, anon;
grant execute on function public.save_meter_reading(uuid, date, integer, text, integer, text, boolean, integer)
  to authenticated;
