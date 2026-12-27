-- T023: access matrix for flats, flat_owner_contacts, meters, flat_admin_list
-- (contracts/access-matrix.md; FR-002, FR-003, FR-004; Principles IV, V, IX).
begin;
select * from no_plan();

select tests.setup_fixture();
select tests.make_flat('Apartment X', 'A', 'A-101', 'Ravi', 'owner1@test.local', '+919876543210', 5, 1234, 'owner1@test.local');
select tests.make_flat('Apartment X', 'A', 'A-102', 'Sita', 'sita@example.com', '+919812345678');
select tests.make_flat('Apartment X', 'B', 'B-201', 'Arun', 'owner2@test.local', '+919811111111', 5, 0, 'owner2@test.local');
select tests.make_flat('Apartment Y', 'Main', 'M-1', 'Meena', 'meena@example.com', null);

-- ---------------------------------------------------------------- block admin A
select tests.authenticate_as('ba.a@test.local');
select is((select array_agg(flat_number order by flat_number) from public.flats), array['A-101', 'A-102'],
  'block admin A reads only block A flats');
select is((select count(*)::int from public.flat_owner_contacts), 2, 'block admin A reads block A contacts');
select is((select count(*)::int from public.meters), 2, 'block admin A reads block A meters');
select is((select count(*)::int from public.flat_admin_list), 2, 'block admin A sees block A admin list');
select is((select email from public.flat_admin_list where flat_number = 'A-101'), 'owner1@test.local',
  'admin list includes owner email for admins');

select throws_ok(
  format($$ insert into public.flats (apartment_id, block_id, flat_number, owner_name) values (%L, %L, 'B-999', 'X') $$,
         tests.apartment_id('Apartment X'), tests.block_id('Apartment X', 'B')),
  '42501', null, 'block admin A cannot insert a flat into block B');
select is(tests.rows_affected(format($$ update public.flats set owner_name = 'Hacked' where id = %L $$,
          tests.flat_id('Apartment X', 'B', 'B-201'))), 0, 'block admin A cannot update block B flat');
select is(tests.rows_affected(format($$ delete from public.flats where id = %L $$,
          tests.flat_id('Apartment X', 'B', 'B-201'))), 0, 'block admin A cannot delete block B flat');
select is(tests.rows_affected(format($$ update public.flat_owner_contacts set email = 'x@y.z' where flat_id = %L $$,
          tests.flat_id('Apartment X', 'B', 'B-201'))), 0, 'block admin A cannot update block B contacts');
select is(tests.rows_affected(format($$ update public.meters set starting_reading = 1 where flat_id = %L $$,
          tests.flat_id('Apartment X', 'B', 'B-201'))), 0, 'block admin A cannot update block B meter');

-- ---------------------------------------------------------------- apartment admins
select tests.authenticate_as('aa.x@test.local');
select is((select array_agg(flat_number order by flat_number) from public.flats),
  array['A-101', 'A-102', 'B-201'], 'apartment admin X reads all X flats');
select is((select count(*)::int from public.flat_owner_contacts), 3, 'apartment admin X reads all X contacts');

select tests.authenticate_as('aa.y@test.local');
select is((select array_agg(flat_number) from public.flats), array['M-1'], 'apartment admin Y reads only Y flats');
select is((select count(*)::int from public.flat_owner_contacts where block_id <> tests.block_id('Apartment Y', 'Main')),
  0, 'apartment admin Y reads no X contacts');
select throws_ok(
  format($$ insert into public.flats (apartment_id, block_id, flat_number, owner_name) values (%L, %L, 'A-999', 'X') $$,
         tests.apartment_id('Apartment X'), tests.block_id('Apartment X', 'A')),
  '42501', null, 'apartment admin Y cannot insert into apartment X');
select is(tests.rows_affected(format($$ update public.flats set owner_name = 'Hacked' where id = %L $$,
          tests.flat_id('Apartment X', 'A', 'A-101'))), 0, 'apartment admin Y cannot update apartment X flat');

