-- 0053_admin_transfer_requests (feature 013): the admin of a block or apartment asks an active
-- member to take over; the member accepts or declines within 7 days. One pending request per
-- scope. No scheduler on the free plan: expiry is exact (a request past expires_at is never
-- pending), and settle_admin_transfers() records expiry and creates reminder/outcome notices the
-- next time anyone uses these functions. data-model.md § admin_transfer_requests; research R1-R4.

create table public.admin_transfer_requests (
  id            uuid primary key default gen_random_uuid(),
  scope         text not null,
  apartment_id  uuid not null references public.apartments (id) on delete cascade,
  block_id      uuid,
  from_user     uuid not null references auth.users (id) on delete cascade,
  to_user       uuid not null references auth.users (id) on delete cascade,
  created_at    timestamptz not null default now(),
  expires_at    timestamptz not null,
  status        text not null default 'pending',
  ended_at      timestamptz,
  ended_by      uuid references auth.users (id) on delete set null,
  reminded_from boolean not null default false,
  reminded_to   boolean not null default false,
  outcome_noticed boolean not null default false,
  resent_from   uuid references public.admin_transfer_requests (id) on delete set null,
  constraint admin_transfer_requests_block_fk
    foreign key (apartment_id, block_id) references public.blocks (apartment_id, id) on delete cascade,
  constraint admin_transfer_requests_scope check (scope in ('block', 'apartment')),
  constraint admin_transfer_requests_scope_block check ((scope = 'block') = (block_id is not null)),
  constraint admin_transfer_requests_people check (to_user <> from_user),
  constraint admin_transfer_requests_expiry check (expires_at = created_at + interval '7 days'),
  constraint admin_transfer_requests_status check (
    status in ('pending', 'accepted', 'declined', 'cancelled', 'expired', 'superseded')),
  constraint admin_transfer_requests_ended check ((status = 'pending') = (ended_at is null)),
  constraint admin_transfer_requests_expired_at check (status <> 'expired' or ended_at = expires_at),
  constraint admin_transfer_requests_resent check (resent_from is null or resent_from <> id)
);

create unique index admin_transfer_requests_one_pending_block
  on public.admin_transfer_requests (block_id) where status = 'pending' and scope = 'block';
create unique index admin_transfer_requests_one_pending_apartment
  on public.admin_transfer_requests (apartment_id) where status = 'pending' and scope = 'apartment';
create index admin_transfer_requests_to_idx on public.admin_transfer_requests (to_user)
  where status = 'pending';
create index admin_transfer_requests_from_idx on public.admin_transfer_requests (from_user)
  where status = 'pending';
create index admin_transfer_requests_scope_idx
  on public.admin_transfer_requests (apartment_id, block_id, created_at desc);

-- An ended request never changes again (only the outcome_noticed bookkeeping flag may be set).
create or replace function public.admin_transfer_requests_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status <> 'pending'
     and (to_jsonb(new) - 'outcome_noticed') is distinct from (to_jsonb(old) - 'outcome_noticed') then
    perform public.raise_app_error('TRANSFER_NOT_PENDING');
  end if;
  return new;
end;
$$;

create trigger admin_transfer_requests_guard
  before update on public.admin_transfer_requests
  for each row execute function public.admin_transfer_requests_guard();
create trigger admin_transfer_requests_audit
  after insert or update or delete on public.admin_transfer_requests
  for each row execute function public.audit_row_change();

alter table public.admin_transfer_requests enable row level security;
revoke all on table public.admin_transfer_requests from anon;
revoke insert, update, delete, truncate on table public.admin_transfer_requests from authenticated;
create policy admin_transfer_requests_select on public.admin_transfer_requests
  for select to authenticated using (
    from_user = (select auth.uid())
    or to_user = (select auth.uid())
    or (scope = 'block' and (select public.is_block_admin(block_id)))
    or (select public.is_apartment_admin(apartment_id))
    or (select public.is_platform_admin()));

