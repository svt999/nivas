-- 0011_apartment_lifecycle (US1, US3): create apartment, assign admin, suspend/reactivate.
-- research R2; data-model.md § apartments; contracts/database-api.md.

alter table public.apartments add column suspended_at timestamptz;
alter table public.apartments add constraint apartments_suspended_at_check
  check ((status = 'suspended') = (suspended_at is not null));

-- ---------------------------------------------------------------------------
-- RLS helpers: memberships of suspended apartments grant nothing (research R2).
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
  );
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
  );
$$;

-- ---------------------------------------------------------------------------
-- create_apartment: super admin only. Every apartment starts with the default block "Main".
-- ---------------------------------------------------------------------------
create or replace function public.create_apartment(p_name text, p_address text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_address text := btrim(coalesce(p_address, ''));
  v_id uuid;
begin
  if not public.is_platform_admin() then
    perform public.raise_not_allowed();
  end if;
  if char_length(v_name) not between 1 and 120 then
    perform public.raise_app_error('INVALID_APARTMENT_NAME');
  end if;
  if v_address = '' then
    perform public.raise_app_error('INVALID_APARTMENT_ADDRESS');
  end if;

  insert into public.apartments (name, address) values (v_name, v_address) returning id into v_id;
  insert into public.blocks (apartment_id, name) values (v_id, 'Main');
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- set_apartment_status: suspend or reactivate. Changes only the status columns; data is kept.
-- ---------------------------------------------------------------------------
create or replace function public.set_apartment_status(p_apartment_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    perform public.raise_not_allowed();
  end if;
  if p_status not in ('active', 'suspended') then
    perform public.raise_app_error('INVALID_STATUS');
  end if;

  update public.apartments
     set status = p_status,
         suspended_at = case when p_status = 'suspended' then coalesce(suspended_at, now()) end
   where id = p_apartment_id;
  if not found then
    perform public.raise_app_error('NOT_FOUND');
  end if;
end;
$$;

revoke execute on function public.create_apartment(text, text) from public, anon;
revoke execute on function public.set_apartment_status(uuid, text) from public, anon;
grant execute on function public.create_apartment(text, text) to authenticated;
grant execute on function public.set_apartment_status(uuid, text) to authenticated;
