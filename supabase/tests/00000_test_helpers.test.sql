-- Test helpers shared by every pgTAP file (research R18). This file runs first (sorted name)
-- and is NOT wrapped in a rolled-back transaction, so the `tests` schema persists for the run.
create extension if not exists pgtap with schema extensions;
-- Helper bodies may reference tables from later migrations; validate them at call time.
set check_function_bodies = off;

create schema if not exists tests;
grant usage on schema tests to anon, authenticated;

-- Create an auth user with a confirmed email; returns its id.
create or replace function tests.create_user(p_email text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := gen_random_uuid();
begin
  insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated',
          lower(p_email), now(), '{"provider":"email","providers":["email"]}', '{}', now(), now());
  return v_id;
end;
$$;

create or replace function tests.user_id(p_email text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$ select id from auth.users where email = lower(p_email) $$;

-- Act as the given user for the rest of the transaction (RLS applies).
create or replace function tests.authenticate_as(p_email text)
returns void
language plpgsql
as $$
declare
  v_id uuid := tests.user_id(p_email);
begin
  if v_id is null then
    raise exception 'tests.authenticate_as: no user %', p_email;
  end if;
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_id, 'role', 'authenticated', 'email', lower(p_email))::text, true);
  perform set_config('request.jwt.claim.sub', v_id::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

-- Back to the test superuser (no RLS).
create or replace function tests.clear_authentication()
returns void
language plpgsql
as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
end;
$$;

create or replace function tests.apartment_id(p_name text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$ select id from public.apartments where name = p_name $$;

create or replace function tests.block_id(p_apartment text, p_block text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select b.id from public.blocks b join public.apartments a on a.id = b.apartment_id
  where a.name = p_apartment and b.name = p_block
$$;

-- Add an active membership (as superuser).
create or replace function tests.make_membership(
  p_email text, p_role text, p_apartment text, p_block text default null, p_flat_id uuid default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  insert into public.memberships (user_id, apartment_id, block_id, flat_id, role)
  values (tests.user_id(p_email), tests.apartment_id(p_apartment),
          case when p_block is null then null else tests.block_id(p_apartment, p_block) end,
          p_flat_id, p_role)
  returning id into v_id;
  return v_id;
end;
$$;

-- Standard fixture used by most test files (quickstart personas):
--   Apartment X (free): blocks A, B. Apartment Y (free): block Main.
--   aa.x = apartment admin X, ba.a = block admin A, ba.b = block admin B, aa.y = apartment admin Y,
--   super = super admin, plus spare users owner1..owner4 and outsider (no memberships).
create or replace function tests.setup_fixture()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_x uuid;
  v_y uuid;
begin
  -- Start from an empty database (the local DB also holds seed.sql data). Every test file runs
  -- inside a transaction that is rolled back, so this never touches real data.
  delete from auth.users where email like '%@test.local';
  truncate table public.apartments cascade;
  truncate table public.audit_log;

  perform tests.create_user(e) from unnest(array[
    'aa.x@test.local', 'ba.a@test.local', 'ba.b@test.local', 'aa.y@test.local', 'super@test.local',
    'owner1@test.local', 'owner2@test.local', 'owner3@test.local', 'owner4@test.local',
    'outsider@test.local']) as e;

  insert into public.apartments (name, plan) values ('Apartment X', 'free') returning id into v_x;
  insert into public.apartments (name, plan) values ('Apartment Y', 'free') returning id into v_y;
  insert into public.blocks (apartment_id, name) values (v_x, 'A'), (v_x, 'B'), (v_y, 'Main');

  perform tests.make_membership('aa.x@test.local', 'apartment_admin', 'Apartment X');
  perform tests.make_membership('ba.a@test.local', 'block_admin', 'Apartment X', 'A');
  perform tests.make_membership('ba.b@test.local', 'block_admin', 'Apartment X', 'B');
  perform tests.make_membership('aa.y@test.local', 'apartment_admin', 'Apartment Y');
  insert into public.platform_admins (user_id) values (tests.user_id('super@test.local'));
end;
$$;

-- Create a flat with contact and meter directly (as superuser, bypassing RPC checks).
-- Optionally makes p_owner_email a joined owner (active owner membership).
create or replace function tests.make_flat(
  p_apartment text, p_block text, p_number text, p_owner_name text default 'Owner',
  p_email text default null, p_mobile text default null, p_digits integer default 5,
  p_reading integer default 0, p_owner_email text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_apartment uuid := tests.apartment_id(p_apartment);
  v_block uuid := tests.block_id(p_apartment, p_block);
  v_flat uuid;
begin
  insert into public.flats (apartment_id, block_id, flat_number, owner_name)
  values (v_apartment, v_block, p_number, p_owner_name) returning id into v_flat;
  insert into public.flat_owner_contacts (flat_id, apartment_id, block_id, email, mobile)
  values (v_flat, v_apartment, v_block, p_email, p_mobile);
  insert into public.meters (flat_id, apartment_id, block_id, digits, starting_reading)
  values (v_flat, v_apartment, v_block, p_digits, p_reading);
  if p_owner_email is not null then
    perform tests.make_membership(p_owner_email, 'owner', p_apartment, p_block, v_flat);
  end if;
  return v_flat;
end;
$$;

create or replace function tests.flat_id(p_apartment text, p_block text, p_number text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select f.id from public.flats f
  where f.block_id = tests.block_id(p_apartment, p_block) and lower(f.flat_number) = lower(p_number)
$$;

-- Number of rows an UPDATE/DELETE statement affected (RLS hides rows instead of raising).
create or replace function tests.rows_affected(p_sql text)
returns integer
language plpgsql
as $$
declare
  v_count integer;
begin
  execute p_sql;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

grant execute on all functions in schema tests to anon, authenticated;

select plan(1);
select pass('test helpers installed');
select * from finish();
