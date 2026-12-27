-- T024: flat RPCs and constraints (FR-005–FR-011, FR-026, FR-029; contracts/database-api.md).
begin;
select * from no_plan();

select tests.setup_fixture();
select tests.authenticate_as('ba.a@test.local');

-- ---------------------------------------------------------------- create_flat
select lives_ok(
  format($$ select public.create_flat(%L, ' A-101 ', ' Ravi Kumar ', ' Ravi@Example.COM ', '+91 98765 43210', 5, 1234) $$,
         tests.block_id('Apartment X', 'A')),
  'admin creates a flat with owner and meter');
select results_eq(
  $$ select f.flat_number, f.owner_name, f.is_active, c.email, c.mobile, m.digits::int, m.starting_reading
     from public.flats f join public.flat_owner_contacts c on c.flat_id = f.id join public.meters m on m.flat_id = f.id
     where f.flat_number = 'A-101' $$,
  $$ values ('A-101', 'Ravi Kumar', true, 'ravi@example.com', '+919876543210', 5, 1234) $$,
  'flat, contact and meter stored trimmed and normalised');

select throws_ok(
  format($$ select public.create_flat(%L, ' a-101 ', 'Someone') $$, tests.block_id('Apartment X', 'A')),
  'P0001', 'FLAT_NUMBER_EXISTS', 'duplicate flat number is refused regardless of case and spaces');

select tests.authenticate_as('ba.b@test.local');
select lives_ok(
  format($$ select public.create_flat(%L, 'A-101', 'Other block') $$, tests.block_id('Apartment X', 'B')),
  'the same flat number is allowed in another block');
select tests.authenticate_as('ba.a@test.local');

-- Mobile normalisation (research R12)
select lives_ok(format($$ select public.create_flat(%L, 'A-102', 'Mobile 0', null, '09876543210') $$,
  tests.block_id('Apartment X', 'A')), 'mobile with leading 0 accepted');
select lives_ok(format($$ select public.create_flat(%L, 'A-103', 'Mobile 10', null, '98765-43210') $$,
  tests.block_id('Apartment X', 'A')), 'plain 10-digit mobile with hyphen accepted');
select is((select array_agg(distinct mobile) from public.flat_owner_contacts c
           join public.flats f on f.id = c.flat_id where f.flat_number in ('A-101', 'A-102', 'A-103')
             and f.block_id = tests.block_id('Apartment X', 'A')),
          array['+919876543210'], 'all mobile formats stored as +91XXXXXXXXXX');
select throws_ok(format($$ select public.create_flat(%L, 'A-104', 'Bad', null, '12345') $$,
  tests.block_id('Apartment X', 'A')), 'P0001', 'INVALID_MOBILE', 'short mobile refused');
select throws_ok(format($$ select public.create_flat(%L, 'A-104', 'Bad', null, '5876543210') $$,
  tests.block_id('Apartment X', 'A')), 'P0001', 'INVALID_MOBILE', 'mobile starting with 5 refused');
select throws_ok(format($$ select public.create_flat(%L, 'A-104', 'Bad', 'not-an-email') $$,
  tests.block_id('Apartment X', 'A')), 'P0001', 'INVALID_EMAIL', 'bad email refused');

-- Field validation
select throws_ok(format($$ select public.create_flat(%L, '   ', 'Name') $$,
  tests.block_id('Apartment X', 'A')), 'P0001', 'INVALID_FLAT_NUMBER', 'blank flat number refused');
select throws_ok(format($$ select public.create_flat(%L, 'A-104', '') $$,
  tests.block_id('Apartment X', 'A')), 'P0001', 'INVALID_OWNER_NAME', 'blank owner name refused');

-- Meter validation (FR-025, FR-026)
select throws_ok(format($$ select public.create_flat(%L, 'A-104', 'Big', null, null, 5, 123456) $$,
  tests.block_id('Apartment X', 'A')), 'P0001', 'READING_TOO_LARGE', '123456 refused for a 5-digit meter');
select lives_ok(format($$ select public.create_flat(%L, 'A-104', 'Big', null, null, 6, 123456) $$,
  tests.block_id('Apartment X', 'A')), '123456 accepted for a 6-digit meter');
select throws_ok(format($$ select public.create_flat(%L, 'A-105', 'X', null, null, 9, 0) $$,
  tests.block_id('Apartment X', 'A')), 'P0001', 'INVALID_METER_DIGITS', '9-digit meter refused');
select throws_ok(format($$ select public.create_flat(%L, 'A-105', 'X', null, null, 5, -1) $$,
  tests.block_id('Apartment X', 'A')), 'P0001', 'INVALID_READING', 'negative reading refused');
select is((select count(*)::int from public.flats where flat_number = 'A-105'), 0,
  'failed create leaves no partial flat');

select tests.clear_authentication();
update public.block_settings set meter_digits = 6 where block_id = tests.block_id('Apartment X', 'A');
select tests.authenticate_as('ba.a@test.local');
select lives_ok(format($$ select public.create_flat(%L, 'A-106', 'Default digits') $$,
  tests.block_id('Apartment X', 'A')), 'flat without digits uses the block default');
select is((select m.digits::int from public.meters m join public.flats f on f.id = m.flat_id where f.flat_number = 'A-106'),
  6, 'null digits → effective block meter_digits');

-- Other block admin cannot create in A.
select tests.authenticate_as('ba.b@test.local');
select throws_ok(format($$ select public.create_flat(%L, 'A-999', 'X') $$, tests.block_id('Apartment X', 'A')),
  '42501', null, 'block admin B cannot create flats in A');
