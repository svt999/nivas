-- 0001_foundation: minimal tenancy model (research R1–R3). Feature 1 extends these tables
-- (sign-in flows, suspension, support access); it must not recreate them.
-- See specs/001-flats-and-settings/data-model.md § Foundation.

-- ---------------------------------------------------------------------------
-- Shared trigger: keep updated_at current
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- apartments
-- ---------------------------------------------------------------------------
create table public.apartments (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (name = btrim(name) and char_length(name) between 1 and 120),
  address     text,
  plan        text not null default 'free' check (plan in ('free', 'paid')),
  status      text not null default 'active' check (status in ('active', 'suspended')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create trigger apartments_set_updated_at
  before update on public.apartments
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- blocks
-- ---------------------------------------------------------------------------
create table public.blocks (
  id            uuid primary key default gen_random_uuid(),
  apartment_id  uuid not null references public.apartments (id) on delete restrict,
  name          text not null check (name = btrim(name) and char_length(name) between 1 and 60),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  -- target for composite foreign keys that keep apartment_id/block_id consistent
  constraint blocks_apartment_id_id_key unique (apartment_id, id)
);

create unique index blocks_apartment_name_key on public.blocks (apartment_id, lower(name));

create trigger blocks_set_updated_at
  before update on public.blocks
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- platform_admins (super admin; platform level, not a membership)
-- ---------------------------------------------------------------------------
create table public.platform_admins (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- memberships: one row per (user, scope). ended_at null = active.
-- The FK (block_id, flat_id) -> flats is added in 0004 once flats exists.
-- ---------------------------------------------------------------------------
create table public.memberships (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  apartment_id  uuid not null references public.apartments (id) on delete restrict,
  block_id      uuid,
  flat_id       uuid,
  role          text not null check (role in ('apartment_admin', 'block_admin', 'owner')),
  ended_at      timestamptz,
  created_at    timestamptz not null default now(),
  constraint memberships_block_fk
    foreign key (apartment_id, block_id) references public.blocks (apartment_id, id) on delete restrict,
  constraint memberships_role_scope check (
    (role = 'apartment_admin' and block_id is null and flat_id is null)
    or (role = 'block_admin' and block_id is not null and flat_id is null)
    or (role = 'owner' and block_id is not null and flat_id is not null)
  )
);

create unique index memberships_owner_active_key
  on public.memberships (user_id, flat_id) where role = 'owner' and ended_at is null;
create unique index memberships_apartment_admin_active_key
  on public.memberships (user_id, apartment_id) where role = 'apartment_admin' and ended_at is null;
create unique index memberships_block_admin_user_active_key
  on public.memberships (user_id, block_id) where role = 'block_admin' and ended_at is null;
create index memberships_user_active_idx on public.memberships (user_id) where ended_at is null;
create index memberships_block_idx on public.memberships (block_id);
create index memberships_flat_idx on public.memberships (flat_id);

-- ---------------------------------------------------------------------------
-- RLS helper functions (research R3). SECURITY DEFINER so they can read memberships
-- without recursive RLS; they only ever answer questions about the calling user.
-- ---------------------------------------------------------------------------
create or replace function public.is_apartment_admin(p_apartment_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.user_id = (select auth.uid())
      and m.apartment_id = p_apartment_id
      and m.role = 'apartment_admin'
      and m.ended_at is null
  );
$$;

-- Apartment members: anyone with an active membership in the apartment (any role).
create or replace function public.is_apartment_member(p_apartment_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.user_id = (select auth.uid())
      and m.apartment_id = p_apartment_id
      and m.ended_at is null
  );
$$;

-- Block admin of the block, or apartment admin of the block's apartment.
create or replace function public.is_block_admin(p_block_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.user_id = (select auth.uid())
      and m.ended_at is null
      and (
        (m.role = 'block_admin' and m.block_id = p_block_id)
        or (
          m.role = 'apartment_admin'
          and m.apartment_id = (select b.apartment_id from public.blocks b where b.id = p_block_id)
        )
      )
  );
$$;

-- Any active role in the block (owner, block admin), or apartment admin of its apartment.
create or replace function public.is_block_member(p_block_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.user_id = (select auth.uid())
      and m.ended_at is null
      and (
        m.block_id = p_block_id
        or (
          m.role = 'apartment_admin'
          and m.apartment_id = (select b.apartment_id from public.blocks b where b.id = p_block_id)
        )
      )
  );
$$;

-- Super admin check. Not used by any policy in this feature (research R17); Feature 1 uses it.
create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.platform_admins p where p.user_id = (select auth.uid()));
$$;

revoke execute on function public.is_apartment_admin(uuid) from public, anon;
revoke execute on function public.is_apartment_member(uuid) from public, anon;
revoke execute on function public.is_block_admin(uuid) from public, anon;
revoke execute on function public.is_block_member(uuid) from public, anon;
revoke execute on function public.is_platform_admin() from public, anon;
grant execute on function public.is_apartment_admin(uuid) to authenticated;
grant execute on function public.is_apartment_member(uuid) to authenticated;
grant execute on function public.is_block_admin(uuid) to authenticated;
grant execute on function public.is_block_member(uuid) to authenticated;
grant execute on function public.is_platform_admin() to authenticated;

-- ---------------------------------------------------------------------------
-- Row-Level Security (Principle IV). Writes to these tables come from Feature 1 /
-- SECURITY DEFINER functions only, so there are no write policies here.
-- ---------------------------------------------------------------------------
alter table public.apartments enable row level security;
alter table public.blocks enable row level security;
alter table public.platform_admins enable row level security;
alter table public.memberships enable row level security;

revoke all on table public.apartments, public.blocks, public.platform_admins, public.memberships from anon;

create policy apartments_select_members on public.apartments
  for select to authenticated
  using ((select public.is_apartment_member(id)));

create policy blocks_select_members on public.blocks
  for select to authenticated
  using ((select public.is_block_member(id)));

create policy platform_admins_select_self on public.platform_admins
  for select to authenticated
  using (user_id = (select auth.uid()));

-- Users see their own memberships; admins see memberships in their block/apartment.
create policy memberships_select on public.memberships
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (block_id is not null and (select public.is_block_admin(block_id)))
    or (select public.is_apartment_admin(apartment_id))
  );
