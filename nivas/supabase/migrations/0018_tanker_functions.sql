-- 0018_tanker_functions (003): add/update/delete RPCs, pre-fill, month summary, history, support read.
-- research R2, R3, R5, R6, R7; contracts/database-api.md. Money is whole paise, water whole litres.

-- ---------------------------------------------------------------------------
-- Field validation and unit conversion shared by add and update.
-- ---------------------------------------------------------------------------
create or replace function public.tanker_check_fields(
  p_month date, p_delivery_date date, p_tanker_count integer,
  p_rate numeric, p_capacity_kl numeric, p_vendor text, p_note text)
returns table (rate_paise bigint, capacity_litres integer, vendor text, note text)
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_vendor text := btrim(coalesce(p_vendor, ''));
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if p_month is null or p_delivery_date is null
     or p_month <> date_trunc('month', p_month)::date
     or date_trunc('month', p_delivery_date)::date <> p_month then
    perform public.raise_app_error('DATE_OUT_OF_MONTH');
  end if;
  if p_tanker_count is null or p_tanker_count < 1 then
    perform public.raise_app_error('INVALID_TANKER_COUNT');
  end if;
  if p_rate is null or p_rate < 0 or p_rate <> round(p_rate, 2) or p_rate >= 1000000000000 then
    perform public.raise_app_error('INVALID_RATE');
  end if;
  if p_capacity_kl is null or p_capacity_kl <= 0 or p_capacity_kl > 50
     or p_capacity_kl <> round(p_capacity_kl, 3) then
    perform public.raise_app_error('INVALID_CAPACITY');
  end if;
  if char_length(v_vendor) not between 1 and 100 then
    perform public.raise_app_error('INVALID_VENDOR');
  end if;
  if v_note is not null and char_length(v_note) > 500 then
    perform public.raise_app_error('INVALID_NOTE');
  end if;

  return query select (p_rate * 100)::bigint, (p_capacity_kl * 1000)::integer, v_vendor, v_note;
end;
$$;

-- ---------------------------------------------------------------------------
-- add / update / delete (SECURITY INVOKER: RLS and the closed-month trigger still apply)
-- ---------------------------------------------------------------------------
create or replace function public.add_tanker_delivery(
  p_block_id uuid, p_month date, p_delivery_date date, p_tanker_count integer,
  p_rate numeric, p_capacity_kl numeric, p_vendor text, p_note text default null)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_apartment uuid;
  v_f record;
  v_id uuid;
begin
  if p_block_id is null or not public.is_block_admin(p_block_id) then
    perform public.raise_not_allowed();
  end if;
  select b.apartment_id into v_apartment from public.blocks b where b.id = p_block_id;

  select * into v_f from public.tanker_check_fields(
    p_month, p_delivery_date, p_tanker_count, p_rate, p_capacity_kl, p_vendor, p_note);

  insert into public.tanker_deliveries
    (apartment_id, block_id, delivery_date, tanker_count, rate_paise, capacity_litres, vendor, note)
  values
    (v_apartment, p_block_id, p_delivery_date, p_tanker_count, v_f.rate_paise, v_f.capacity_litres,
     v_f.vendor, v_f.note)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.update_tanker_delivery(
  p_delivery_id uuid, p_month date, p_delivery_date date, p_tanker_count integer,
  p_rate numeric, p_capacity_kl numeric, p_vendor text, p_note text default null)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_block uuid;
  v_f record;
begin
  select d.block_id into v_block from public.tanker_deliveries d where d.id = p_delivery_id;
  if v_block is null then
    perform public.raise_app_error('NOT_FOUND');
  end if;
  if not public.is_block_admin(v_block) then
    perform public.raise_not_allowed();
  end if;

  select * into v_f from public.tanker_check_fields(
    p_month, p_delivery_date, p_tanker_count, p_rate, p_capacity_kl, p_vendor, p_note);

  update public.tanker_deliveries
     set delivery_date = p_delivery_date,
         tanker_count = p_tanker_count,
         rate_paise = v_f.rate_paise,
         capacity_litres = v_f.capacity_litres,
         vendor = v_f.vendor,
         note = v_f.note
   where id = p_delivery_id;
end;
$$;

