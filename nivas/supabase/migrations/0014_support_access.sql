-- 0014_support_access (foundation for US7): grants, append-only log, has_support_access().
-- research R4; data-model.md § support_access, § support_access_log.
-- Grant/revoke/read RPCs are added in the US7 tasks.

create table public.support_access (
  id            uuid primary key default gen_random_uuid(),
  apartment_id  uuid not null references public.apartments (id) on delete restrict,
  granted_by    uuid references auth.users (id) on delete set null,
  hours         smallint not null check (hours between 1 and 72),
  starts_at     timestamptz not null default now(),
  expires_at    timestamptz not null,
  revoked_at    timestamptz,
  created_at    timestamptz not null default now(),
  constraint support_access_expiry check (expires_at = starts_at + make_interval(hours => hours::int))
);

-- At most one grant that has not been revoked can be open per apartment; expired rows are
-- treated as ended by has_support_access(), so the grant RPC revokes them before inserting.
create unique index support_access_open_key
  on public.support_access (apartment_id) where revoked_at is null;
create index support_access_apartment_idx on public.support_access (apartment_id, starts_at desc);

create trigger support_access_audit after insert or update or delete on public.support_access
  for each row execute function public.audit_row_change();

create table public.support_access_log (
  id                 bigint generated always as identity primary key,
  apartment_id       uuid not null references public.apartments (id) on delete restrict,
  support_access_id  uuid not null references public.support_access (id) on delete restrict,
  event              text not null check (event in ('granted', 'used', 'revoked')),
  actor_id           uuid,
  detail             jsonb,
  created_at         timestamptz not null default now()
);

create index support_access_log_apartment_idx
  on public.support_access_log (apartment_id, created_at desc);

-- True only for a platform admin while a grant for the apartment is open and unexpired.
-- Expiry is evaluated here at query time, so access ends automatically (no scheduler).
create or replace function public.has_support_access(p_apartment_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_platform_admin()
     and exists (
       select 1
       from public.support_access s
       join public.apartments a on a.id = s.apartment_id and a.status = 'active'
       where s.apartment_id = p_apartment_id
         and s.revoked_at is null
         and now() < s.expires_at
     );
$$;

revoke execute on function public.has_support_access(uuid) from public, anon;
grant execute on function public.has_support_access(uuid) to authenticated;

alter table public.support_access enable row level security;
alter table public.support_access_log enable row level security;
revoke all on table public.support_access, public.support_access_log from anon;
revoke insert, update, delete, truncate on table public.support_access from authenticated;
revoke insert, update, delete, truncate on table public.support_access_log from authenticated;

create policy support_access_select_admins on public.support_access
  for select to authenticated using ((select public.is_apartment_admin(apartment_id)));

-- The apartment's admins always; the super admin only while the grant is active.
create policy support_access_log_select on public.support_access_log
  for select to authenticated
  using (
    (select public.is_apartment_admin(apartment_id))
    or (select public.has_support_access(apartment_id))
  );
