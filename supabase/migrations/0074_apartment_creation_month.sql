-- New apartments start tracking in the IST calendar month when they are created.
-- Existing apartments keep their manually configured block start months.
alter table public.apartments
  add column tracking_start_month date
  check (tracking_start_month is null or extract(day from tracking_start_month) = 1);

create or replace function public.create_apartment(p_name text, p_address text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_address text := btrim(coalesce(p_address, ''));
  v_id uuid;
begin
  if not public.is_platform_admin() then
    perform public.raise_not_allowed();
  end if;
  if char_length(v_name) not between 1 and 120 then
    perform public.raise_app_error('INVALID_APARTMENT_NAME');
  end if;
  if v_address = '' then
    perform public.raise_app_error('INVALID_APARTMENT_ADDRESS');
  end if;

  insert into public.apartments (name, address, tracking_start_month)
  values (v_name, v_address, date_trunc('month', public.today_ist())::date)
  returning id into v_id;
  insert into public.blocks (apartment_id, name) values (v_id, 'Main');
  return v_id;
end;
$$;

create or replace function public.set_starting_balance(p_block_id uuid, p_start_month date, p_amount numeric)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_apartment uuid := public.require_block_admin(p_block_id);
  v_month date;
  v_tracking_month date;
  v_paise bigint := public.signed_amount_to_paise(p_amount);
begin
  select a.tracking_start_month into v_tracking_month
    from public.apartments a where a.id = v_apartment;
  v_month := coalesce(v_tracking_month, public.month_from_text(p_start_month));

  insert into public.block_balance_starts (block_id, apartment_id, start_month, opening_paise, created_by, updated_by)
  values (p_block_id, v_apartment, v_month, v_paise, auth.uid(), auth.uid())
  on conflict (block_id) do update
    set start_month = excluded.start_month, opening_paise = excluded.opening_paise, updated_by = auth.uid();
end;
$$;

create or replace function public.block_tracking_start_month(p_block_id uuid)
returns table (tracking_start_month date)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_apartment uuid := public.require_block_admin(p_block_id);
begin
  return query
    select a.tracking_start_month from public.apartments a where a.id = v_apartment;
end;
$$;

revoke execute on function public.block_tracking_start_month(uuid) from public, anon;
grant execute on function public.block_tracking_start_month(uuid) to authenticated;