-- ---------------------------------------------------------------------------
-- Helpers (internal)
-- ---------------------------------------------------------------------------
-- The scope's apartment and block; raises NOT_FOUND.
create or replace function public.transfer_scope(p_scope text, p_scope_id uuid,
  out apartment_id uuid, out block_id uuid)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_scope = 'block' then
    select b.apartment_id, b.id into apartment_id, block_id from public.blocks b where b.id = p_scope_id;
  elsif p_scope = 'apartment' then
    select a.id, null::uuid into apartment_id, block_id from public.apartments a where a.id = p_scope_id;
  end if;
  if apartment_id is null then
    perform public.raise_app_error('NOT_FOUND');
  end if;
end;
$$;

-- The current primary admin of the scope (null when vacant).
create or replace function public.transfer_scope_admin(p_scope text, p_apartment_id uuid, p_block_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id from public.memberships m
   where m.ended_at is null
     and ((p_scope = 'block' and m.role = 'block_admin' and m.block_id = p_block_id)
          or (p_scope = 'apartment' and m.role = 'apartment_admin' and m.apartment_id = p_apartment_id))
   order by m.created_at
   limit 1;
$$;

-- Eligible member (research R4): active owner in the scope, signed in, not deactivated,
-- not the requesting admin, not already the scope's admin.
create or replace function public.is_transfer_eligible(
  p_scope text, p_apartment_id uuid, p_block_id uuid, p_user_id uuid, p_from_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_user_id is not null
     and p_user_id is distinct from p_from_user
     and p_user_id is distinct from public.transfer_scope_admin(p_scope, p_apartment_id, p_block_id)
     and exists (select 1 from public.memberships m
                  where m.user_id = p_user_id and m.role = 'owner' and m.ended_at is null
                    and m.apartment_id = p_apartment_id
                    and (p_scope = 'apartment' or m.block_id = p_block_id))
     and exists (select 1 from auth.users u
                  where u.id = p_user_id and u.last_sign_in_at is not null
                    and (u.banned_until is null or u.banned_until <= now()));
$$;

-- "Asha Rao" (name on an owned flat in the apartment) or the email.
create or replace function public.transfer_person_name(p_user_id uuid, p_apartment_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select f.owner_name from public.memberships m join public.flats f on f.id = m.flat_id
      where m.user_id = p_user_id and m.apartment_id = p_apartment_id and m.role = 'owner'
      order by m.ended_at is null desc, m.created_at limit 1),
    (select u.email::text from auth.users u where u.id = p_user_id),
    'Someone');
$$;

-- "block A" / "Green Park"
create or replace function public.transfer_scope_name(p_scope text, p_apartment_id uuid, p_block_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case when p_scope = 'block'
              then 'block ' || (select b.name from public.blocks b where b.id = p_block_id)
              else (select a.name from public.apartments a where a.id = p_apartment_id) end;
$$;

-- Notices to both people about how a request ended.
create or replace function public.notify_transfer_outcome(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.admin_transfer_requests;
  v_where text;
  v_from text;
  v_to text;
begin
  select * into r from public.admin_transfer_requests where id = p_id;
  if r.id is null or r.status = 'pending' or r.outcome_noticed then
    return;
  end if;
  v_where := public.transfer_scope_name(r.scope, r.apartment_id, r.block_id);
  v_from := public.transfer_person_name(r.from_user, r.apartment_id);
  v_to := public.transfer_person_name(r.to_user, r.apartment_id);

  if r.status = 'declined' then
    perform public.add_notice(r.from_user, r.apartment_id, r.block_id, 'transfer_declined',
      'Admin transfer declined', v_to || ' declined to become admin of ' || v_where
        || '. You are still the admin and can send a new request.');
    perform public.add_notice(r.to_user, r.apartment_id, r.block_id, 'transfer_declined',
      'Admin transfer declined', 'You declined to become admin of ' || v_where || '.');
  elsif r.status = 'expired' then
    perform public.add_notice(r.from_user, r.apartment_id, r.block_id, 'transfer_expired',
      'Admin transfer expired', 'Your request to ' || v_to || ' for ' || v_where
        || ' expired. You are still the admin and can resend it.');
    perform public.add_notice(r.to_user, r.apartment_id, r.block_id, 'transfer_expired',
      'Admin transfer expired', 'The request from ' || v_from || ' to make you admin of '
        || v_where || ' expired.');
  elsif r.status = 'cancelled' then
    perform public.add_notice(r.from_user, r.apartment_id, r.block_id, 'transfer_cancelled',
      'Admin transfer cancelled', 'You cancelled the request to ' || v_to || ' for ' || v_where || '.');
    perform public.add_notice(r.to_user, r.apartment_id, r.block_id, 'transfer_cancelled',
      'Admin transfer cancelled', v_from || ' cancelled the request to make you admin of ' || v_where || '.');
  elsif r.status = 'superseded' then
    perform public.add_notice(r.from_user, r.apartment_id, r.block_id, 'transfer_superseded',
      'Admin transfer ended', 'The request to ' || v_to || ' for ' || v_where
        || ' ended because the admin or the member changed.');
    perform public.add_notice(r.to_user, r.apartment_id, r.block_id, 'transfer_superseded',
      'Admin transfer ended', 'The request from ' || v_from || ' for ' || v_where
        || ' ended because the admin or the member changed.');
  elsif r.status = 'accepted' then
    perform public.add_notice(r.from_user, r.apartment_id, r.block_id, 'transfer_accepted',
      'Admin transfer accepted', v_to || ' is now the admin of ' || v_where
        || '. You keep your owner role.');
  end if;
  update public.admin_transfer_requests set outcome_noticed = true where id = p_id;
end;
$$;

-- "<name> is now the admin of <scope>" to every owner of the scope.
create or replace function public.notify_new_admin(
  p_scope text, p_apartment_id uuid, p_block_id uuid, p_new_admin uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_text text := public.transfer_person_name(p_new_admin, p_apartment_id) || ' is now the admin of '
                 || public.transfer_scope_name(p_scope, p_apartment_id, p_block_id) || '.';
  v_user uuid;
begin
  for v_user in
    select distinct m.user_id from public.memberships m
     where m.role = 'owner' and m.ended_at is null and m.apartment_id = p_apartment_id
       and (p_scope = 'apartment' or m.block_id = p_block_id)
  loop
    perform public.add_notice(v_user, p_apartment_id, p_block_id, 'new_admin', 'New admin', v_text);
  end loop;
end;
$$;

-- Records expiry (at the real expiry time) and sends due reminders and outcome notices.
create or replace function public.settle_admin_transfers()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.admin_transfer_requests;
  v_where text;
begin
  for r in
    update public.admin_transfer_requests
       set status = 'expired', ended_at = expires_at
     where status = 'pending' and expires_at <= now()
    returning *
  loop
    perform public.notify_transfer_outcome(r.id);
  end loop;

  for r in
    update public.admin_transfer_requests
       set reminded_from = true, reminded_to = true
     where status = 'pending' and expires_at > now() and expires_at - now() < interval '24 hours'
       and not (reminded_from and reminded_to)
    returning *
  loop
    v_where := public.transfer_scope_name(r.scope, r.apartment_id, r.block_id);
    perform public.add_notice(r.from_user, r.apartment_id, r.block_id, 'transfer_reminder',
      'Admin transfer ends tomorrow', 'Your request to '
        || public.transfer_person_name(r.to_user, r.apartment_id) || ' for ' || v_where
        || ' expires in less than a day.');
    perform public.add_notice(r.to_user, r.apartment_id, r.block_id, 'transfer_reminder',
      'Admin transfer ends tomorrow', public.transfer_person_name(r.from_user, r.apartment_id)
        || ' asked you to become admin of ' || v_where || '. Accept or decline within a day.');
  end loop;
end;
$$;

-- Ends a pending request because the admin or the member changed (also used by 0054).
create or replace function public.supersede_admin_transfers(
  p_scope text, p_apartment_id uuid, p_block_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  for v_id in
    update public.admin_transfer_requests
       set status = 'superseded', ended_at = now(), ended_by = auth.uid()
     where status = 'pending'
       and ((p_user_id is not null and (from_user = p_user_id or to_user = p_user_id))
            or (p_scope = 'block' and scope = 'block' and block_id = p_block_id)
            or (p_scope = 'apartment' and scope = 'apartment' and apartment_id = p_apartment_id))
    returning id
  loop
    perform public.notify_transfer_outcome(v_id);
  end loop;
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'transfer_scope(text, uuid)', 'transfer_scope_admin(text, uuid, uuid)',
    'is_transfer_eligible(text, uuid, uuid, uuid, uuid)', 'transfer_person_name(uuid, uuid)',
    'transfer_scope_name(text, uuid, uuid)', 'notify_transfer_outcome(uuid)',
    'notify_new_admin(text, uuid, uuid, uuid)', 'settle_admin_transfers()',
    'supersede_admin_transfers(text, uuid, uuid, uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Public functions (contracts/rpc.md)
-- ---------------------------------------------------------------------------
create or replace function public.transfer_candidates(p_scope text, p_scope_id uuid)
returns table (user_id uuid, name text, email text, flats text)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  s record;
begin
  select * into s from public.transfer_scope(p_scope, p_scope_id);
  if public.transfer_scope_admin(p_scope, s.apartment_id, s.block_id) is distinct from auth.uid() then
    perform public.raise_not_allowed();
  end if;
  return query
    select u.id, public.transfer_person_name(u.id, s.apartment_id), u.email::text,
           (select string_agg(f.flat_number, ', ' order by f.flat_number)
              from public.memberships m join public.flats f on f.id = m.flat_id
             where m.user_id = u.id and m.role = 'owner' and m.ended_at is null
               and m.apartment_id = s.apartment_id
               and (p_scope = 'apartment' or m.block_id = s.block_id))
      from auth.users u
     where public.is_transfer_eligible(p_scope, s.apartment_id, s.block_id, u.id, auth.uid())
       and exists (select 1 from public.memberships m where m.user_id = u.id
                      and m.apartment_id = s.apartment_id and m.ended_at is null)
     order by 2;
end;
$$;

create or replace function public.request_admin_transfer(
  p_scope text, p_scope_id uuid, p_to_user uuid, p_resent_from uuid default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  s record;
  v_id uuid;
begin
  select * into s from public.transfer_scope(p_scope, p_scope_id);
  if public.transfer_scope_admin(p_scope, s.apartment_id, s.block_id) is distinct from auth.uid()
     or not exists (select 1 from public.apartments a where a.id = s.apartment_id and a.status = 'active') then
    perform public.raise_not_allowed();
  end if;

  perform public.settle_admin_transfers();
  if exists (select 1 from public.admin_transfer_requests r
              where r.status = 'pending' and r.scope = p_scope
                and r.apartment_id = s.apartment_id and r.block_id is not distinct from s.block_id) then
    perform public.raise_app_error('TRANSFER_PENDING');
  end if;
  if not public.is_transfer_eligible(p_scope, s.apartment_id, s.block_id, p_to_user, auth.uid()) then
    perform public.raise_app_error('NOT_ELIGIBLE');
  end if;
  if p_resent_from is not null and not exists (
       select 1 from public.admin_transfer_requests r
        where r.id = p_resent_from and r.scope = p_scope and r.apartment_id = s.apartment_id
          and r.block_id is not distinct from s.block_id and r.status in ('expired', 'declined')) then
    perform public.raise_app_error('NOT_FOUND');
  end if;

  insert into public.admin_transfer_requests
    (scope, apartment_id, block_id, from_user, to_user, created_at, expires_at, resent_from)
  values (p_scope, s.apartment_id, s.block_id, auth.uid(), p_to_user, now(), now() + interval '7 days',
          p_resent_from)
  returning id into v_id;

  perform public.add_notice(p_to_user, s.apartment_id, s.block_id, 'transfer_request',
    'Admin role offered', public.transfer_person_name(auth.uid(), s.apartment_id)
      || ' asked you to become admin of ' || public.transfer_scope_name(p_scope, s.apartment_id, s.block_id)
      || '. Accept or decline within 7 days.');
  return v_id;
end;
$$;

-- Locks the request and checks it is still pending; returns the row.
create or replace function public.lock_pending_transfer(p_id uuid)
returns public.admin_transfer_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.admin_transfer_requests;
begin
  select * into r from public.admin_transfer_requests where id = p_id for update;
  if r.id is null then
    perform public.raise_app_error('NOT_FOUND');
  end if;
  if auth.uid() is distinct from r.to_user and auth.uid() is distinct from r.from_user then
    perform public.raise_not_allowed();
  end if;
  if not exists (select 1 from public.apartments a where a.id = r.apartment_id and a.status = 'active') then
    perform public.raise_not_allowed();
  end if;
  if r.status <> 'pending' or r.expires_at <= now() then
    perform public.raise_app_error('TRANSFER_NOT_PENDING');
  end if;
  return r;
end;
$$;
revoke execute on function public.lock_pending_transfer(uuid) from public, anon, authenticated;

-- Returns 'accepted', or 'NOT_ELIGIBLE' / 'SUPERSEDED' when the request had to end instead
-- (that outcome is kept, so it is returned rather than raised).
create or replace function public.accept_admin_transfer(p_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.admin_transfer_requests;
begin
  r := public.lock_pending_transfer(p_id);
  if auth.uid() is distinct from r.to_user then
    perform public.raise_not_allowed();
  end if;

  if public.transfer_scope_admin(r.scope, r.apartment_id, r.block_id) is distinct from r.from_user then
    update public.admin_transfer_requests set status = 'superseded', ended_at = now(), ended_by = auth.uid()
     where id = r.id;
    perform public.notify_transfer_outcome(r.id);
    return 'SUPERSEDED';
  end if;
  if not public.is_transfer_eligible(r.scope, r.apartment_id, r.block_id, r.to_user, r.from_user) then
    update public.admin_transfer_requests set status = 'superseded', ended_at = now(), ended_by = auth.uid()
     where id = r.id;
    perform public.notify_transfer_outcome(r.id);
    return 'NOT_ELIGIBLE';
  end if;

  -- One step: end the old admin role, add the new one; owner roles are untouched.
  if r.scope = 'block' then
    update public.memberships set ended_at = now()
     where block_id = r.block_id and role = 'block_admin' and ended_at is null;
    insert into public.memberships (user_id, apartment_id, block_id, role)
    values (r.to_user, r.apartment_id, r.block_id, 'block_admin');
    update public.flats set admin_transfer_pending = false
     where block_id = r.block_id and admin_transfer_pending;
  else
    update public.memberships set ended_at = now()
     where apartment_id = r.apartment_id and role = 'apartment_admin' and ended_at is null;
    insert into public.memberships (user_id, apartment_id, role)
    values (r.to_user, r.apartment_id, 'apartment_admin');
  end if;

  update public.admin_transfer_requests set status = 'accepted', ended_at = now(), ended_by = auth.uid()
   where id = r.id;
  perform public.notify_transfer_outcome(r.id);
  perform public.notify_new_admin(r.scope, r.apartment_id, r.block_id, r.to_user);
  return 'accepted';
end;
$$;

create or replace function public.decline_admin_transfer(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.admin_transfer_requests;
begin
  r := public.lock_pending_transfer(p_id);
  if auth.uid() is distinct from r.to_user then
    perform public.raise_not_allowed();
  end if;
  update public.admin_transfer_requests set status = 'declined', ended_at = now(), ended_by = auth.uid()
   where id = r.id;
  perform public.notify_transfer_outcome(r.id);
end;
$$;

create or replace function public.cancel_admin_transfer(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.admin_transfer_requests;
begin
  r := public.lock_pending_transfer(p_id);
  if auth.uid() is distinct from r.from_user then
    perform public.raise_not_allowed();
  end if;
  update public.admin_transfer_requests set status = 'cancelled', ended_at = now(), ended_by = auth.uid()
   where id = r.id;
  perform public.notify_transfer_outcome(r.id);
end;
$$;

-- The caller's pending requests (as sender or member), plus the latest expired/declined request
-- they can resend (still admin, nothing pending). Settles expiry and notices first.
create or replace function public.my_admin_transfers()
returns table (
  id uuid, scope text, apartment_id uuid, block_id uuid, scope_name text, direction text,
  other_user_id uuid, other_name text, status text, created_at timestamptz, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if auth.uid() is null then
    perform public.raise_not_allowed();
  end if;
  perform public.settle_admin_transfers();

  return query
    select r.id, r.scope, r.apartment_id, r.block_id,
           public.transfer_scope_name(r.scope, r.apartment_id, r.block_id),
           case when r.from_user = auth.uid() then 'from' else 'to' end,
           case when r.from_user = auth.uid() then r.to_user else r.from_user end,
           public.transfer_person_name(case when r.from_user = auth.uid() then r.to_user else r.from_user end,
                                       r.apartment_id),
           r.status, r.created_at, r.expires_at
      from public.admin_transfer_requests r
     where r.status = 'pending' and (r.from_user = auth.uid() or r.to_user = auth.uid())
    union all
    select x.id, x.scope, x.apartment_id, x.block_id,
           public.transfer_scope_name(x.scope, x.apartment_id, x.block_id), 'resend', x.to_user,
           public.transfer_person_name(x.to_user, x.apartment_id), x.status, x.created_at, x.expires_at
      from (
        select distinct on (r.scope, r.apartment_id, r.block_id) r.*
          from public.admin_transfer_requests r
         where r.from_user = auth.uid()
         order by r.scope, r.apartment_id, r.block_id, r.created_at desc
      ) x
     where x.status in ('expired', 'declined')
       and public.transfer_scope_admin(x.scope, x.apartment_id, x.block_id) = auth.uid()
       and not exists (select 1 from public.admin_transfer_requests p
                        where p.status = 'pending' and p.scope = x.scope
                          and p.apartment_id = x.apartment_id and p.block_id is not distinct from x.block_id);
end;
$$;

create or replace function public.admin_transfer_history(p_scope text, p_scope_id uuid)
returns table (
  id uuid, status text, from_name text, to_name text, created_at timestamptz,
  expires_at timestamptz, ended_at timestamptz, resent_from uuid)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  s record;
begin
  select * into s from public.transfer_scope(p_scope, p_scope_id);
  if not (public.is_platform_admin()
          or (p_scope = 'block' and public.is_block_admin(s.block_id))
          or public.is_apartment_admin(s.apartment_id)) then
    perform public.raise_not_allowed();
  end if;
  perform public.settle_admin_transfers();
  return query
    select r.id, r.status, public.transfer_person_name(r.from_user, r.apartment_id),
           public.transfer_person_name(r.to_user, r.apartment_id), r.created_at, r.expires_at,
           r.ended_at, r.resent_from
      from public.admin_transfer_requests r
     where r.scope = p_scope and r.apartment_id = s.apartment_id
       and r.block_id is not distinct from s.block_id
     order by r.created_at desc
     limit 50;
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'transfer_candidates(text, uuid)', 'request_admin_transfer(text, uuid, uuid, uuid)',
    'accept_admin_transfer(uuid)', 'decline_admin_transfer(uuid)', 'cancel_admin_transfer(uuid)',
    'my_admin_transfers()', 'admin_transfer_history(text, uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;
