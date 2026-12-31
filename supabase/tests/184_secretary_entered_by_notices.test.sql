-- 014 T026: "Entered by" on updates, names for it, one admin notice per secretary change (one per
-- bill run), no notice for the admin's own changes, audit rows name the secretary, dismiss all.
begin;
select * from no_plan();

select tests.setup_fixture();
select tests.set_name('ba.a@test.local', 'Asha Admin');
create temp table ctx as
  select tests.block_id('Apartment X', 'A') as a, tests.block_id('Apartment Y', 'Main') as y;
grant select on ctx to authenticated;

select tests.make_flat('Apartment X', 'A', 'A-1', 'Ravi K', p_owner_email => 'owner1@test.local');
select tests.make_flat('Apartment X', 'A', 'A-2', 'Meena', p_owner_email => 'owner2@test.local');
select tests.make_secretary('owner1@test.local', 'Apartment X', 'A',
  array['readings', 'tankers', 'expenses', 'payments', 'bills']);

-- ================================================================ the admin's own changes: no notice
select tests.authenticate_as('ba.a@test.local');
select public.add_tanker_delivery((select a from ctx), date '2026-11-01', date '2026-11-05', 23, 1400, 10, 'Admin');
select is((select count(*)::int from public.my_notices() where kind = 'secretary_change'), 0,
  'no notice for the admin''s own entry');

-- ================================================================ secretary changes
select tests.authenticate_as('owner1@test.local');
select public.add_tanker_delivery((select a from ctx), date '2026-11-01', date '2026-11-06', 2, 1800, 12, 'Sec');
select public.update_tanker_delivery((select id from public.tanker_deliveries where vendor = 'Admin'),
  date '2026-11-01', date '2026-11-05', 23, 1400, 10, 'Admin');
select public.add_expense((select a from ctx), date '2026-11-01', 'mops', 250, date '2026-11-03');
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-1'), date '2026-11-01', 15000, 'none', null, null, true);
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-2'), date '2026-11-01', 5000, 'none', null, null, true);
select * from public.generate_bills((select a from ctx), date '2026-11-01');
select public.record_cash_payment((select id from public.bills where flat_id = tests.flat_id('Apartment X', 'A', 'A-2')),
  100, date '2026-12-01');

select results_eq(
  $$ select created_by = tests.user_id('owner1@test.local') from public.tanker_deliveries where vendor = 'Sec' $$,
  $$ values (true) $$, 'a new tanker entry records the secretary as creator');
select results_eq(
  $$ select created_by = tests.user_id('ba.a@test.local'), updated_by = tests.user_id('owner1@test.local')
       from public.tanker_deliveries where vendor = 'Admin' $$,
  $$ values (true, true) $$, 'an edited entry keeps its creator and records the secretary as last editor');

select results_eq(
  $$ select name from public.entry_author_names((select a from ctx),
       array[tests.user_id('owner1@test.local'), tests.user_id('ba.a@test.local')]) order by name $$,
  $$ select x from unnest(array['Ravi K', 'Asha Admin']) x order by x $$,
  'names: owner name or profile name');

select tests.authenticate_as('outsider@test.local');
select throws_ok($$ select * from public.entry_author_names((select a from ctx), array[auth.uid()]) $$,
  '42501', null, 'outsiders get no names');

-- ================================================================ notices to the admin
select tests.authenticate_as('ba.a@test.local');
select results_eq(
  $$ select title from public.my_notices() where kind = 'secretary_change' order by title $$,
  $$ values ('Secretary added a tanker entry'), ('Secretary added an expense'),
            ('Secretary changed a tanker entry'), ('Secretary entered a meter reading'),
            ('Secretary entered a meter reading'), ('Secretary generated bills for Nov 2026'),
            ('Secretary reviewed a payment') $$,
  'one notice per change; one for the whole bill run');
select ok((select body from public.my_notices() where title = 'Secretary added a tanker entry')
            like 'Ravi K added a tanker entry for 06 Nov 2026: 2 tanker(s), 12000 L each, ₹1800.00 each.',
  'the notice names the secretary and the key values');

select tests.authenticate_as('owner1@test.local');
select is((select count(*)::int from public.my_notices() where kind = 'secretary_change'), 0,
  'the secretary does not get notices about their own changes');

-- ================================================================ audit
select tests.clear_authentication();
select ok((select count(*) from public.audit_log
            where actor_id = tests.user_id('owner1@test.local')
              and table_name in ('tanker_deliveries', 'expenses', 'meter_readings', 'bills', 'payments')) >= 7,
  'every secretary change is in the audit log with the secretary as actor');

-- ================================================================ dismiss all
select tests.authenticate_as('ba.a@test.local');
select is(public.dismiss_notices(), 7, 'dismiss all dismisses every open notice');
select is((select count(*)::int from public.my_notices()), 0, 'nothing left');

select * from finish();
rollback;
