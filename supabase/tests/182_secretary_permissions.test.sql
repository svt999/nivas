-- 014 T017: each permission unlocks only its own tasks; the never-allowed list stays admin-only even
-- with all five permissions; other block, closed month and suspended apartment are refused.
begin;
select * from no_plan();

select tests.setup_fixture();
create temp table ctx as
  select tests.block_id('Apartment X', 'A') as a, tests.block_id('Apartment X', 'B') as b,
         tests.apartment_id('Apartment X') as x;
grant select on ctx to authenticated;

select tests.make_flat('Apartment X', 'A', 'A-1', 'Ravi K', p_owner_email => 'owner1@test.local');
select tests.make_flat('Apartment X', 'A', 'A-2', 'Meena', p_owner_email => 'owner2@test.local');
select tests.make_flat('Apartment X', 'B', 'B-1', 'Bee', p_owner_email => 'owner4@test.local');

-- The admin prepares November 2026: one tanker entry and both readings.
select tests.authenticate_as('ba.a@test.local');
select public.add_tanker_delivery((select a from ctx), date '2026-11-01', date '2026-11-05', 23, 1400, 10, 'Vendor');
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-1'), date '2026-11-01', 15000, 'none', null, null, true);
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-2'), date '2026-11-01', 5000, 'none', null, null, true);
select public.save_payment_details((select a from ctx), 'Assoc', 'SBI', '123456789', 'SBIN0001234', 'assoc@sbi');
select tests.clear_authentication();

-- ================================================================ no permission for the task
select tests.make_secretary('owner1@test.local', 'Apartment X', 'A', array['readings']);
select tests.authenticate_as('owner1@test.local');

select lives_ok($$ select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-2'), date '2026-11-01',
    6000, 'none', null, null, true) $$, 'readings: the secretary saves a reading');
select is((select count(*)::int from public.billing_sheet((select a from ctx), date '2026-11-01')), 2,
  'readings: the secretary sees the readings sheet');
select is((select count(*)::int from public.meter_readings where block_id = (select a from ctx)), 2,
  'readings: the secretary reads every reading in the block');
select throws_ok($$ select public.save_meter_reading(tests.flat_id('Apartment X', 'B', 'B-1'), date '2026-11-01',
    100, 'none', null, null, true) $$, '42501', null, 'readings: not in another block');

select throws_ok($$ select public.add_tanker_delivery((select a from ctx), date '2026-11-01', date '2026-11-06',
    1, 1400, 10, 'V') $$, '42501', null, 'without tankers: add tanker refused');
select throws_ok($$ select * from public.tanker_prefill((select a from ctx)) $$, '42501', null,
  'without tankers: tanker pre-fill refused');
select throws_ok($$ select public.add_expense((select a from ctx), date '2026-11-01', 'mops', 100,
    date '2026-11-03') $$, '42501', null, 'without expenses: add expense refused');
select throws_ok($$ select * from public.waiting_payments((select a from ctx)) $$, '42501', null,
  'without payments: waiting payments refused');
select throws_ok($$ select * from public.generate_bills((select a from ctx), date '2026-11-01') $$, '42501', null,
  'without bills: generate bills refused');

-- ================================================================ each permission allows its task
select tests.clear_authentication();
update public.secretary_permissions
   set can_tankers = true, can_expenses = true, can_payments = true, can_bills = true;

select tests.authenticate_as('owner1@test.local');
select lives_ok($$ select public.add_tanker_delivery((select a from ctx), date '2026-11-01', date '2026-11-06',
    1, 1400, 10, 'V2') $$, 'tankers: add allowed');
select lives_ok($$ select public.update_tanker_delivery((select id from public.tanker_deliveries where vendor = 'V2'),
    date '2026-11-01', date '2026-11-07', 2, 1400, 10, 'V2') $$, 'tankers: update allowed');
select lives_ok($$ select public.delete_tanker_delivery((select id from public.tanker_deliveries where vendor = 'V2')) $$,
  'tankers: delete allowed');
select lives_ok($$ select * from public.tanker_prefill((select a from ctx)) $$, 'tankers: pre-fill allowed');

select lives_ok($$ select public.add_expense((select a from ctx), date '2026-11-01', 'mops', 100,
    date '2026-11-03') $$, 'expenses: add allowed');
select lives_ok($$ select public.update_expense((select id from public.expenses limit 1), date '2026-11-01', 'mops',
    120, date '2026-11-03') $$, 'expenses: update allowed');