select tests.authenticate_as('aa.y@test.local');
select throws_ok(format($$ select public.create_flat(%L, 'A-999', 'X') $$, tests.block_id('Apartment X', 'A')),
  '42501', null, 'apartment admin Y cannot create flats in X');

-- ---------------------------------------------------------------- update_flat
select tests.authenticate_as('ba.a@test.local');
select lives_ok(format($$ select public.update_flat(%L, 'A-101', 'Ravi K', 'ravi@example.com', '+919876543210') $$,
  tests.flat_id('Apartment X', 'A', 'A-101')), 'admin edits the owner name');
select is((select owner_name from public.flats where id = tests.flat_id('Apartment X', 'A', 'A-101')), 'Ravi K',
  'owner name updated');
select throws_ok(format($$ select public.update_flat(%L, 'a-102', 'Ravi K', null, null) $$,
  tests.flat_id('Apartment X', 'A', 'A-101')), 'P0001', 'FLAT_NUMBER_EXISTS', 'rename onto an existing number refused');
select lives_ok(format($$ select public.update_flat(%L, 'a-101', 'Ravi K', 'ravi@example.com', '+919876543210') $$,
  tests.flat_id('Apartment X', 'A', 'A-101')), 'changing only the case of its own number is allowed');
select throws_ok(format($$ select public.update_flat(%L, 'A-101', 'Ravi K', 'bad', null) $$,
  tests.flat_id('Apartment X', 'A', 'A-101')), 'P0001', 'INVALID_EMAIL', 'update validates email');

select tests.clear_authentication();
select is((select old_values ->> 'owner_name' from public.audit_log
           where table_name = 'flats' and action = 'update' and new_values ->> 'owner_name' = 'Ravi K'
           order by id desc limit 1),
          'Ravi Kumar', 'flat update audited with old value');
select is((select actor_id from public.audit_log
           where table_name = 'flats' and action = 'update' order by id desc limit 1),
          tests.user_id('ba.a@test.local'), 'audit records who made the change');
select ok(exists (select 1 from public.audit_log where table_name = 'flat_owner_contacts' and action = 'insert'),
  'contact inserts audited');
select ok(exists (select 1 from public.audit_log where table_name = 'meters' and action = 'insert'),
  'meter inserts audited');

select tests.authenticate_as('ba.b@test.local');
select throws_ok(format($$ select public.update_flat(%L, 'A-101', 'Hacked', null, null) $$,
  tests.flat_id('Apartment X', 'A', 'A-101')), '42501', null, 'block admin B cannot update A flats');

-- ---------------------------------------------------------------- set_flat_active / delete_flat
select tests.authenticate_as('ba.a@test.local');
select lives_ok(format($$ select public.set_flat_active(%L, false) $$, tests.flat_id('Apartment X', 'A', 'A-102')),
  'admin deactivates a flat');
select is((select is_active from public.flats where id = tests.flat_id('Apartment X', 'A', 'A-102')), false,
  'flat is inactive');
select lives_ok(format($$ select public.set_flat_active(%L, true) $$, tests.flat_id('Apartment X', 'A', 'A-102')),
  'admin reactivates a flat');

select lives_ok(format($$ select public.delete_flat(%L) $$, tests.flat_id('Apartment X', 'A', 'A-103')),
  'flat without history can be deleted');
select is((select count(*)::int from public.flats where flat_number = 'A-103' and block_id = tests.block_id('Apartment X', 'A')),
  0, 'deleted flat is gone');

select tests.clear_authentication();
update public.meters set locked_at = now() where flat_id = tests.flat_id('Apartment X', 'A', 'A-104');
select tests.make_membership('owner3@test.local', 'owner', 'Apartment X', 'A', tests.flat_id('Apartment X', 'A', 'A-106'));
select tests.authenticate_as('ba.a@test.local');
select throws_ok(format($$ select public.delete_flat(%L) $$, tests.flat_id('Apartment X', 'A', 'A-104')),
  'P0001', 'FLAT_HAS_HISTORY', 'flat with a locked meter cannot be deleted');
select throws_ok(format($$ select public.delete_flat(%L) $$, tests.flat_id('Apartment X', 'A', 'A-106')),
  'P0001', 'FLAT_HAS_HISTORY', 'flat with an owner membership cannot be deleted');

select tests.authenticate_as('ba.b@test.local');
select throws_ok(format($$ select public.delete_flat(%L) $$, tests.flat_id('Apartment X', 'A', 'A-102')),
  '42501', null, 'block admin B cannot delete A flats');

-- ---------------------------------------------------------------- free-plan limit (FR-011)
select tests.clear_authentication();
insert into public.flats (apartment_id, block_id, flat_number, owner_name)
select tests.apartment_id('Apartment X'), tests.block_id('Apartment X', 'B'), 'F-' || g, 'Filler'
from generate_series(1, 30 - (select count(*)::int from public.flats where apartment_id = tests.apartment_id('Apartment X'))) g;
select is((select count(*)::int from public.flats where apartment_id = tests.apartment_id('Apartment X')), 30,
  'apartment X now has 30 flats');
select tests.authenticate_as('ba.a@test.local');
select throws_ok(format($$ select public.create_flat(%L, 'A-131', 'One too many') $$, tests.block_id('Apartment X', 'A')),
  'P0001', 'FREE_PLAN_FLAT_LIMIT', '31st flat refused on the free plan');
select tests.clear_authentication();
update public.apartments set plan = 'paid' where id = tests.apartment_id('Apartment X');
select tests.authenticate_as('ba.a@test.local');
select lives_ok(format($$ select public.create_flat(%L, 'A-131', 'Paid plan') $$, tests.block_id('Apartment X', 'A')),
  'paid plan has no 30-flat limit');

select * from finish();
rollback;
