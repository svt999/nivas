-- 0065_tenancies: the tenant role, tenancies, tenant invitations and the rule that a tenant is never
-- an admin or secretary where they rent. Feature 017 (research R1, R2, R8; data-model.md).

-- ---------------------------------------------------------------------------
-- memberships: role 'tenant', scoped to a flat like 'owner'.
-- ---------------------------------------------------------------------------
alter table public.memberships drop constraint memberships_role_check;
alter table public.memberships add constraint memberships_role_check
  check (role in ('apartment_admin', 'block_admin', 'owner', 'secretary', 'tenant'));
alter table public.memberships drop constraint memberships_role_scope;
alter table public.memberships add constraint memberships_role_scope check (
  (role = 'apartment_admin' and block_id is null and flat_id is null)
  or (role = 'block_admin' and block_id is not null and flat_id is null)
  or (role in ('owner', 'tenant') and block_id is not null and flat_id is not null)
  or (role = 'secretary' and block_id is not null and flat_id is null));
create unique index memberships_one_tenant_per_flat on public.memberships (flat_id)
  where role = 'tenant' and ended_at is null;

-- ---------------------------------------------------------------------------
-- tenancies: one stay of one tenant in one flat.
-- ---------------------------------------------------------------------------
create table public.tenancies (
  id uuid primary key default gen_random_uuid(),
  apartment_id uuid not null,
  block_id uuid not null,
  flat_id uuid not null,
  tenant_name text not null,
  email text,
  mobile text,
  payer_setting text not null default 'tenant',
  user_id uuid references auth.users (id) on delete set null,
  started_at timestamptz not null default now(),
  started_by uuid default auth.uid() references auth.users (id) on delete set null,
  ended_at timestamptz,
  ended_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tenancies_block_fk foreign key (apartment_id, block_id)
    references public.blocks (apartment_id, id) on delete restrict,
  constraint tenancies_flat_fk foreign key (block_id, flat_id)
    references public.flats (block_id, id) on delete restrict,
  constraint tenancies_id_flat_key unique (id, flat_id),
  constraint tenancies_name_check
    check (tenant_name = btrim(tenant_name) and char_length(tenant_name) between 1 and 100),
  constraint tenancies_email_check check (email is null or (
    email = lower(btrim(email)) and char_length(email) <= 254
    and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')),
  constraint tenancies_mobile_check check (mobile is null or mobile ~ '^\+91[6-9][0-9]{9}$'),
  constraint tenancies_payer_check check (payer_setting in ('tenant', 'owner', 'split')),
  constraint tenancies_ended_check check (ended_at is null or ended_at >= started_at)
);
create unique index tenancies_one_active_per_flat on public.tenancies (flat_id) where ended_at is null;
create index tenancies_block_idx on public.tenancies (block_id);
create index tenancies_user_idx on public.tenancies (user_id) where user_id is not null;

-- An ended tenancy is history. Only a deleted account may still be cleared from it.
create function public.tenancies_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.id, new.apartment_id, new.block_id, new.flat_id, new.started_at)
     is distinct from (old.id, old.apartment_id, old.block_id, old.flat_id, old.started_at) then
    perform public.raise_app_error('INVALID_STATE');
  end if;
  if old.ended_at is not null and (
       to_jsonb(new) - array['user_id', 'started_by', 'ended_by', 'updated_at']
         is distinct from to_jsonb(old) - array['user_id', 'started_by', 'ended_by', 'updated_at']
       or (new.user_id is not null and new.user_id is distinct from old.user_id)
       or (new.started_by is not null and new.started_by is distinct from old.started_by)
       or (new.ended_by is not null and new.ended_by is distinct from old.ended_by)) then
    perform public.raise_app_error('TENANCY_ENDED');
  end if;
  return new;
end;
$$;

create trigger tenancies_guard before update on public.tenancies
  for each row execute function public.tenancies_guard();
create trigger tenancies_set_updated_at before update on public.tenancies
  for each row execute function public.set_updated_at();
create trigger tenancies_audit after insert or update or delete on public.tenancies
  for each row execute function public.audit_row_change();

-- ---------------------------------------------------------------------------
-- tenant_invitations: same rules as owner_invitations, one pending per tenancy.
-- ---------------------------------------------------------------------------
create table public.tenant_invitations (
  id uuid primary key default gen_random_uuid(),
  tenancy_id uuid not null,
  flat_id uuid not null,
  apartment_id uuid not null,
  block_id uuid not null,
  email text not null,
  status text not null default 'pending',
  invited_by uuid references auth.users (id) on delete set null,
  sent_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_by uuid references auth.users (id) on delete set null,
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tenant_invitations_tenancy_fk foreign key (tenancy_id, flat_id)
    references public.tenancies (id, flat_id) on delete cascade,
  constraint tenant_invitations_block_fk foreign key (apartment_id, block_id)
    references public.blocks (apartment_id, id) on delete restrict,
  constraint tenant_invitations_flat_fk foreign key (block_id, flat_id)
    references public.flats (block_id, id) on delete restrict,
  constraint tenant_invitations_email_check check (
    email = lower(btrim(email)) and char_length(email) <= 254
    and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  constraint tenant_invitations_status_check
    check (status in ('pending', 'accepted', 'cancelled', 'expired')),
  constraint tenant_invitations_accepted check ((status = 'accepted') = (accepted_at is not null))
);
create unique index tenant_invitations_pending_key on public.tenant_invitations (tenancy_id)
  where status = 'pending';
create index tenant_invitations_email_pending_idx on public.tenant_invitations (email)
  where status = 'pending';
create index tenant_invitations_tenancy_idx on public.tenant_invitations (tenancy_id, sent_at desc);
create index tenant_invitations_block_idx on public.tenant_invitations (block_id);
create index tenant_invitations_flat_idx on public.tenant_invitations (flat_id);

create trigger tenant_invitations_set_updated_at before update on public.tenant_invitations
  for each row execute function public.set_updated_at();
create trigger tenant_invitations_audit after insert or update or delete on public.tenant_invitations
  for each row execute function public.audit_row_change();

-- ---------------------------------------------------------------------------
-- Access: admins of the block read both tables. All writes go through functions.
-- ---------------------------------------------------------------------------
alter table public.tenancies enable row level security;
alter table public.tenant_invitations enable row level security;
revoke all on table public.tenancies, public.tenant_invitations from public, anon, authenticated;
grant select on table public.tenancies, public.tenant_invitations to authenticated;
grant all on table public.tenancies, public.tenant_invitations to service_role;

create policy tenancies_select_admins on public.tenancies
  for select to authenticated using ((select public.is_block_admin(block_id)));
create policy tenant_invitations_select_admins on public.tenant_invitations
  for select to authenticated using ((select public.is_block_admin(block_id)));

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create function public.is_flat_tenant(p_flat_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.memberships m
      join public.apartments a on a.id = m.apartment_id and a.status = 'active'
      join public.tenancies t on t.flat_id = m.flat_id and t.user_id = m.user_id and t.ended_at is null
     where m.user_id = (select auth.uid())
       and m.flat_id = p_flat_id and m.role = 'tenant' and m.ended_at is null);
$$;

-- True only while the caller's tenancy is active and their access has not been ended.
create function public.is_my_tenancy(p_tenancy_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.tenancies t
      join public.memberships m on m.flat_id = t.flat_id and m.user_id = t.user_id
                               and m.role = 'tenant' and m.ended_at is null
      join public.apartments a on a.id = t.apartment_id and a.status = 'active'
     where t.id = p_tenancy_id and t.ended_at is null
       and t.user_id = (select auth.uid()));
$$;

create function public.can_manage_tenancy(p_flat_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select public.is_block_admin(f.block_id) or public.is_flat_owner(f.id)
      from public.flats f where f.id = p_flat_id), false);
$$;

revoke all on function public.is_flat_tenant(uuid), public.is_my_tenancy(uuid),
  public.can_manage_tenancy(uuid) from public, anon;
grant execute on function public.is_flat_tenant(uuid), public.is_my_tenancy(uuid),
  public.can_manage_tenancy(uuid) to authenticated;

-- Does this person hold a role that a tenant of this block may not hold? (FR-019)
create function public.has_role_banned_for_tenant(p_user_id uuid, p_apartment_id uuid, p_block_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
     where m.user_id = p_user_id and m.ended_at is null
       and ((m.role in ('block_admin', 'secretary') and m.block_id = p_block_id)
            or (m.role = 'apartment_admin' and m.apartment_id = p_apartment_id)));
$$;

-- Is this person a tenant where the given admin or secretary role applies? A null block means the
-- apartment admin role.
create function public.is_tenant_in_scope(p_user_id uuid, p_apartment_id uuid, p_block_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
     where m.user_id = p_user_id and m.role = 'tenant' and m.ended_at is null
       and m.apartment_id = p_apartment_id
       and (p_block_id is null or m.block_id = p_block_id));
$$;

-- One role change at a time per person, so two transactions cannot both pass the check below.
create function public.lock_user_roles(p_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  select pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('nivas.roles:' || p_user_id::text, 0));
$$;

create function public.memberships_tenant_role_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.ended_at is not null or new.role = 'owner' then
    return new;
  end if;
  perform public.lock_user_roles(new.user_id);
  if new.role = 'tenant' then
    if public.has_role_banned_for_tenant(new.user_id, new.apartment_id, new.block_id) then
      perform public.raise_app_error('TENANT_HAS_ROLE');
    end if;
  elsif public.is_tenant_in_scope(new.user_id, new.apartment_id, new.block_id) then
    perform public.raise_app_error('TENANT_NOT_ELIGIBLE');
  end if;
  return new;
end;
$$;

create trigger memberships_tenant_role_guard before insert or update on public.memberships
  for each row execute function public.memberships_tenant_role_guard();

-- The owner's email must stay different from the active tenant's.
create function public.flat_owner_contacts_tenant_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is not null and exists (
       select 1 from public.tenancies t
        where t.flat_id = new.flat_id and t.ended_at is null and t.email = new.email) then
    perform public.raise_app_error('TENANT_IS_OWNER');
  end if;
  return new;
end;
$$;

create trigger flat_owner_contacts_tenant_guard before insert or update of email
  on public.flat_owner_contacts
  for each row execute function public.flat_owner_contacts_tenant_guard();

revoke all on function public.has_role_banned_for_tenant(uuid, uuid, uuid),
  public.is_tenant_in_scope(uuid, uuid, uuid), public.lock_user_roles(uuid),
  public.memberships_tenant_role_guard(), public.flat_owner_contacts_tenant_guard(),
  public.tenancies_guard() from public, anon, authenticated;
