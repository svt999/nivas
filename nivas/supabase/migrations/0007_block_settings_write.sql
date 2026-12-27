-- 0007_block_settings_write: block overrides of apartment defaults (US4, FR-021–FR-023).
-- The block admin of the block or the apartment admin may change them (option B, spec FR-021).
-- See data-model.md § block_settings, contracts/database-api.md.

create policy block_settings_update_admins on public.block_settings
  for update to authenticated
  using ((select public.is_block_admin(block_id)))
  with check ((select public.is_block_admin(block_id)));

-- Replaces all five overrides of the block. A null parameter removes that override
-- (the block uses the apartment value again). Same conversion and checks as 0006.
create or replace function public.set_block_settings(
  p_block_id uuid,
  p_fixed_maintenance numeric,
  p_tanker_capacity_kl numeric,
  p_tanker_rate numeric,
  p_meter_digits smallint,
  p_billing_day smallint
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_fixed bigint;
  v_capacity integer;
  v_rate bigint;
begin
  if p_block_id is null or not public.is_block_admin(p_block_id) then
    perform public.raise_not_allowed();
  end if;

  v_fixed := public.rupees_to_paise(p_fixed_maintenance, 'fixed_maintenance');
  v_capacity := public.kl_to_litres(p_tanker_capacity_kl);
  v_rate := public.rupees_to_paise(p_tanker_rate, 'tanker_rate');
  perform public.check_digits_and_day(p_meter_digits, p_billing_day);

  update public.block_settings
     set fixed_maintenance_paise = v_fixed,
         tanker_capacity_litres = v_capacity,
         tanker_rate_paise = v_rate,
         meter_digits = p_meter_digits,
         billing_day = p_billing_day
   where block_id = p_block_id;
end;
$$;

revoke execute on function public.set_block_settings(uuid, numeric, numeric, numeric, smallint, smallint)
  from public, anon;
grant execute on function public.set_block_settings(uuid, numeric, numeric, numeric, smallint, smallint)
  to authenticated;
