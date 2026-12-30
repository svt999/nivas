-- 0055_secretary_role (feature 014): the block secretary is a fourth membership role, with its
-- permissions and optional end date in secretary_permissions (one row per secretary membership).
-- specs/014-block-secretary/data-model.md. Existing migrations are not edited (constitution XII).

-- ---------------------------------------------------------------------------
-- memberships: allow role 'secretary' (block-scoped, no flat), one active secretary per block.
-- ---------------------------------------------------------------------------
alter table public.memberships drop constraint memberships_role_check;
alter table public.memberships
  add constraint memberships_role_check
    check (role in ('apartment_admin', 'block_admin', 'owner', 'secretary'));

alter table public.memberships drop constraint memberships_role_scope;
alter table public.memberships
  add constraint memberships_role_scope check (
    (role = 'apartment_admin' and block_id is null and flat_id is null)
    or (role = 'block_admin' and block_id is not null and flat_id is null)
    or (role = 'owner' and block_id is not null and flat_id is not null)
    or (role = 'secretary' and block_id is not null and flat_id is null));

create unique index memberships_one_secretary_key
  on public.memberships (block_id) where role = 'secretary' and ended_at is null;

-- ---------------------------------------------------------------------------
-- secretary_permissions
-- ---------------------------------------------------------------------------
create table public.secretary_permissions (
  membership_id  uuid primary key references public.memberships (id) on delete cascade,
  block_id       uuid not null,
  apartment_id   uuid not null references public.apartments (id) on delete cascade,
  appointed_by   uuid not null references auth.users (id) on delete cascade,
  can_readings   boolean not null default true,
  can_tankers    boolean not null default false,
  can_expenses   boolean not null default false,
  can_payments   boolean not null default false,
  can_bills      boolean not null default false,
  ends_on        date,
  end_reason     text,
  end_noticed    boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint secretary_permissions_block_fk
    foreign key (apartment_id, block_id) references public.blocks (apartment_id, id) on delete cascade,
  constraint secretary_permissions_any
    check (can_readings or can_tankers or can_expenses or can_payments or can_bills),
  constraint secretary_permissions_end_reason_length
    check (end_reason is null or char_length(end_reason) between 1 and 20),
  constraint secretary_permissions_end_reason_known
    check (end_reason is null or end_reason in
      ('removed', 'replaced', 'end_date', 'ownership_ended', 'became_admin', 'deactivated'))
);

create index secretary_permissions_block_idx on public.secretary_permissions (block_id);

-- The membership must be a secretary membership of the same block and apartment.
create or replace function public.secretary_membership_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.memberships m
                  where m.id = new.membership_id and m.role = 'secretary'
                    and m.block_id = new.block_id and m.apartment_id = new.apartment_id) then
    perform public.raise_app_error('INVALID_ROLE');
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function public.secretary_membership_guard() from public, anon, authenticated;

create trigger secretary_permissions_guard
  before insert or update on public.secretary_permissions
  for each row execute function public.secretary_membership_guard();

create trigger secretary_permissions_audit
  after insert or update or delete on public.secretary_permissions
  for each row execute function public.audit_row_change('membership_id');

-- Read: the block's admins and the secretary themselves. No direct writes (RPCs only).
alter table public.secretary_permissions enable row level security;
revoke all on table public.secretary_permissions from anon;
revoke insert, update, delete, truncate on table public.secretary_permissions from authenticated;
grant all on table public.secretary_permissions to service_role;

create policy secretary_permissions_select on public.secretary_permissions
  for select to authenticated
  using ((select public.is_block_admin(block_id))
         or exists (select 1 from public.memberships m
                     where m.id = membership_id and m.user_id = (select auth.uid())));
