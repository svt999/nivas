-- 0048_platform_acting (feature 012, US5/US4): the super admin acts as one apartment's admin.
-- While a session is open and unexpired, the access helpers treat the super admin as admin of
-- that apartment only (read-only when it is suspended). data-model.md § platform_acting_sessions.

create table public.platform_acting_sessions (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  apartment_id  uuid not null references public.apartments (id) on delete cascade,
  started_at    timestamptz not null default now(),
  expires_at    timestamptz not null,
  constraint platform_acting_sessions_expiry check (expires_at = started_at + interval '8 hours')
);

alter table public.platform_acting_sessions enable row level security;
revoke all on table public.platform_acting_sessions from anon;
revoke insert, update, delete, truncate on table public.platform_acting_sessions from authenticated;
create policy platform_acting_sessions_own on public.platform_acting_sessions
  for select to authenticated using (user_id = (select auth.uid()));

-- Replaces the 0047 placeholder.
create or replace function public.acting_apartment()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select s.apartment_id
    from public.platform_acting_sessions s
   where s.user_id = (select auth.uid())
     and s.expires_at > now()
     and exists (select 1 from public.platform_admins p where p.user_id = s.user_id);
$$;

revoke execute on function public.acting_apartment() from public, anon;
grant execute on function public.acting_apartment() to authenticated;

-- ---------------------------------------------------------------------------
-- Access helpers (replace 0011): unchanged membership rules, plus the acting clause.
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
    join public.apartments a on a.id = m.apartment_id and a.status = 'active'
    where m.user_id = (select auth.uid())
      and m.apartment_id = p_apartment_id
      and m.role = 'apartment_admin'
      and m.ended_at is null
  )
  or exists (
    select 1 from public.apartments a
    where a.id = p_apartment_id and a.status = 'active'
      and a.id = (select public.acting_apartment())
  );
$$;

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
    join public.apartments a on a.id = m.apartment_id and a.status = 'active'
    where m.user_id = (select auth.uid())
      and m.apartment_id = p_apartment_id
      and m.ended_at is null
  )
  or p_apartment_id = (select public.acting_apartment());
$$;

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
    join public.apartments a on a.id = m.apartment_id and a.status = 'active'
    where m.user_id = (select auth.uid())
      and m.ended_at is null
      and (
        (m.role = 'block_admin' and m.block_id = p_block_id)
        or (
          m.role = 'apartment_admin'
          and m.apartment_id = (select b.apartment_id from public.blocks b where b.id = p_block_id)
        )
      )
  )
  or exists (
    select 1 from public.blocks b
    join public.apartments a on a.id = b.apartment_id and a.status = 'active'
    where b.id = p_block_id and b.apartment_id = (select public.acting_apartment())
  );
$$;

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
    join public.apartments a on a.id = m.apartment_id and a.status = 'active'
    where m.user_id = (select auth.uid())
      and m.ended_at is null
      and (
        m.block_id = p_block_id
        or (
          m.role = 'apartment_admin'
          and m.apartment_id = (select b.apartment_id from public.blocks b where b.id = p_block_id)
        )
      )
  )
  or exists (
    select 1 from public.blocks b
    where b.id = p_block_id and b.apartment_id = (select public.acting_apartment())
  );
$$;

-- ---------------------------------------------------------------------------
-- Session RPCs
-- ---------------------------------------------------------------------------
create or replace function public.start_acting(p_apartment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old uuid;
begin
  if not public.is_platform_admin() then
    perform public.raise_not_allowed();
  end if;
  if not exists (select 1 from public.apartments a where a.id = p_apartment_id) then
    perform public.raise_app_error('NOT_FOUND');
  end if;

  delete from public.platform_acting_sessions where user_id = auth.uid()
  returning apartment_id into v_old;
  if v_old is not null then
    perform public.write_platform_audit('acting.stop', 'apartments', v_old, v_old, null, null, null);
  end if;

  insert into public.platform_acting_sessions (user_id, apartment_id, started_at, expires_at)
  values (auth.uid(), p_apartment_id, now(), now() + interval '8 hours');
  perform public.write_platform_audit('acting.start', 'apartments', p_apartment_id, p_apartment_id,
                                      null, null, null);
end;
$$;

create or replace function public.stop_acting()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old uuid;
begin
  if not public.is_platform_admin() then
    perform public.raise_not_allowed();
  end if;
  delete from public.platform_acting_sessions where user_id = auth.uid()
  returning apartment_id into v_old;
  if v_old is not null then
    insert into public.platform_audit_log (actor_id, acting, apartment_id, action, entity, entity_id)
    values (auth.uid(), true, v_old, 'acting.stop', 'apartments', v_old);
  end if;
end;
$$;

create or replace function public.my_acting_session()
returns table (apartment_id uuid, apartment_name text, apartment_status text, apartment_plan text,
               expires_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.name::text, a.status::text, a.plan::text, s.expires_at
    from public.platform_acting_sessions s
    join public.apartments a on a.id = s.apartment_id
   where s.user_id = (select auth.uid())
     and s.expires_at > now()
     and public.is_platform_admin();
$$;

revoke execute on function public.start_acting(uuid) from public, anon;
revoke execute on function public.stop_acting() from public, anon;
revoke execute on function public.my_acting_session() from public, anon;
grant execute on function public.start_acting(uuid) to authenticated;
grant execute on function public.stop_acting() to authenticated;
grant execute on function public.my_acting_session() to authenticated;
