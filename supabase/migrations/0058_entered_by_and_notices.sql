-- 0058_entered_by_and_notices (feature 014 US5): "Entered by" for the last person who changed an
-- entry, names for it, and one in-app notice to the block admin for each change a secretary makes.
-- Audit rows already come from the existing audit_row_change triggers. research R4, R5.

-- ---------------------------------------------------------------------------
-- updated_by (data-model.md "Author columns")
-- ---------------------------------------------------------------------------
alter table public.tanker_deliveries
  add column updated_by uuid references auth.users (id) on delete set null;
alter table public.expenses
  add column updated_by uuid references auth.users (id) on delete set null;
alter table public.meter_readings
  add column updated_by uuid references auth.users (id) on delete set null;

create or replace function public.set_updated_by()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end;
$$;
revoke execute on function public.set_updated_by() from public, anon, authenticated;

create trigger tanker_deliveries_updated_by before update on public.tanker_deliveries
  for each row execute function public.set_updated_by();
create trigger expenses_updated_by before update on public.expenses
  for each row execute function public.set_updated_by();
create trigger meter_readings_updated_by before update on public.meter_readings
  for each row execute function public.set_updated_by();

-- ---------------------------------------------------------------------------
-- Names for "Entered by" (block members only)
-- ---------------------------------------------------------------------------
create or replace function public.entry_author_names(p_block_id uuid, p_user_ids uuid[])
returns table (user_id uuid, name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_apartment uuid;
begin
  if p_block_id is null or not public.is_block_member(p_block_id) then
    perform public.raise_not_allowed();
  end if;
  select b.apartment_id into v_apartment from public.blocks b where b.id = p_block_id;
  return query
    select u.id, public.transfer_person_name(u.id, v_apartment)
      from (select distinct x as id from unnest(coalesce(p_user_ids, '{}')) x
             where x is not null limit 200) u;
end;
$$;
revoke execute on function public.entry_author_names(uuid, uuid[]) from public, anon;
grant execute on function public.entry_author_names(uuid, uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- One notice to the block admin per secretary change.
-- ---------------------------------------------------------------------------
create or replace function public.rupees_text(p_paise numeric)
returns text
language sql
immutable
set search_path = ''
as $$
  select '₹' || to_char(p_paise / 100.0, 'FM999999999990.00');
$$;
revoke execute on function public.rupees_text(numeric) from public, anon, authenticated;

create or replace function public.notify_secretary_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_block uuid := (v_row ->> 'block_id')::uuid;
  v_apartment uuid := (v_row ->> 'apartment_id')::uuid;
  v_perm text;
  v_admin uuid;
  v_who text;
  v_verb text := case tg_op when 'INSERT' then 'added' when 'UPDATE' then 'changed' else 'deleted' end;
  v_title text;
  v_body text;
  v_flat text;
begin
  if auth.uid() is null or v_block is null or public.is_block_admin(v_block) then
    return null;
  end if;
  v_perm := case tg_table_name
    when 'tanker_deliveries' then 'tankers'
    when 'expenses' then 'expenses'
    when 'meter_readings' then 'readings'
    when 'payments' then 'payments'
    when 'bills' then 'bills'
  end;
  if not public.secretary_can(v_block, v_perm) then
    return null;
  end if;
  v_admin := public.block_admin_user(v_block);
  if v_admin is null or v_admin = auth.uid() then
    return null;
  end if;
  v_who := public.transfer_person_name(auth.uid(), v_apartment);

  if tg_table_name = 'tanker_deliveries' then
    v_title := 'Secretary ' || v_verb || ' a tanker entry';
    v_body := format('%s %s a tanker entry for %s: %s tanker(s), %s L each, %s each.', v_who, v_verb,
      public.ist_date_text((v_row ->> 'delivery_date')::date), v_row ->> 'tanker_count',
      v_row ->> 'capacity_litres', public.rupees_text((v_row ->> 'rate_paise')::numeric));
  elsif tg_table_name = 'expenses' then
    v_title := 'Secretary ' || v_verb || ' an expense';
    v_body := format('%s %s an expense on %s: %s, %s.', v_who, v_verb,
      public.ist_date_text((v_row ->> 'expense_date')::date), replace(v_row ->> 'category', '_', ' '),
      public.rupees_text((v_row ->> 'amount_paise')::numeric));
  elsif tg_table_name = 'meter_readings' then
    select f.flat_number::text into v_flat from public.flats f where f.id = (v_row ->> 'flat_id')::uuid;
    v_title := 'Secretary entered a meter reading';
    v_body := format('%s %s the reading for flat %s, %s: %s (%s L used).', v_who,
      case tg_op when 'INSERT' then 'entered' when 'UPDATE' then 'changed' else 'deleted' end, v_flat,
      to_char((v_row ->> 'billing_month')::date, 'Mon YYYY'), v_row ->> 'current_reading',
      v_row ->> 'litres_used');
  elsif tg_table_name = 'payments' then
    -- Only the secretary's own review actions: cash recorded, or a status change.
    if not ((tg_op = 'INSERT' and v_row ->> 'method' = 'cash')
            or (tg_op = 'UPDATE' and (v_old ->> 'status') is distinct from (v_row ->> 'status'))) then
      return null;
    end if;
    select f.flat_number::text into v_flat from public.flats f where f.id = (v_row ->> 'flat_id')::uuid;
    v_title := 'Secretary reviewed a payment';
    v_body := format('%s %s a payment of %s for flat %s.', v_who,
      case when tg_op = 'INSERT' then 'recorded cash for'
           when v_row ->> 'status' = 'verified' then 'verified'
           when v_old ->> 'status' = 'verified' then 'undid the verification of'
           else 'rejected' end,
      public.rupees_text((v_row ->> 'amount_paise')::numeric), v_flat);
  else
    -- bills: one notice per generate run. now() is fixed for the transaction, so later rows of the
    -- same run find the notice already written.
    v_title := 'Secretary generated bills for ' || to_char((v_row ->> 'billing_month')::date, 'Mon YYYY');
    if exists (select 1 from public.user_notices n
                where n.user_id = v_admin and n.kind = 'secretary_change' and n.block_id = v_block
                  and n.title = v_title and n.created_at = now()) then
      return null;
    end if;
    v_body := format('%s generated the bills for %s.', v_who,
      to_char((v_row ->> 'billing_month')::date, 'Mon YYYY'));
  end if;

  perform public.add_notice(v_admin, v_apartment, v_block, 'secretary_change', v_title, v_body);
  return null;
end;
$$;
revoke execute on function public.notify_secretary_change() from public, anon, authenticated;

create trigger tanker_deliveries_secretary_notice
  after insert or update or delete on public.tanker_deliveries
  for each row execute function public.notify_secretary_change();
create trigger expenses_secretary_notice
  after insert or update or delete on public.expenses
  for each row execute function public.notify_secretary_change();
create trigger meter_readings_secretary_notice
  after insert or update on public.meter_readings
  for each row execute function public.notify_secretary_change();
create trigger payments_secretary_notice
  after insert or update on public.payments
  for each row execute function public.notify_secretary_change();
create trigger bills_secretary_notice
  after insert or update on public.bills
  for each row execute function public.notify_secretary_change();
