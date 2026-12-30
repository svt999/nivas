-- Apartment admins and owners still cannot see other apartments or platform data (feature 012).
begin;
select * from no_plan();

select tests.setup_fixture();
select tests.make_flat('Apartment X', 'A', 'A-1', p_owner_email => 'owner1@test.local');
select tests.make_flat('Apartment Y', 'Main', 'M-1', p_owner_email => 'owner2@test.local');
insert into public.platform_acting_sessions (user_id, apartment_id, started_at, expires_at)
values (tests.user_id('super@test.local'), tests.apartment_id('Apartment Y'), now(), now() + interval '8 hours');

select tests.authenticate_as('aa.x@test.local');
select is((select count(*)::int from public.flats where apartment_id = tests.apartment_id('Apartment Y')), 0,
  'apartment admin X sees no flats of Y');
select is((select count(*)::int from public.blocks where apartment_id = tests.apartment_id('Apartment Y')), 0,
  'apartment admin X sees no blocks of Y');
select is((select count(*)::int from public.memberships where apartment_id = tests.apartment_id('Apartment Y')), 0,
  'apartment admin X sees no memberships of Y');
select is((select count(*)::int from public.platform_acting_sessions), 0, 'cannot see acting sessions');
select is((select count(*)::int from public.platform_audit_log), 0, 'cannot see the platform log');
select is(public.acting_apartment(), null, 'a non-platform user is never acting');
select ok(not public.is_apartment_admin(tests.apartment_id('Apartment Y')), 'not admin of Y');

select tests.authenticate_as('owner1@test.local');
select is((select count(*)::int from public.flats where apartment_id = tests.apartment_id('Apartment Y')), 0,
  'owner X sees no flats of Y');
select is((select count(*)::int from public.platform_acting_sessions), 0, 'owner cannot see acting sessions');

-- A row for a non-platform user grants nothing (acting_apartment requires platform_admins).
select tests.clear_authentication();
insert into public.platform_acting_sessions (user_id, apartment_id, started_at, expires_at)
values (tests.user_id('owner1@test.local'), tests.apartment_id('Apartment Y'), now(), now() + interval '8 hours');
select tests.authenticate_as('owner1@test.local');
select ok(not public.is_block_member(tests.block_id('Apartment Y', 'Main')), 'a stray session row for an owner grants nothing');

select tests.authenticate_as('super@test.local');
select is((select count(*)::int from public.platform_acting_sessions), 1, 'super admin sees only their own session');

select * from finish();
rollback;