select lives_ok($$ select public.delete_expense((select id from public.expenses limit 1)) $$,
  'expenses: delete allowed');

select lives_ok($$ select * from public.generate_bills((select a from ctx), date '2026-11-01') $$,
  'bills: generate allowed');
select is((select count(*)::int from public.bills where block_id = (select a from ctx)), 2,
  'bills: the secretary reads every bill in the block');

select lives_ok($$ select * from public.waiting_payments((select a from ctx)) $$, 'payments: waiting list allowed');
select lives_ok($$ select * from public.block_payment_overview((select a from ctx), date '2026-11-01') $$,
  'payments: overview allowed');
select lives_ok($$ select public.record_cash_payment(
    (select id from public.bills where flat_id = tests.flat_id('Apartment X', 'A', 'A-2')),
    100, date '2026-12-01', 'cash') $$, 'payments: record cash allowed');
select is((select count(*)::int from public.payments where block_id = (select a from ctx)), 1,
  'payments: the secretary reads the block''s payments');

-- ================================================================ never allowed, even with all five
select throws_ok($$ select public.save_payment_details((select a from ctx), 'X', 'SBI', '123456789',
    'SBIN0001234', 'x@sbi') $$, '42501', null, 'never: change payment options');
select throws_ok($$ select * from public.close_month_preview((select a from ctx), date '2026-11-01') $$,
  '42501', null, 'never: month close preview');
select throws_ok($$ select public.close_month((select a from ctx), date '2026-11-01') $$,
  '42501', null, 'never: close a month');
select throws_ok($$ select public.set_starting_balance((select a from ctx), date '2026-11-01', 1000) $$,
  '42501', null, 'never: set the starting opening balance');
select throws_ok($$ select public.add_adjustment((select a from ctx), date '2026-11-01', 100, 'fix') $$,
  '42501', null, 'never: add a balance adjustment');
select ok(tests.raises($$ select public.update_flat_meter(tests.flat_id('Apartment X', 'A', 'A-2'), 5::smallint, 10) $$),
  'never: change a meter or starting reading');
select ok(tests.raises($$ select public.set_block_settings((select a from ctx), 2000, 10, 1400, 5::smallint, 1::smallint) $$)
  or (select fixed_maintenance_paise from public.effective_block_settings where block_id = (select a from ctx)) <> 200000,
  'never: change block settings');
select ok(tests.raises($$ select public.add_amc((select a from ctx), 'lift', 'V', date '2026-11-01',
    date '2027-10-31', 1000) $$), 'never: add an AMC');
select throws_ok($$ select public.transfer_block_admin(tests.flat_id('Apartment X', 'A', 'A-1')) $$,
  '42501', null, 'never: change the admin');
select throws_ok($$ select public.appoint_secretary((select a from ctx), tests.user_id('owner2@test.local'),
    true, false, false, false, false) $$, '42501', null, 'never: appoint a secretary');
select throws_ok($$ select public.remove_secretary((select a from ctx)) $$, '42501', null,
  'never: remove the secretary');
select throws_ok($$ select * from public.spending_history((select a from ctx)) $$, '42501', null,
  'never: read the admin change history');

-- ================================================================ closed month
select tests.authenticate_as('ba.a@test.local');
select public.set_starting_balance((select a from ctx), date '2026-11-01', 0);
select lives_ok($$ select public.close_month((select a from ctx), date '2026-11-01') $$, 'the admin closes November');
select tests.authenticate_as('owner1@test.local');
select ok(tests.raises($$ select public.add_tanker_delivery((select a from ctx), date '2026-11-01',
    date '2026-11-08', 1, 1400, 10, 'Late') $$), 'closed month: the secretary cannot add a tanker entry');
select ok(tests.raises($$ select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-2'),
    date '2026-11-01', 6200, 'none', null, null, true) $$), 'closed month: the secretary cannot change a reading');

-- ================================================================ suspended apartment
select tests.clear_authentication();
update public.apartments set status = 'suspended', suspended_at = now() where id = (select x from ctx);
select tests.authenticate_as('owner1@test.local');
select ok(not public.secretary_can((select a from ctx), 'readings'), 'suspended apartment: no access');
select throws_ok($$ select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-2'), date '2026-11-01',
    6100, 'none', null, null, true) $$, '42501', null, 'suspended apartment: reading refused');

select * from finish();
rollback;
