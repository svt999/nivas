-- Local development seed (quickstart.md personas). Runs after all migrations on `supabase db reset`.
-- Sign in with a magic link for any of these emails; read the email in the local mail catcher
-- at http://localhost:54324.
--
--   aa.x@test.local   apartment admin, Apartment X (free plan; blocks A and B)
--   ba.a@test.local   block admin of A, and owner of flat A-103 (handover scenarios, quickstart #18)
--   ba.b@test.local   block admin of B
--   aa.y@test.local   apartment admin, Apartment Y (block Main)
--   super@test.local  super admin (no access to apartment data in this feature)

do $$
declare
  v_email text;
  v_id uuid;
begin
  foreach v_email in array array[
    'aa.x@test.local', 'ba.a@test.local', 'ba.b@test.local', 'aa.y@test.local', 'super@test.local']
  loop
    v_id := gen_random_uuid();
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change)
    values (
      '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email, '',
      now(), '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');
    insert into auth.identities (
      id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
    values (
      gen_random_uuid(), v_id, jsonb_build_object('sub', v_id::text, 'email', v_email,
        'email_verified', true), 'email', v_id::text, now(), now(), now());
  end loop;
end;
$$;

insert into public.apartments (name, address, plan) values
  ('Apartment X', '1 Lake Road, Hyderabad', 'free'),
  ('Apartment Y', '22 Hill Street, Pune', 'free');

insert into public.blocks (apartment_id, name)
select a.id, b.name
from public.apartments a
join (values ('Apartment X', 'A'), ('Apartment X', 'B'), ('Apartment Y', 'Main')) as b (apt, name)
  on b.apt = a.name;

insert into public.memberships (user_id, apartment_id, block_id, role)
select u.id, a.id, b.id, m.role
from (values
  ('aa.x@test.local', 'Apartment X', null, 'apartment_admin'),
  ('ba.a@test.local', 'Apartment X', 'A', 'block_admin'),
  ('ba.b@test.local', 'Apartment X', 'B', 'block_admin'),
  ('aa.y@test.local', 'Apartment Y', null, 'apartment_admin')
) as m (email, apt, block, role)
join auth.users u on u.email = m.email
join public.apartments a on a.name = m.apt
left join public.blocks b on b.apartment_id = a.id and b.name = m.block;

insert into public.platform_admins (user_id)
select id from auth.users where email = 'super@test.local';

-- Sensible starting tanker rate so the apartment is ready to use (SC-005).
update public.apartment_settings set tanker_rate_paise = 140000;

-- Flats exist only once the US1 migration (0004) is applied.
do $$
declare
  v_block uuid;
  v_apartment uuid;
  v_flat uuid;
begin
  if to_regclass('public.flats') is null then
    return;
  end if;

  select b.id, b.apartment_id into v_block, v_apartment
  from public.blocks b join public.apartments a on a.id = b.apartment_id
  where a.name = 'Apartment X' and b.name = 'A';

  insert into public.flats (apartment_id, block_id, flat_number, owner_name)
  values (v_apartment, v_block, 'A-103', 'Ravi Kumar')
  returning id into v_flat;
  insert into public.flat_owner_contacts (flat_id, apartment_id, block_id, email, mobile)
  values (v_flat, v_apartment, v_block, 'ba.a@test.local', '+919876500103');
  insert into public.meters (flat_id, apartment_id, block_id, digits, starting_reading)
  values (v_flat, v_apartment, v_block, 5, 1234);
  insert into public.memberships (user_id, apartment_id, block_id, flat_id, role)
  select id, v_apartment, v_block, v_flat, 'owner' from auth.users where email = 'ba.a@test.local';
end;
$$;
