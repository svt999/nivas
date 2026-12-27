-- 0008_meters: per-flat meter corrections and the meter lock (US5, FR-024–FR-028, research R14).
-- Feature 4 sets meters.locked_at when the first reading is saved. After that, digits and the
-- starting reading can only change by recording a meter replacement (Feature 4).

create or replace function public.enforce_meter_lock()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.locked_at is not null and (
       new.digits is distinct from old.digits
       or new.starting_reading is distinct from old.starting_reading
       or new.locked_at is null) then
    perform public.raise_app_error('METER_LOCKED');
  end if;
  return new;
end;
$$;

create trigger meters_enforce_lock
  before update on public.meters
  for each row execute function public.enforce_meter_lock();

-- Corrects the current meter of a flat while it is unlocked.
create or replace function public.update_flat_meter(p_flat_id uuid, p_digits smallint, p_starting_reading integer)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_block uuid;
  v_locked timestamptz;
begin
  select f.block_id into v_block from public.flats f where f.id = p_flat_id;
  if v_block is null or not public.is_block_admin(v_block) then
    perform public.raise_not_allowed();
  end if;

  select m.locked_at into v_locked
    from public.meters m
   where m.flat_id = p_flat_id and m.replaced_at is null;
  if v_locked is not null then
    perform public.raise_app_error('METER_LOCKED');
  end if;

  perform public.check_meter(p_digits, p_starting_reading);

  update public.meters
     set digits = p_digits, starting_reading = p_starting_reading
   where flat_id = p_flat_id and replaced_at is null;
end;
$$;

revoke execute on function public.enforce_meter_lock() from public, anon, authenticated;
revoke execute on function public.update_flat_meter(uuid, smallint, integer) from public, anon;
grant execute on function public.update_flat_meter(uuid, smallint, integer) to authenticated;