-- ---------------------------------------------------------------- owners
select tests.authenticate_as('owner1@test.local');
select is((select array_agg(flat_number order by flat_number) from public.flats), array['A-101', 'A-102'],
  'owner reads every flat in own block');
select is((select array_agg(owner_name order by flat_number) from public.flats), array['Ravi', 'Sita'],
  'owner sees owner names');
select is((select count(*)::int from public.meters), 2, 'owner reads meters in own block');
select is((select count(*)::int from public.flat_owner_contacts), 0, 'owner reads no contacts (FR-004)');
select is((select count(*)::int from public.flat_admin_list), 0, 'owner reads nothing from the admin list');
select is((select count(*)::int from public.flats where block_id = tests.block_id('Apartment X', 'B')), 0,
  'owner reads no flats of another block');

select throws_ok(
  format($$ insert into public.flats (apartment_id, block_id, flat_number, owner_name) values (%L, %L, 'A-998', 'X') $$,
         tests.apartment_id('Apartment X'), tests.block_id('Apartment X', 'A')),
  '42501', null, 'owner cannot insert flats');
select is(tests.rows_affected($$ update public.flats set owner_name = 'Hacked' $$), 0, 'owner cannot update flats');
select is(tests.rows_affected($$ delete from public.flats $$), 0, 'owner cannot delete flats');
select throws_ok(
  format($$ insert into public.flat_owner_contacts (flat_id, apartment_id, block_id, email) values (%L, %L, %L, 'a@b.co') $$,
         tests.flat_id('Apartment X', 'A', 'A-102'), tests.apartment_id('Apartment X'), tests.block_id('Apartment X', 'A')),
  '42501', null, 'owner cannot insert contacts');
select is(tests.rows_affected($$ update public.meters set starting_reading = 1 $$), 0, 'owner cannot update meters');
select is(tests.rows_affected($$ delete from public.meters $$), 0, 'owner cannot delete meters');
select throws_ok(
  format($$ select public.create_flat(%L, 'A-997', 'X') $$, tests.block_id('Apartment X', 'A')),
  '42501', null, 'owner cannot call create_flat');
select throws_ok(
  format($$ select public.update_flat(%L, 'A-101', 'Hacked', null, null) $$, tests.flat_id('Apartment X', 'A', 'A-101')),
  '42501', null, 'owner cannot call update_flat');

-- Ended owner membership (flat sold) has no access.
select tests.clear_authentication();
update public.memberships set ended_at = now() where user_id = tests.user_id('owner1@test.local');
select tests.authenticate_as('owner1@test.local');
select is((select count(*)::int from public.flats), 0, 'ended owner reads no flats');
select is((select count(*)::int from public.meters), 0, 'ended owner reads no meters');

-- ---------------------------------------------------------------- super admin and outsiders
select tests.authenticate_as('super@test.local');
select is((select count(*)::int from public.flats), 0, 'super admin reads 0 flats');
select is((select count(*)::int from public.meters), 0, 'super admin reads 0 meters');
select is((select count(*)::int from public.flat_owner_contacts), 0, 'super admin reads 0 contacts');
select is((select count(*)::int from public.flat_admin_list), 0, 'super admin reads 0 admin list rows');
select throws_ok(
  format($$ insert into public.flats (apartment_id, block_id, flat_number, owner_name) values (%L, %L, 'S-1', 'X') $$,
         tests.apartment_id('Apartment X'), tests.block_id('Apartment X', 'A')),
  '42501', null, 'super admin cannot insert flats');
select is(tests.rows_affected($$ update public.flats set owner_name = 'Hacked' $$), 0, 'super admin cannot update flats');

select tests.authenticate_as('outsider@test.local');
select is((select count(*)::int from public.flats), 0, 'outsider reads 0 flats');
select is((select count(*)::int from public.flat_owner_contacts), 0, 'outsider reads 0 contacts');

select * from finish();
rollback;
