-- 0050_platform_user_admin (feature 012, US3/US6): super admin user management and the audit
-- log query. Every function: platform admins only, logged with old and new values.
-- One primary admin per block and apartment (constitution III): an admin role is only replaced
-- through platform_reassign_admin, never removed on its own.

-- Raises CROSS_APARTMENT unless the block (and flat, when given) belong to the apartment.
create or replace function public.platform_check_scope(
  p_apartment_id uuid, p_block_id uuid, p_flat_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_block_id is not null and not exists (
       select 1 from public.blocks b where b.id = p_block_id and b.apartment_id = p_apartment_id) then
    perform public.raise_app_error('CROSS_APARTMENT');
  end if;
  if p_flat_id is not null and not exists (
       select 1 from public.flats f
        where f.id = p_flat_id and f.apartment_id = p_apartment_id
          and (p_block_id is null or f.block_id = p_block_id)) then
    perform public.raise_app_error('CROSS_APARTMENT');
  end if;
end;
$$;
revoke execute on function public.platform_check_scope(uuid, uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Add a user: creates the invitation; the app then asks platform-user-auth to email it.
-- Returns { kind: 'owner'|'staff', invitation_id }.
-- ---------------------------------------------------------------------------
create or replace function public.platform_add_user(
  p_apartment_id uuid, p_role text, p_block_id uuid, p_flat_id uuid, p_email text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := public.normalize_email(p_email);
  v_id uuid;
  v_kind text;
begin
  if not public.is_platform_admin() then
    perform public.raise_not_allowed();
  end if;
  if v_email is null then
    perform public.raise_app_error('INVALID_EMAIL');
  end if;
  if not exists (select 1 from public.apartments a where a.id = p_apartment_id) then
    perform public.raise_app_error('NOT_FOUND');
  end if;
  if p_role is null or p_role not in ('owner', 'block_admin', 'apartment_admin') then
    perform public.raise_app_error('INVALID_ROLE');
  end if;
  perform public.platform_check_scope(p_apartment_id, p_block_id, p_flat_id);

  if p_role = 'owner' then
    if p_flat_id is null then
      perform public.raise_app_error('INVALID_ROLE');
    end if;
    v_kind := 'owner';
    update public.owner_invitations set status = 'cancelled'
     where flat_id = p_flat_id and status = 'pending';
    insert into public.owner_invitations (flat_id, apartment_id, block_id, email, invited_by)
    select f.id, f.apartment_id, f.block_id, v_email, auth.uid()
      from public.flats f where f.id = p_flat_id
    returning id into v_id;
  else
    if (p_role = 'block_admin') <> (p_block_id is not null) or p_flat_id is not null then
      perform public.raise_app_error('INVALID_ROLE');
    end if;
    v_kind := 'staff';
    update public.staff_invitations set status = 'cancelled'
     where apartment_id = p_apartment_id and role = p_role and status = 'pending'
       and block_id is not distinct from p_block_id;
    insert into public.staff_invitations (apartment_id, block_id, role, email, invited_by)
    values (p_apartment_id, p_block_id, p_role, v_email, auth.uid())
    returning id into v_id;
  end if;

  perform public.write_platform_audit('user.invited', v_kind || '_invitations', v_id, p_apartment_id,
    p_block_id, null,
    jsonb_build_object('email', v_email, 'role', p_role, 'flat_id', p_flat_id));
  return jsonb_build_object('kind', v_kind, 'invitation_id', v_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Edit name and mobile (stored on the flats the user owns in the apartment).
-- p_mobile: 10 digits starting 6-9 (is_valid_mobile), or null/'' to clear.
-- ---------------------------------------------------------------------------
create or replace function public.platform_update_user(
  p_user_id uuid, p_apartment_id uuid, p_name text, p_mobile text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_mobile text := nullif(btrim(coalesce(p_mobile, '')), '');
  r record;
begin
  if not public.is_platform_admin() then
    perform public.raise_not_allowed();
  end if;
  if char_length(v_name) not between 1 and 100 then
    perform public.raise_app_error('INVALID_NAME');
  end if;
  if v_mobile is not null and not public.is_valid_mobile(v_mobile) then
    perform public.raise_app_error('INVALID_MOBILE');
  end if;
  if not exists (select 1 from public.memberships m
                  where m.user_id = p_user_id and m.apartment_id = p_apartment_id
                    and m.role = 'owner' and m.ended_at is null) then
    perform public.raise_app_error('NOT_FOUND');
  end if;

  for r in
    select f.id, f.block_id, f.owner_name, c.mobile
      from public.memberships m
      join public.flats f on f.id = m.flat_id
      left join public.flat_owner_contacts c on c.flat_id = f.id
     where m.user_id = p_user_id and m.apartment_id = p_apartment_id
       and m.role = 'owner' and m.ended_at is null
  loop
    update public.flats set owner_name = v_name where id = r.id;
    insert into public.flat_owner_contacts (flat_id, apartment_id, block_id, mobile)
    values (r.id, p_apartment_id, r.block_id, case when v_mobile is null then null else '+91' || v_mobile end)
    on conflict (flat_id) do update set mobile = excluded.mobile;
    perform public.write_platform_audit('user.updated', 'flats', r.id, p_apartment_id, r.block_id,
      jsonb_build_object('name', r.owner_name, 'mobile', r.mobile),
      jsonb_build_object('name', v_name,
                         'mobile', case when v_mobile is null then null else '+91' || v_mobile end));
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Roles. Adding an admin role is refused when the scope already has one (use reassign).
-- ---------------------------------------------------------------------------
create or replace function public.platform_add_role(
  p_user_id uuid, p_apartment_id uuid, p_role text, p_block_id uuid, p_flat_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_block uuid := p_block_id;
begin
  if not public.is_platform_admin() then
    perform public.raise_not_allowed();
  end if;
  if not exists (select 1 from auth.users u where u.id = p_user_id) then
    perform public.raise_app_error('NOT_FOUND');
  end if;
  perform public.platform_check_scope(p_apartment_id, p_block_id, p_flat_id);

  if p_role = 'owner' then
    if p_flat_id is null then
      perform public.raise_app_error('INVALID_ROLE');
    end if;
    select f.block_id into v_block from public.flats f where f.id = p_flat_id;
    if exists (select 1 from public.memberships m where m.user_id = p_user_id and m.flat_id = p_flat_id
                  and m.role = 'owner' and m.ended_at is null) then
      perform public.raise_app_error('ALREADY_MEMBER');
    end if;
  elsif p_role = 'block_admin' then
    if p_block_id is null or p_flat_id is not null then
      perform public.raise_app_error('INVALID_ROLE');
    end if;
    if exists (select 1 from public.memberships m where m.block_id = p_block_id
                  and m.role = 'block_admin' and m.ended_at is null) then
      perform public.raise_app_error('ADMIN_EXISTS');
    end if;
  elsif p_role = 'apartment_admin' then
    if p_block_id is not null or p_flat_id is not null then
      perform public.raise_app_error('INVALID_ROLE');
    end if;
    if exists (select 1 from public.memberships m where m.apartment_id = p_apartment_id
                  and m.role = 'apartment_admin' and m.ended_at is null) then
      perform public.raise_app_error('ADMIN_EXISTS');
    end if;
  else
    perform public.raise_app_error('INVALID_ROLE');
  end if;

  insert into public.memberships (user_id, apartment_id, block_id, flat_id, role)
  values (p_user_id, p_apartment_id, v_block, p_flat_id, p_role)
  returning id into v_id;
  perform public.write_platform_audit('user.role_added', 'memberships', v_id, p_apartment_id, v_block,
    null, jsonb_build_object('user_id', p_user_id, 'role', p_role, 'flat_id', p_flat_id));
  return v_id;
end;
$$;

create or replace function public.platform_end_role(p_membership_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.memberships;
begin
  if not public.is_platform_admin() then
    perform public.raise_not_allowed();
  end if;
  select * into v_row from public.memberships m where m.id = p_membership_id and m.ended_at is null;
  if v_row.id is null then
    perform public.raise_app_error('NOT_FOUND');
  end if;
  if v_row.role in ('block_admin', 'apartment_admin') then
    perform public.raise_app_error('LAST_ADMIN');
  end if;

  update public.memberships set ended_at = now() where id = p_membership_id;
  perform public.write_platform_audit('user.role_ended', 'memberships', v_row.id, v_row.apartment_id,
    v_row.block_id, jsonb_build_object('user_id', v_row.user_id, 'role', v_row.role,
                                       'flat_id', v_row.flat_id), null);
end;
$$;

-- ---------------------------------------------------------------------------
-- Move an owner to another flat in the same apartment. A block admin cannot leave their block
-- this way (the block would have no admin); reassign the admin first.
-- ---------------------------------------------------------------------------
create or replace function public.platform_move_user(
  p_user_id uuid, p_from_flat_id uuid, p_to_flat_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from public.flats;
  v_to public.flats;
  v_membership uuid;
begin
  if not public.is_platform_admin() then
    perform public.raise_not_allowed();
  end if;
  select * into v_from from public.flats f where f.id = p_from_flat_id;
  select * into v_to from public.flats f where f.id = p_to_flat_id;
  if v_from.id is null or v_to.id is null or v_from.id = v_to.id then
    perform public.raise_app_error('NOT_FOUND');
  end if;
  if v_from.apartment_id <> v_to.apartment_id then
    perform public.raise_app_error('CROSS_APARTMENT');
  end if;
  select m.id into v_membership from public.memberships m
   where m.user_id = p_user_id and m.flat_id = p_from_flat_id and m.role = 'owner' and m.ended_at is null;
  if v_membership is null then
    perform public.raise_app_error('NOT_FOUND');
  end if;
  if v_from.block_id <> v_to.block_id and exists (
       select 1 from public.memberships m where m.user_id = p_user_id and m.block_id = v_from.block_id
          and m.role = 'block_admin' and m.ended_at is null) then
    perform public.raise_app_error('LAST_ADMIN');
  end if;

  update public.memberships set ended_at = now() where id = v_membership;
  if not exists (select 1 from public.memberships m where m.user_id = p_user_id and m.flat_id = p_to_flat_id
                    and m.role = 'owner' and m.ended_at is null) then
    insert into public.memberships (user_id, apartment_id, block_id, flat_id, role)
    values (p_user_id, v_to.apartment_id, v_to.block_id, v_to.id, 'owner');
  end if;
  perform public.write_platform_audit('user.moved', 'memberships', v_membership, v_from.apartment_id,
    v_to.block_id,
    jsonb_build_object('user_id', p_user_id, 'flat_id', v_from.id, 'flat_number', v_from.flat_number),
    jsonb_build_object('user_id', p_user_id, 'flat_id', v_to.id, 'flat_number', v_to.flat_number));
end;
$$;

-- ---------------------------------------------------------------------------
-- Reassign the primary admin directly. The new admin must own a flat in the scope; the old
-- admin's admin role ends and their owner roles stay (constitution III).
-- p_scope: 'block' (p_scope_id = block id) or 'apartment' (p_scope_id = apartment id).
-- ---------------------------------------------------------------------------
create or replace function public.platform_reassign_admin(
  p_scope text, p_scope_id uuid, p_to_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_apartment uuid;
  v_old uuid;
  v_role text;
begin
  if not public.is_platform_admin() then
    perform public.raise_not_allowed();
  end if;

  if p_scope = 'block' then
    select b.apartment_id into v_apartment from public.blocks b where b.id = p_scope_id;
    v_role := 'block_admin';
    if v_apartment is null then
      perform public.raise_app_error('NOT_FOUND');
    end if;
    if not exists (select 1 from public.memberships m where m.user_id = p_to_user_id
                      and m.block_id = p_scope_id and m.role = 'owner' and m.ended_at is null) then
      perform public.raise_app_error('NOT_OWNER_IN_SCOPE');
    end if;
    select m.user_id into v_old from public.memberships m
     where m.block_id = p_scope_id and m.role = 'block_admin' and m.ended_at is null;
    if v_old = p_to_user_id then
      return;
    end if;
    update public.memberships set ended_at = now()
     where block_id = p_scope_id and role = 'block_admin' and ended_at is null;
    insert into public.memberships (user_id, apartment_id, block_id, role)
    values (p_to_user_id, v_apartment, p_scope_id, 'block_admin');
    update public.flats set admin_transfer_pending = false
     where block_id = p_scope_id and admin_transfer_pending;
  elsif p_scope = 'apartment' then
    v_apartment := p_scope_id;
    v_role := 'apartment_admin';
    if not exists (select 1 from public.apartments a where a.id = p_scope_id) then
      perform public.raise_app_error('NOT_FOUND');
    end if;
    if not exists (select 1 from public.memberships m where m.user_id = p_to_user_id
                      and m.apartment_id = p_scope_id and m.role = 'owner' and m.ended_at is null) then
      perform public.raise_app_error('NOT_OWNER_IN_SCOPE');
    end if;
    select m.user_id into v_old from public.memberships m
     where m.apartment_id = p_scope_id and m.role = 'apartment_admin' and m.ended_at is null
     limit 1;
    if v_old = p_to_user_id then
      return;
    end if;
    update public.memberships set ended_at = now()
     where apartment_id = p_scope_id and role = 'apartment_admin' and ended_at is null;
    insert into public.memberships (user_id, apartment_id, role)
    values (p_to_user_id, p_scope_id, 'apartment_admin');
  else
    perform public.raise_app_error('INVALID_ROLE');
  end if;

  perform public.write_platform_audit('admin.reassigned', 'memberships', null, v_apartment,
    case when p_scope = 'block' then p_scope_id end,
    jsonb_build_object('role', v_role, 'user_id', v_old),
    jsonb_build_object('role', v_role, 'user_id', p_to_user_id));
end;
$$;

-- ---------------------------------------------------------------------------
-- Deactivation (database part): ends every membership. The sign-in ban is applied by the
-- platform-user-auth Edge Function. An active admin must be reassigned first.
-- ---------------------------------------------------------------------------
create or replace function public.platform_end_memberships(p_user_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
  r record;
begin
  if not public.is_platform_admin() then
    perform public.raise_not_allowed();
  end if;
  if exists (select 1 from public.memberships m where m.user_id = p_user_id and m.ended_at is null
                and m.role in ('block_admin', 'apartment_admin')) then
    perform public.raise_app_error('LAST_ADMIN');
  end if;
  for r in select m.id, m.apartment_id, m.block_id, m.role, m.flat_id from public.memberships m
            where m.user_id = p_user_id and m.ended_at is null loop
    perform public.write_platform_audit('user.deactivated', 'memberships', r.id, r.apartment_id,
      r.block_id, jsonb_build_object('user_id', p_user_id, 'role', r.role, 'flat_id', r.flat_id), null);
  end loop;
  update public.memberships set ended_at = now() where user_id = p_user_id and ended_at is null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- For the Edge Function: who the user is, and the email of an invitation to send.
create or replace function public.platform_user_auth_info(p_user_id uuid)
returns table (email text, last_sign_in_at timestamptz, apartment_id uuid)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if not public.is_platform_admin() then
    perform public.raise_not_allowed();
  end if;
  return query
    select u.email::text, u.last_sign_in_at,
           (select m.apartment_id from public.memberships m where m.user_id = u.id
             order by m.ended_at is null desc, m.created_at desc limit 1)
      from auth.users u where u.id = p_user_id;
end;
$$;

create or replace function public.platform_invitation_email(p_kind text, p_invitation_id uuid)
returns table (email text, apartment_id uuid)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if not public.is_platform_admin() then
    perform public.raise_not_allowed();
  end if;
  if p_kind = 'owner' then
    return query select o.email::text, o.apartment_id from public.owner_invitations o
                  where o.id = p_invitation_id and o.status = 'pending';
  elsif p_kind = 'staff' then
    return query select s.email::text, s.apartment_id from public.staff_invitations s
                  where s.id = p_invitation_id and s.status = 'pending';
  else
    perform public.raise_app_error('INVALID_ROLE');
  end if;
end;
$$;

-- Logged event from the Edge Function (deactivate, reactivate, email change, invite sent).
create or replace function public.platform_log_event(
  p_action text, p_entity text, p_entity_id uuid, p_apartment_id uuid, p_old jsonb, p_new jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    perform public.raise_not_allowed();
  end if;
  if p_action is null or char_length(p_action) not between 1 and 64
     or p_action !~ '^user\.[a-z][a-z_]*$' then
    perform public.raise_app_error('INVALID_ACTION');
  end if;
  perform public.write_platform_audit(p_action, p_entity, p_entity_id, p_apartment_id, null,
                                      p_old, p_new);
end;
$$;

-- ---------------------------------------------------------------------------
-- Audit log page: newest first, filtered by apartment and IST date range, keyset on id.
-- ---------------------------------------------------------------------------
create or replace function public.platform_audit(
  p_apartment_id uuid default null, p_from date default null, p_to date default null,
  p_before_id bigint default null, p_limit integer default 50)
returns table (
  id bigint,
  created_at timestamptz,
  actor_email text,
  acting boolean,
  apartment_id uuid,
  apartment_name text,
  action text,
  entity text,
  old_values jsonb,
  new_values jsonb)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if not public.is_platform_admin() then
    perform public.raise_not_allowed();
  end if;
  if p_from is not null and p_to is not null and p_to < p_from then
    perform public.raise_app_error('INVALID_DATES');
  end if;

  return query
    select l.id, l.created_at, u.email::text, l.acting, l.apartment_id, a.name::text,
           l.action, l.entity, l.old_values, l.new_values
      from public.platform_audit_log l
      left join auth.users u on u.id = l.actor_id
      left join public.apartments a on a.id = l.apartment_id
     where (p_apartment_id is null or l.apartment_id = p_apartment_id)
       and (p_from is null or l.created_at >= (p_from::timestamp at time zone 'Asia/Kolkata'))
       and (p_to is null or l.created_at < ((p_to + 1)::timestamp at time zone 'Asia/Kolkata'))
       and (p_before_id is null or l.id < p_before_id)
     order by l.id desc
     limit least(greatest(coalesce(p_limit, 50), 1), 200);
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'platform_add_user(uuid, text, uuid, uuid, text)',
    'platform_update_user(uuid, uuid, text, text)',
    'platform_add_role(uuid, uuid, text, uuid, uuid)',
    'platform_end_role(uuid)',
    'platform_move_user(uuid, uuid, uuid)',
    'platform_reassign_admin(text, uuid, uuid)',
    'platform_end_memberships(uuid)',
    'platform_user_auth_info(uuid)',
    'platform_invitation_email(text, uuid)',
    'platform_log_event(text, text, uuid, uuid, jsonb, jsonb)',
    'platform_audit(uuid, date, date, bigint, integer)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;
