-- 0056_secretary_functions (feature 014): permission checks, appoint / change / remove, the
-- caller's own appointment, settle-on-read for end dates, and the secretary notice kinds.
-- specs/014-block-secretary/contracts/rpc.md; research R2, R5, R6.

-- ---------------------------------------------------------------------------
-- Notice kinds and "dismiss all"
-- ---------------------------------------------------------------------------
alter table public.user_notices drop constraint user_notices_kind_known;
alter table public.user_notices
  add constraint user_notices_kind_known check (kind in (
    'transfer_request', 'transfer_reminder', 'transfer_declined', 'transfer_expired',
    'transfer_cancelled', 'transfer_superseded', 'transfer_accepted', 'new_admin',
    'secretary_appointed', 'secretary_changed', 'secretary_removed', 'secretary_ended',
    'secretary_change'));

create or replace function public.dismiss_notices(p_kind text default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  update public.user_notices set dismissed_at = now()
   where user_id = auth.uid() and dismissed_at is null and (p_kind is null or kind = p_kind);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke execute on function public.dismiss_notices(text) from public, anon;
grant execute on function public.dismiss_notices(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Permission checks (research R2). The end date is compared with today in India time on every
-- call, so access stops at midnight without any scheduled job.
-- ---------------------------------------------------------------------------
create or replace function public.secretary_can(p_block_id uuid, p_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.memberships m
      join public.secretary_permissions s on s.membership_id = m.id
      join public.apartments a on a.id = m.apartment_id and a.status = 'active'
      join auth.users u on u.id = m.user_id
     where m.user_id = (select auth.uid())
       and m.role = 'secretary' and m.ended_at is null
       and m.block_id = p_block_id
       and (u.banned_until is null or u.banned_until <= now())
       and (s.ends_on is null or public.today_ist() <= s.ends_on)
       and case p_permission
             when 'readings' then s.can_readings
             when 'tankers'  then s.can_tankers
             when 'expenses' then s.can_expenses
             when 'payments' then s.can_payments
             when 'bills'    then s.can_bills
             else false
           end);
$$;

create or replace function public.can_block_task(p_block_id uuid, p_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_block_id is not null
     and (public.is_block_admin(p_block_id) or public.secretary_can(p_block_id, p_permission));
$$;

revoke execute on function public.secretary_can(uuid, text) from public, anon;
revoke execute on function public.can_block_task(uuid, text) from public, anon;
grant execute on function public.secretary_can(uuid, text) to authenticated;
grant execute on function public.can_block_task(uuid, text) to authenticated;

-- The caller is the block's own admin (not the apartment admin): only they manage the secretary.
create or replace function public.is_own_block_admin(p_block_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
      join public.apartments a on a.id = m.apartment_id and a.status = 'active'
     where m.user_id = (select auth.uid()) and m.role = 'block_admin'
       and m.block_id = p_block_id and m.ended_at is null);
$$;
revoke execute on function public.is_own_block_admin(uuid) from public, anon;
grant execute on function public.is_own_block_admin(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Internal helpers
-- ---------------------------------------------------------------------------
create or replace function public.block_admin_user(p_block_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id from public.memberships m
   where m.block_id = p_block_id and m.role = 'block_admin' and m.ended_at is null
   limit 1;
$$;
revoke execute on function public.block_admin_user(uuid) from public, anon, authenticated;

-- "meter readings, tanker entries" for notices.
create or replace function public.secretary_permission_text(
  p_readings boolean, p_tankers boolean, p_expenses boolean, p_payments boolean, p_bills boolean)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(array_to_string(array_remove(array[
    case when p_readings then 'meter readings' end,
    case when p_tankers  then 'tanker entries' end,
    case when p_expenses then 'expenses' end,
    case when p_payments then 'verify payments' end,
    case when p_bills    then 'generate bills' end], null), ', '), 'none');
$$;
revoke execute on function public.secretary_permission_text(boolean, boolean, boolean, boolean, boolean)
  from public, anon, authenticated;

create or replace function public.ist_date_text(p_date date)
returns text
language sql
immutable
set search_path = ''
as $$
  select to_char(p_date, 'DD Mon YYYY');
$$;
revoke execute on function public.ist_date_text(date) from public, anon, authenticated;

-- Ends one secretary appointment and sends the notices for that reason. Idempotent.
create or replace function public.end_secretary(p_membership_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_m public.memberships;
  v_s public.secretary_permissions;
  v_admin uuid;
  v_name text;
  v_block_name text;
  v_ended_at timestamptz;
begin
  select * into v_m from public.memberships m
   where m.id = p_membership_id and m.role = 'secretary' for update;
  select * into v_s from public.secretary_permissions s where s.membership_id = p_membership_id;
  if v_m.id is null or v_s.membership_id is null or v_s.end_reason is not null then
    return;
  end if;

  v_ended_at := case
    when p_reason = 'end_date' and v_s.ends_on is not null
      then ((v_s.ends_on + 1)::timestamp at time zone 'Asia/Kolkata')
    else now()
  end;
  -- The reason is written first, so the memberships trigger (0059) sees it and does nothing more.
  update public.secretary_permissions
     set end_reason = p_reason, end_noticed = true
   where membership_id = p_membership_id;
  if v_m.ended_at is null then
    update public.memberships set ended_at = greatest(v_ended_at, v_m.created_at)
     where id = p_membership_id;
  end if;

  v_admin := public.block_admin_user(v_m.block_id);
  v_name := public.transfer_person_name(v_m.user_id, v_m.apartment_id);
  select b.name into v_block_name from public.blocks b where b.id = v_m.block_id;

  if p_reason in ('removed', 'replaced') then
    perform public.add_notice(v_m.user_id, v_m.apartment_id, v_m.block_id, 'secretary_removed',
      'Secretary access removed',
      format('Your secretary access for %s has been removed by the block admin.', v_block_name));
  else
    perform public.add_notice(v_m.user_id, v_m.apartment_id, v_m.block_id, 'secretary_ended',
      'Secretary access ended',
      format('Your secretary access for %s has ended (%s).', v_block_name,
        case p_reason
          when 'end_date' then 'end date ' || public.ist_date_text(v_s.ends_on) || ' reached'
          when 'ownership_ended' then 'you no longer own a flat in this block'
          when 'became_admin' then 'you are now the block admin'
          else 'your account was deactivated'
        end));
    if v_admin is not null and v_admin <> v_m.user_id then
      perform public.add_notice(v_admin, v_m.apartment_id, v_m.block_id, 'secretary_ended',
        'Secretary access ended',
        format('%s''s secretary access for %s has ended (%s).', v_name, v_block_name,
          case p_reason
            when 'end_date' then 'end date ' || public.ist_date_text(v_s.ends_on) || ' reached'
            when 'ownership_ended' then 'they no longer own a flat in this block'
            when 'became_admin' then 'they are now the block admin'
            else 'their account was deactivated'
          end));
    end if;
  end if;
end;
$$;
revoke execute on function public.end_secretary(uuid, text) from public, anon, authenticated;

-- Settle-on-read (research R6): appointments whose end date has passed are recorded as ended.
create or replace function public.settle_secretaries()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  for r in
    select m.id from public.memberships m
      join public.secretary_permissions s on s.membership_id = m.id
     where m.role = 'secretary' and m.ended_at is null and s.end_reason is null
       and s.ends_on is not null and s.ends_on < public.today_ist()
  loop
    perform public.end_secretary(r.id, 'end_date');
  end loop;
end;
$$;
revoke execute on function public.settle_secretaries() from public, anon, authenticated;

-- my_notices now settles first (was a stable SQL function in 0052; same result columns).
create or replace function public.my_notices()
returns table (id uuid, apartment_id uuid, block_id uuid, kind text, title text, body text,
               created_at timestamptz)
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.settle_secretaries();
  return query
    select n.id, n.apartment_id, n.block_id, n.kind, n.title, n.body, n.created_at
      from public.user_notices n
     where n.user_id = (select auth.uid()) and n.dismissed_at is null
     order by n.created_at desc
     limit 50;
end;
$$;
revoke execute on function public.my_notices() from public, anon;
grant execute on function public.my_notices() to authenticated;

-- ---------------------------------------------------------------------------
-- Read the appointment
-- ---------------------------------------------------------------------------
create or replace function public.my_secretary()
returns table (block_id uuid, apartment_id uuid, permissions jsonb, ends_on date)
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.settle_secretaries();
  return query
    select m.block_id, m.apartment_id,
           jsonb_build_object('readings', s.can_readings, 'tankers', s.can_tankers,
                              'expenses', s.can_expenses, 'payments', s.can_payments,
                              'bills', s.can_bills),
           s.ends_on
      from public.memberships m
      join public.secretary_permissions s on s.membership_id = m.id
      join public.apartments a on a.id = m.apartment_id and a.status = 'active'
     where m.user_id = (select auth.uid()) and m.role = 'secretary' and m.ended_at is null;
end;
$$;
revoke execute on function public.my_secretary() from public, anon;
grant execute on function public.my_secretary() to authenticated;

create or replace function public.block_secretary(p_block_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v jsonb;
begin
  if p_block_id is null or not public.is_block_admin(p_block_id) then
    perform public.raise_not_allowed();
  end if;
  perform public.settle_secretaries();
  select jsonb_build_object(
           'membership_id', m.id, 'user_id', m.user_id,
           'name', public.transfer_person_name(m.user_id, m.apartment_id),
           'flat_numbers', (select coalesce(jsonb_agg(f.flat_number::text order by f.flat_number), '[]'::jsonb)
                              from public.memberships o join public.flats f on f.id = o.flat_id
                             where o.user_id = m.user_id and o.block_id = m.block_id
                               and o.role = 'owner' and o.ended_at is null),
           'permissions', jsonb_build_object('readings', s.can_readings, 'tankers', s.can_tankers,
                                             'expenses', s.can_expenses, 'payments', s.can_payments,
                                             'bills', s.can_bills),
           'ends_on', s.ends_on,
           'appointed_at', m.created_at)
    into v
    from public.memberships m
    join public.secretary_permissions s on s.membership_id = m.id
   where m.block_id = p_block_id and m.role = 'secretary' and m.ended_at is null;
  return v;
end;
$$;
revoke execute on function public.block_secretary(uuid) from public, anon;
grant execute on function public.block_secretary(uuid) to authenticated;

-- Eligible members: same rule as admin transfer (feature 013), minus the block admin.
create or replace function public.secretary_candidates(p_block_id uuid)
returns table (user_id uuid, name text, flat_numbers text[])
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_apartment uuid;
begin
  if p_block_id is null or not public.is_own_block_admin(p_block_id) then
    perform public.raise_not_allowed();
  end if;
  select b.apartment_id into v_apartment from public.blocks b where b.id = p_block_id;
  return query
    select m.user_id, public.transfer_person_name(m.user_id, v_apartment),
           array_agg(f.flat_number::text order by f.flat_number)
      from public.memberships m
      join public.flats f on f.id = m.flat_id
     where m.block_id = p_block_id and m.role = 'owner' and m.ended_at is null
       and public.is_transfer_eligible('block', v_apartment, p_block_id, m.user_id, auth.uid())
     group by m.user_id
     order by 2;
end;
$$;
revoke execute on function public.secretary_candidates(uuid) from public, anon;
grant execute on function public.secretary_candidates(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Appoint / change / remove (block admin only)
-- ---------------------------------------------------------------------------
create or replace function public.secretary_check_choices(
  p_readings boolean, p_tankers boolean, p_expenses boolean, p_payments boolean, p_bills boolean,
  p_ends_on date)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not (coalesce(p_readings, false) or coalesce(p_tankers, false) or coalesce(p_expenses, false)
          or coalesce(p_payments, false) or coalesce(p_bills, false)) then
    perform public.raise_app_error('NO_PERMISSION_CHOSEN');
  end if;
  if p_ends_on is not null and p_ends_on < public.today_ist() then
    perform public.raise_app_error('INVALID_END_DATE');
  end if;
end;
$$;
revoke execute on function public.secretary_check_choices(boolean, boolean, boolean, boolean, boolean, date)
  from public, anon, authenticated;

create or replace function public.appoint_secretary(
  p_block_id uuid, p_user_id uuid,
  p_readings boolean, p_tankers boolean, p_expenses boolean, p_payments boolean, p_bills boolean,
  p_ends_on date default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_apartment uuid;
  v_block_name text;
  v_current public.memberships;
  v_id uuid;
begin
  if p_block_id is null or not public.is_own_block_admin(p_block_id) then
    perform public.raise_not_allowed();
  end if;
  perform public.secretary_check_choices(p_readings, p_tankers, p_expenses, p_payments, p_bills, p_ends_on);

  select b.apartment_id, b.name into v_apartment, v_block_name
    from public.blocks b where b.id = p_block_id for update;
  if not public.is_transfer_eligible('block', v_apartment, p_block_id, p_user_id, auth.uid()) then
    perform public.raise_app_error('NOT_ELIGIBLE');
  end if;

  perform public.settle_secretaries();
  select * into v_current from public.memberships m
   where m.block_id = p_block_id and m.role = 'secretary' and m.ended_at is null;
  if v_current.id is not null then
    if v_current.user_id = p_user_id then
      perform public.raise_app_error('ALREADY_MEMBER');
    end if;
    perform public.end_secretary(v_current.id, 'replaced');
  end if;

  insert into public.memberships (user_id, apartment_id, block_id, flat_id, role)
  values (p_user_id, v_apartment, p_block_id, null, 'secretary')
  returning id into v_id;

  insert into public.secretary_permissions
    (membership_id, block_id, apartment_id, appointed_by,
     can_readings, can_tankers, can_expenses, can_payments, can_bills, ends_on)
  values (v_id, p_block_id, v_apartment, auth.uid(),
          coalesce(p_readings, false), coalesce(p_tankers, false), coalesce(p_expenses, false),
          coalesce(p_payments, false), coalesce(p_bills, false), p_ends_on);

  perform public.add_notice(p_user_id, v_apartment, p_block_id, 'secretary_appointed',
    'You are now the block secretary',
    format('You are the secretary of %s. You can: %s.%s', v_block_name,
      public.secretary_permission_text(coalesce(p_readings, false), coalesce(p_tankers, false),
        coalesce(p_expenses, false), coalesce(p_payments, false), coalesce(p_bills, false)),
      case when p_ends_on is not null
           then ' Access until ' || public.ist_date_text(p_ends_on) || '.' else '' end));
  return v_id;
end;
$$;
revoke execute on function public.appoint_secretary(uuid, uuid, boolean, boolean, boolean, boolean, boolean, date)
  from public, anon;
grant execute on function public.appoint_secretary(uuid, uuid, boolean, boolean, boolean, boolean, boolean, date)
  to authenticated;

create or replace function public.update_secretary(
  p_block_id uuid,
  p_readings boolean, p_tankers boolean, p_expenses boolean, p_payments boolean, p_bills boolean,
  p_ends_on date default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_m public.memberships;
  v_s public.secretary_permissions;
  v_block_name text;
  v_changes text[] := '{}';
begin
  if p_block_id is null or not public.is_own_block_admin(p_block_id) then
    perform public.raise_not_allowed();
  end if;
  perform public.settle_secretaries();
  select * into v_m from public.memberships m
   where m.block_id = p_block_id and m.role = 'secretary' and m.ended_at is null for update;
  if v_m.id is null then
    perform public.raise_app_error('NOT_FOUND');
  end if;
  select * into v_s from public.secretary_permissions s where s.membership_id = v_m.id;
  -- An unchanged end date that is already today stays valid; only a new past date is refused.
  perform public.secretary_check_choices(p_readings, p_tankers, p_expenses, p_payments, p_bills,
    case when p_ends_on is distinct from v_s.ends_on then p_ends_on end);

  if (v_s.can_readings, v_s.can_tankers, v_s.can_expenses, v_s.can_payments, v_s.can_bills)
     is distinct from (coalesce(p_readings, false), coalesce(p_tankers, false), coalesce(p_expenses, false),
                       coalesce(p_payments, false), coalesce(p_bills, false)) then
    v_changes := v_changes || ('You can now: ' || public.secretary_permission_text(
      coalesce(p_readings, false), coalesce(p_tankers, false), coalesce(p_expenses, false),
      coalesce(p_payments, false), coalesce(p_bills, false)) || '.');
  end if;
  if v_s.ends_on is distinct from p_ends_on then
    v_changes := v_changes || (case when p_ends_on is null then 'Your access no longer has an end date.'
                                    else 'Access until ' || public.ist_date_text(p_ends_on) || '.' end);
  end if;
  if cardinality(v_changes) = 0 then
    return;
  end if;

  update public.secretary_permissions
     set can_readings = coalesce(p_readings, false), can_tankers = coalesce(p_tankers, false),
         can_expenses = coalesce(p_expenses, false), can_payments = coalesce(p_payments, false),
         can_bills = coalesce(p_bills, false), ends_on = p_ends_on
   where membership_id = v_m.id;

  select b.name into v_block_name from public.blocks b where b.id = p_block_id;
  perform public.add_notice(v_m.user_id, v_m.apartment_id, p_block_id, 'secretary_changed',
    'Your secretary access changed',
    format('%s: %s', v_block_name, array_to_string(v_changes, ' ')));
end;
$$;
revoke execute on function public.update_secretary(uuid, boolean, boolean, boolean, boolean, boolean, date)
  from public, anon;
grant execute on function public.update_secretary(uuid, boolean, boolean, boolean, boolean, boolean, date)
  to authenticated;

create or replace function public.remove_secretary(p_block_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_block_id is null or not public.is_own_block_admin(p_block_id) then
    perform public.raise_not_allowed();
  end if;
  select m.id into v_id from public.memberships m
   where m.block_id = p_block_id and m.role = 'secretary' and m.ended_at is null;
  if v_id is null then
    perform public.raise_app_error('NOT_FOUND');
  end if;
  perform public.end_secretary(v_id, 'removed');
end;
$$;
revoke execute on function public.remove_secretary(uuid) from public, anon;
grant execute on function public.remove_secretary(uuid) to authenticated;