create or replace function public.delete_tanker_delivery(p_delivery_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_block uuid;
begin
  select d.block_id into v_block from public.tanker_deliveries d where d.id = p_delivery_id;
  if v_block is null then
    perform public.raise_app_error('NOT_FOUND');
  end if;
  if not public.is_block_admin(v_block) then
    perform public.raise_not_allowed();
  end if;
  delete from public.tanker_deliveries where id = p_delivery_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Pre-fill: the block's latest entry, else the block's effective defaults (research R3).
-- ---------------------------------------------------------------------------
create or replace function public.tanker_prefill(p_block_id uuid)
returns table (rate_paise bigint, capacity_litres integer, source text)
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if p_block_id is null or not public.is_block_admin(p_block_id) then
    perform public.raise_not_allowed();
  end if;

  return query
    select d.rate_paise, d.capacity_litres, 'last_entry'::text
      from public.tanker_deliveries d
     where d.block_id = p_block_id
     order by d.delivery_date desc, d.created_at desc
     limit 1;
  if found then
    return;
  end if;

  return query
    select s.tanker_rate_paise, s.tanker_capacity_litres, 'block_default'::text
      from public.effective_block_settings s
     where s.block_id = p_block_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Month summary. Exact sums, then ONE division on the totals, rounded once to whole paise.
-- Never an average of per-row rates (Principle VI).
-- ---------------------------------------------------------------------------
create or replace function public.tanker_month_summary(p_block_id uuid, p_month date)
returns table (
  total_tankers bigint,
  total_cost_paise bigint,
  total_litres bigint,
  avg_rate_paise bigint,
  cost_per_kl_paise bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  with t as (
    select coalesce(sum(d.tanker_count), 0)::bigint as tankers,
           coalesce(sum(d.tanker_count::bigint * d.rate_paise), 0)::bigint as cost,
           coalesce(sum(d.tanker_count::bigint * d.capacity_litres), 0)::bigint as litres
      from public.tanker_deliveries d
     where d.block_id = p_block_id
       and d.delivery_date >= date_trunc('month', p_month)::date
       and d.delivery_date < (date_trunc('month', p_month) + interval '1 month')::date
  )
  select tankers, cost, litres,
         case when tankers > 0 then round(cost::numeric / tankers)::bigint end,
         case when litres > 0 then round(cost::numeric * 1000 / litres)::bigint end
    from t;
$$;

-- ---------------------------------------------------------------------------
-- Block history including deleted rows (the audit log outlives the table rows).
-- ---------------------------------------------------------------------------
create or replace function public.tanker_history(p_block_id uuid, p_limit integer default 50)
returns table (
  id bigint,
  row_id uuid,
  action text,
  created_at timestamptz,
  actor_email text,
  old_values jsonb,
  new_values jsonb)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_block_id is null or not public.is_block_admin(p_block_id) then
    perform public.raise_not_allowed();
  end if;
  return query
    select a.id, a.row_id, a.action, a.created_at, u.email::text, a.old_values, a.new_values
      from public.audit_log a
      left join auth.users u on u.id = a.actor_id
     where a.table_name = 'tanker_deliveries' and a.block_id = p_block_id
     order by a.created_at desc, a.id desc
     limit least(greatest(coalesce(p_limit, 50), 1), 200);
end;
$$;

-- ---------------------------------------------------------------------------
-- Super admin: summary only, under an active support grant, always logged (research R6).
-- ---------------------------------------------------------------------------
create or replace function public.support_read_tanker_summary(p_block_id uuid, p_month date)
returns table (
  total_tankers bigint,
  total_cost_paise bigint,
  total_litres bigint,
  avg_rate_paise bigint,
  cost_per_kl_paise bigint)
language plpgsql
security definer
set search_path = ''
as $$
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
          jsonb_build_object('read', 'tanker_month_summary', 'block_id', p_block_id, 'month', p_month));

  return query select * from public.tanker_month_summary(p_block_id, p_month);
end;
$$;

revoke execute on function public.tanker_check_fields(date, date, integer, numeric, numeric, text, text)
  from public, anon;
revoke execute on function public.add_tanker_delivery(uuid, date, date, integer, numeric, numeric, text, text)
  from public, anon;
revoke execute on function public.update_tanker_delivery(uuid, date, date, integer, numeric, numeric, text, text)
  from public, anon;
revoke execute on function public.delete_tanker_delivery(uuid) from public, anon;
revoke execute on function public.tanker_prefill(uuid) from public, anon;
revoke execute on function public.tanker_month_summary(uuid, date) from public, anon;
revoke execute on function public.tanker_history(uuid, integer) from public, anon;
revoke execute on function public.support_read_tanker_summary(uuid, date) from public, anon;

grant execute on function public.add_tanker_delivery(uuid, date, date, integer, numeric, numeric, text, text)
  to authenticated;
grant execute on function public.update_tanker_delivery(uuid, date, date, integer, numeric, numeric, text, text)
  to authenticated;
grant execute on function public.delete_tanker_delivery(uuid) to authenticated;
grant execute on function public.tanker_prefill(uuid) to authenticated;
grant execute on function public.tanker_month_summary(uuid, date) to authenticated;
grant execute on function public.tanker_history(uuid, integer) to authenticated;
grant execute on function public.support_read_tanker_summary(uuid, date) to authenticated;
