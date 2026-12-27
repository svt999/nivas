-- T010: create_apartment / set_apartment_status access and behaviour (US1, US3).
begin;
select * from no_plan();

select tests.setup_fixture();

-- ------------------------------------------------------------ denied callers
select tests.authenticate_as('aa.x@test.local');
select throws_ok($$ select public.create_apartment('Z', 'Addr') $$, '42501', 'NOT_ALLOWED',
  'apartment admin cannot create an apartment');
select tests.authenticate_as('ba.a@test.local');
select throws_ok($$ select public.create_apartment('Z', 'Addr') $$, '42501', 'NOT_ALLOWED',
  'block admin cannot create an apartment');
select tests.authenticate_as('outsider@test.local');
select throws_ok($$ select public.create_apartment('Z', 'Addr') $$, '42501', 'NOT_ALLOWED',
  'user without memberships cannot create an apartment');
select tests.clear_authentication();
select tests.authenticate_as('aa.x@test.local');
select throws_ok(
  format($$ select public.set_apartment_status(%L, 'suspended') $$, tests.apartment_id('Apartment X')),
  '42501', 'NOT_ALLOWED', 'apartment admin cannot suspend their own apartment');
select tests.clear_authentication();

-- ------------------------------------------------------------ super admin
select tests.authenticate_as('super@test.local');
select throws_ok($$ select public.create_apartment('   ', 'Addr') $$, 'P0001', 'INVALID_APARTMENT_NAME',
  'blank name refused');
select throws_ok($$ select public.create_apartment('Z', '  ') $$, 'P0001', 'INVALID_APARTMENT_ADDRESS',
  'blank address refused');
select lives_ok($$ select public.create_apartment(' Apartment Z ', ' 5 Park Lane ') $$,
  'super admin creates an apartment');
select tests.clear_authentication();

select results_eq(
  $$ select name, address, status from public.apartments where name = 'Apartment Z' $$,
  $$ values ('Apartment Z', '5 Park Lane', 'active') $$,
  'name and address stored trimmed, status active');
select results_eq(
  $$ select b.name from public.blocks b join public.apartments a on a.id = b.apartment_id
      where a.name = 'Apartment Z' $$,
  $$ values ('Main') $$,
  'the default block Main is created');
select is(
  (select count(*)::int from public.apartment_settings s join public.apartments a on a.id = s.apartment_id
    where a.name = 'Apartment Z'), 1, 'apartment settings row created');

-- ------------------------------------------------------------ suspension keeps data
select tests.authenticate_as('super@test.local');
select lives_ok(
  format($$ select public.set_apartment_status(%L, 'suspended') $$, tests.apartment_id('Apartment X')),
  'super admin suspends an apartment');
select throws_ok(
  format($$ select public.set_apartment_status(%L, 'paused') $$, tests.apartment_id('Apartment X')),
  'P0001', 'INVALID_STATUS', 'unknown status refused');
select tests.clear_authentication();

select results_eq(
  format($$ select status, suspended_at is not null from public.apartments where id = %L $$,
         tests.apartment_id('Apartment X')),
  $$ values ('suspended', true) $$, 'status and suspended_at are set');
select is((select count(*)::int from public.blocks where apartment_id = tests.apartment_id('Apartment X')),
  2, 'blocks are kept while suspended');
select is((select count(*)::int from public.memberships where apartment_id = tests.apartment_id('Apartment X')),
  3, 'memberships are kept while suspended');

select tests.authenticate_as('super@test.local');
select lives_ok(
  format($$ select public.set_apartment_status(%L, 'active') $$, tests.apartment_id('Apartment X')),
  'super admin reactivates');
select tests.clear_authentication();
select results_eq(
  format($$ select status, suspended_at is null from public.apartments where id = %L $$,
         tests.apartment_id('Apartment X')),
  $$ values ('active', true) $$, 'reactivated: status active, suspended_at cleared');
select is((select count(*)::int from public.blocks where apartment_id = tests.apartment_id('Apartment X')),
  2, 'blocks identical after reactivation');

select * from finish();
rollback;
