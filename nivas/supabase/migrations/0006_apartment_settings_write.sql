-- 0006_apartment_settings_write: apartment admins change apartment defaults (US3).
-- Amounts arrive as exact decimals (the app sends strings, research R6) and are converted here.
-- See data-model.md § apartment_settings, contracts/database-api.md.

-- ---------------------------------------------------------------------------
-- Shared converters (also used by set_block_settings in 0007). Raise INVALID_SETTING with
-- detail {"setting": "..."} so the app can say which field is wrong.
-- ---------------------------------------------------------------------------
create or replace function public.invalid_setting(p_setting text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform public.raise_app_error('INVALID_SETTING', jsonb_build_object('setting', p_setting));
end;
$$;

-- Rupees (≥ 0, at most 2 decimals) → whole paise. Null stays null.
create or replace function public.rupees_to_paise(p_rupees numeric, p_setting text)
returns bigint
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_rupees is null then
    return null;
  end if;
  if p_rupees < 0 or p_rupees <> round(p_rupees, 2) or p_rupees >= 1000000000000 then
    perform public.invalid_setting(p_setting);
  end if;
  return (p_rupees * 100)::bigint;
end;
$$;

-- KL (more than 0, at most 50, at most 3 decimals = whole litres) → litres. Null stays null.
create or replace function public.kl_to_litres(p_kl numeric)
returns integer
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_kl is null then
    return null;
  end if;
  if p_kl <= 0 or p_kl > 50 or p_kl <> round(p_kl, 3) then
    perform public.invalid_setting('tanker_capacity');
  end if;
  return (p_kl * 1000)::integer;
end;
$$;

-- Range checks for the two whole-number settings. Null passes (callers decide if it is allowed).
create or replace function public.check_digits_and_day(p_meter_digits smallint, p_billing_day smallint)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_meter_digits is not null and p_meter_digits not between 4 and 8 then
    perform public.invalid_setting('meter_digits');
  end if;
  if p_billing_day is not null and p_billing_day not between 1 and 28 then
    perform public.invalid_setting('billing_day');
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- RLS: apartment admins may update their apartment's settings row.
-- ---------------------------------------------------------------------------
create policy apartment_settings_update_admins on public.apartment_settings
  for update to authenticated
  using ((select public.is_apartment_admin(apartment_id)))
  with check ((select public.is_apartment_admin(apartment_id)));

-- ---------------------------------------------------------------------------
-- set_apartment_settings (SECURITY INVOKER: RLS applies; explicit check gives a clear error).
-- p_tanker_rate null ⇒ "not set". Every other value is required.
-- ---------------------------------------------------------------------------
create or replace function public.set_apartment_settings(
  p_apartment_id uuid,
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
  if p_apartment_id is null or not public.is_apartment_admin(p_apartment_id) then
    perform public.raise_not_allowed();
  end if;

  if p_fixed_maintenance is null then
    perform public.invalid_setting('fixed_maintenance');
  end if;
  if p_tanker_capacity_kl is null then
    perform public.invalid_setting('tanker_capacity');
  end if;
  if p_meter_digits is null then
    perform public.invalid_setting('meter_digits');
  end if;
  if p_billing_day is null then
    perform public.invalid_setting('billing_day');
  end if;

  v_fixed := public.rupees_to_paise(p_fixed_maintenance, 'fixed_maintenance');
  v_capacity := public.kl_to_litres(p_tanker_capacity_kl);
  v_rate := public.rupees_to_paise(p_tanker_rate, 'tanker_rate');
  perform public.check_digits_and_day(p_meter_digits, p_billing_day);

  update public.apartment_settings
     set fixed_maintenance_paise = v_fixed,
         tanker_capacity_litres = v_capacity,
         tanker_rate_paise = v_rate,
         meter_digits = p_meter_digits,
         billing_day = p_billing_day
   where apartment_id = p_apartment_id;
end;
$$;

revoke execute on function
  public.invalid_setting(text),
  public.rupees_to_paise(numeric, text),
  public.kl_to_litres(numeric),
  public.check_digits_and_day(smallint, smallint),
  public.set_apartment_settings(uuid, numeric, numeric, numeric, smallint, smallint)
from public, anon;

grant execute on function
  public.invalid_setting(text),
  public.rupees_to_paise(numeric, text),
  public.kl_to_litres(numeric),
  public.check_digits_and_day(smallint, smallint),
  public.set_apartment_settings(uuid, numeric, numeric, numeric, smallint, smallint)
to authenticated;
