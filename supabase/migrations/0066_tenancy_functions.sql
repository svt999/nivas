-- 0066_tenancy_functions: record, change, invite, join and end a tenancy, and keep tenants out of the
-- admin and secretary routes. Feature 017 (contracts/rpc.md § Tenancy; research R2, R8).

-- Unpaid amount of a tenancy's own bills. Replaced in 0068, once bills have a payer.
create function public.tenancy_unpaid_paise(p_tenancy_id uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$ select 0::bigint $$;

-- Shared field checks. Returns the cleaned values.
create function public.check_tenancy_fields(
  p_flat_id uuid, p_name text, p_email text, p_mobile text, p_payer text,
  out tenant_name text, out email text, out mobile text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_flat public.flats;
begin
  tenant_name := btrim(coalesce(p_name, ''));
  if char_length(tenant_name) not between 1 and 100 then
    perform public.raise_app_error('INVALID_NAME');
  end if;
  email := public.normalize_email(p_email);
  mobile := public.normalize_mobile(p_mobile);
  if p_payer is null or p_payer not in ('tenant', 'owner', 'split') then
    perform public.raise_app_error('INVALID_PAYER');
  end if;
  if email is null then
    return;
  end if;

  if exists (select 1 from public.flat_owner_contacts c
              where c.flat_id = p_flat_id and c.email = check_tenancy_fields.email)
     or exists (select 1 from public.memberships m join auth.users u on u.id = m.user_id
                 where m.flat_id = p_flat_id and m.role = 'owner' and m.ended_at is null
                   and lower(u.email) = check_tenancy_fields.email) then
    perform public.raise_app_error('TENANT_IS_OWNER');
  end if;
  select * into v_flat from public.flats f where f.id = p_flat_id;
  if exists (select 1 from auth.users u
              where lower(u.email) = check_tenancy_fields.email
                and public.has_role_banned_for_tenant(u.id, v_flat.apartment_id, v_flat.block_id)) then
    perform public.raise_app_error('TENANT_HAS_ROLE');
  end if;
end;
$$;

create function public.start_tenancy(
  p_flat_id uuid, p_name text, p_email text default null, p_mobile text default null,
  p_payer text default 'tenant')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_flat public.flats;
  v record;
  v_id uuid;
begin
  if p_flat_id is null or not public.can_manage_tenancy(p_flat_id) then
    perform public.raise_not_allowed();
  end if;
  perform public.settle_secretaries();
  select * into v_flat from public.flats f where f.id = p_flat_id for update;
  if exists (select 1 from public.tenancies t where t.flat_id = p_flat_id and t.ended_at is null) then
    perform public.raise_app_error('TENANT_EXISTS');
  end if;
  select * into v from public.check_tenancy_fields(p_flat_id, p_name, p_email, p_mobile, p_payer);

  insert into public.tenancies
    (apartment_id, block_id, flat_id, tenant_name, email, mobile, payer_setting, started_by)
  values (v_flat.apartment_id, v_flat.block_id, p_flat_id, v.tenant_name, v.email, v.mobile, p_payer,
          auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;

-- Loads and locks a tenancy the caller may manage. An unknown id gives the same answer as no access.
create function public.managed_tenancy(p_tenancy_id uuid)
returns public.tenancies
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.tenancies;
begin
  select * into v from public.tenancies t where t.id = p_tenancy_id for update;
  if v.id is null or not public.can_manage_tenancy(v.flat_id) then
    perform public.raise_not_allowed();
  end if;
  if v.ended_at is not null then
    perform public.raise_app_error('TENANCY_ENDED');
  end if;
  return v;
end;
$$;

-- Has the tenant joined, with access still in place?
create function public.tenancy_joined(p_tenancy_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.tenancies t
      join public.memberships m on m.flat_id = t.flat_id and m.user_id = t.user_id
                               and m.role = 'tenant' and m.ended_at is null
     where t.id = p_tenancy_id and t.ended_at is null);
$$;

create function public.update_tenancy(
  p_tenancy_id uuid, p_name text, p_email text, p_mobile text, p_payer text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tenancies;
  v record;
begin
  t := public.managed_tenancy(p_tenancy_id);
  perform public.settle_secretaries();
  if public.tenancy_joined(t.id) and public.normalize_email(p_email) is distinct from t.email then
    perform public.raise_app_error('TENANT_JOINED');
  end if;
  select * into v from public.check_tenancy_fields(t.flat_id, p_name, p_email, p_mobile, p_payer);

  update public.tenancies
     set tenant_name = v.tenant_name, email = v.email, mobile = v.mobile, payer_setting = p_payer
   where id = t.id;
  if v.email is distinct from t.email then
    update public.tenant_invitations set status = 'cancelled'
     where tenancy_id = t.id and status = 'pending';
  end if;
end;
$$;

create function public.end_tenancy(p_tenancy_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tenancies;
begin
  t := public.managed_tenancy(p_tenancy_id);
  update public.tenancies set ended_at = now(), ended_by = auth.uid() where id = t.id;
  update public.memberships set ended_at = now()
   where flat_id = t.flat_id and role = 'tenant' and ended_at is null;
  update public.tenant_invitations set status = 'cancelled'
   where tenancy_id = t.id and status = 'pending';
end;
$$;

create function public.flat_tenancy(p_flat_id uuid)
returns table (
  tenancy_id uuid, tenant_name text, email text, mobile text, payer_setting text,
  started_at timestamptz, invitation_status text, invitation_expires_at timestamptz,
  unpaid_paise bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_flat_id is null
     or not (public.can_manage_tenancy(p_flat_id) or public.is_flat_tenant(p_flat_id)) then
    perform public.raise_not_allowed();
  end if;
  return query
    select t.id, t.tenant_name, t.email, t.mobile, t.payer_setting, t.started_at,
           case
             when public.tenancy_joined(t.id) then 'joined'
             when i.status = 'pending' and i.expires_at > now() then 'invited'
             when i.status in ('pending', 'expired') then 'invite_expired'
             else 'not_invited'
           end,
           case when i.status = 'pending' then i.expires_at end,
           public.tenancy_unpaid_paise(t.id)
      from public.tenancies t
      left join lateral (
        select x.status, x.expires_at from public.tenant_invitations x
         where x.tenancy_id = t.id order by x.sent_at desc, x.created_at desc limit 1) i on true
     where t.flat_id = p_flat_id and t.ended_at is null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Invitations
-- ---------------------------------------------------------------------------
create function public.prepare_tenant_invitation(p_tenancy_id uuid)
returns table (
  invitation_id uuid, email text, expires_at timestamptz, flat_number text,
  apartment_name text, block_name text)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  t public.tenancies;
  v_id uuid;
  v_expires timestamptz := now() + interval '7 days';
begin
  t := public.managed_tenancy(p_tenancy_id);
  if t.email is null then
    perform public.raise_app_error('NO_EMAIL');
  end if;
  if public.tenancy_joined(t.id) then
    perform public.raise_app_error('INVALID_STATE');
  end if;
  perform public.settle_secretaries();
  if exists (select 1 from auth.users u
              where lower(u.email) = t.email
                and public.has_role_banned_for_tenant(u.id, t.apartment_id, t.block_id)) then
    perform public.raise_app_error('TENANT_HAS_ROLE');
  end if;
  if exists (select 1 from public.tenant_invitations i
              where i.tenancy_id = t.id and i.status = 'pending'
                and i.sent_at > now() - interval '60 seconds') then
    perform public.raise_app_error('TOO_SOON');
  end if;

  update public.tenant_invitations i
     set sent_at = now(), expires_at = v_expires, invited_by = auth.uid()
   where i.tenancy_id = t.id and i.status = 'pending'
  returning i.id into v_id;
  if v_id is null then
    insert into public.tenant_invitations
      (tenancy_id, flat_id, apartment_id, block_id, email, invited_by, sent_at, expires_at)
    values (t.id, t.flat_id, t.apartment_id, t.block_id, t.email, auth.uid(), now(), v_expires)
    returning id into v_id;
  end if;

  return query
    select v_id, t.email, v_expires, f.flat_number::text, a.name::text, b.name::text
      from public.flats f
      join public.blocks b on b.id = f.block_id
      join public.apartments a on a.id = f.apartment_id
     where f.id = t.flat_id;
end;
$$;

-- Joins every open tenant invitation for the caller's confirmed email. A flat where the caller is an
-- admin or secretary is left pending and reported, so the app can explain it (FR-019a).
create function public.claim_tenant_invitations()
returns table (joined integer, blocked jsonb)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  r record;
begin
  joined := 0;
  blocked := '[]'::jsonb;
  if v_uid is null then
    perform public.raise_not_allowed();
  end if;
  select lower(u.email) into v_email from auth.users u
   where u.id = v_uid and u.email_confirmed_at is not null;
  if v_email is null then
    return next;
    return;
  end if;

  update public.tenant_invitations i set status = 'expired'
   where i.email = v_email and i.status = 'pending' and i.expires_at <= now();
  if not exists (select 1 from public.tenant_invitations i
                  where i.email = v_email and i.status = 'pending') then
    return next;
    return;
  end if;

  perform public.settle_secretaries();
  perform public.lock_user_roles(v_uid);
  for r in
    select i.id, i.tenancy_id, t.apartment_id, t.block_id, t.flat_id, f.flat_number, b.name as block_name
      from public.tenant_invitations i
      join public.tenancies t on t.id = i.tenancy_id and t.ended_at is null
      join public.flats f on f.id = t.flat_id
      join public.blocks b on b.id = t.block_id
     where i.email = v_email and i.status = 'pending'
     order by i.sent_at
     for update of i, t
  loop
    if public.has_role_banned_for_tenant(v_uid, r.apartment_id, r.block_id) then
      blocked := blocked || jsonb_build_object('flat_number', r.flat_number, 'block_name', r.block_name);
      continue;
    end if;
    update public.tenancies set user_id = v_uid where id = r.tenancy_id;
    insert into public.memberships (user_id, apartment_id, block_id, flat_id, role)
    values (v_uid, r.apartment_id, r.block_id, r.flat_id, 'tenant');
    update public.tenant_invitations
       set status = 'accepted', accepted_by = v_uid, accepted_at = now()
     where id = r.id;
    joined := joined + 1;
  end loop;
  return next;
end;
$$;

revoke all on function public.tenancy_unpaid_paise(uuid),
  public.check_tenancy_fields(uuid, text, text, text, text), public.managed_tenancy(uuid),
  public.tenancy_joined(uuid) from public, anon, authenticated;
revoke all on function public.start_tenancy(uuid, text, text, text, text),
  public.update_tenancy(uuid, text, text, text, text), public.end_tenancy(uuid),
  public.flat_tenancy(uuid), public.prepare_tenant_invitation(uuid),
  public.claim_tenant_invitations() from public, anon;
grant execute on function public.start_tenancy(uuid, text, text, text, text),
  public.update_tenancy(uuid, text, text, text, text), public.end_tenancy(uuid),
  public.flat_tenancy(uuid), public.prepare_tenant_invitation(uuid),
  public.claim_tenant_invitations() to authenticated;

-- ---------------------------------------------------------------------------
-- Existing role routes (same signatures and permissions).
-- ---------------------------------------------------------------------------

-- A tenant of the block (or anywhere in the apartment, for the apartment admin role) is not eligible.
CREATE OR REPLACE FUNCTION public.is_transfer_eligible(p_scope text, p_apartment_id uuid, p_block_id uuid, p_user_id uuid, p_from_user uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p_user_id is not null
     and p_user_id is distinct from p_from_user
     and p_user_id is distinct from public.transfer_scope_admin(p_scope, p_apartment_id, p_block_id)
     and exists (select 1 from public.memberships m
                  where m.user_id = p_user_id and m.role = 'owner' and m.ended_at is null
                    and m.apartment_id = p_apartment_id
                    and (p_scope = 'apartment' or m.block_id = p_block_id))
     and not public.is_tenant_in_scope(p_user_id, p_apartment_id,
                                       case when p_scope = 'block' then p_block_id end)
     and exists (select 1 from auth.users u
                  where u.id = p_user_id and u.last_sign_in_at is not null
                    and (u.banned_until is null or u.banned_until <= now()));
$function$;

-- A tenant who buys the block admin's flat joins as an ordinary owner. The handover stays open.
CREATE OR REPLACE FUNCTION public.claim_owner_invitations()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_count integer := 0;
  r record;
begin
  if v_uid is null then
    perform public.raise_not_allowed();
  end if;

  select lower(u.email) into v_email
    from auth.users u
   where u.id = v_uid and u.email_confirmed_at is not null;
  if v_email is null then
    return 0;
  end if;

  update public.owner_invitations
     set status = 'expired'
   where email = v_email and status = 'pending' and expires_at <= now();

  for r in
    select i.id, i.apartment_id, i.block_id, i.flat_id
      from public.owner_invitations i
     where i.email = v_email and i.status = 'pending' and i.expires_at > now()
     for update
  loop
    insert into public.memberships (user_id, apartment_id, block_id, flat_id, role)
    select v_uid, r.apartment_id, r.block_id, r.flat_id, 'owner'
     where not exists (
       select 1 from public.memberships m
        where m.user_id = v_uid and m.flat_id = r.flat_id and m.role = 'owner' and m.ended_at is null);

    update public.owner_invitations
       set status = 'accepted', accepted_by = v_uid, accepted_at = now()
     where id = r.id;

    if exists (select 1 from public.flats f where f.id = r.flat_id and f.admin_transfer_pending)
       and not exists (select 1 from public.memberships m
                        where m.block_id = r.block_id and m.role = 'block_admin' and m.ended_at is null)
       and not public.is_tenant_in_scope(v_uid, r.apartment_id, r.block_id) then
      insert into public.memberships (user_id, apartment_id, block_id, role)
      values (v_uid, r.apartment_id, r.block_id, 'block_admin');
      update public.flats set admin_transfer_pending = false where id = r.flat_id;
    end if;

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$function$;

-- A blocked staff invitation stays pending, before the current admin's role is touched.
CREATE OR REPLACE FUNCTION public.claim_staff_invitations()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_count integer := 0;
  r record;
begin
  if v_uid is null then
    perform public.raise_not_allowed();
  end if;

  select lower(u.email) into v_email
    from auth.users u
   where u.id = v_uid and u.email_confirmed_at is not null;
  if v_email is null then
    return 0;
  end if;

  update public.staff_invitations
     set status = 'expired'
   where email = v_email and status = 'pending' and expires_at <= now();

  for r in
    select i.id, i.apartment_id, i.block_id, i.role
      from public.staff_invitations i
     where i.email = v_email and i.status = 'pending' and i.expires_at > now()
     for update
  loop
    if public.is_tenant_in_scope(v_uid, r.apartment_id, r.block_id) then
      continue;
    end if;
    if r.role = 'apartment_admin' then
      update public.memberships
         set ended_at = now()
       where apartment_id = r.apartment_id and role = 'apartment_admin'
         and ended_at is null and user_id <> v_uid;
      insert into public.memberships (user_id, apartment_id, role)
      select v_uid, r.apartment_id, 'apartment_admin'
       where not exists (
         select 1 from public.memberships m
          where m.user_id = v_uid and m.apartment_id = r.apartment_id
            and m.role = 'apartment_admin' and m.ended_at is null);
    else
      update public.memberships
         set ended_at = now()
       where block_id = r.block_id and role = 'block_admin'
         and ended_at is null and user_id <> v_uid;
      insert into public.memberships (user_id, apartment_id, block_id, role)
      select v_uid, r.apartment_id, r.block_id, 'block_admin'
       where not exists (
         select 1 from public.memberships m
          where m.user_id = v_uid and m.block_id = r.block_id
            and m.role = 'block_admin' and m.ended_at is null);
    end if;

    update public.staff_invitations
       set status = 'accepted', accepted_by = v_uid, accepted_at = now()
     where id = r.id;
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$function$;
