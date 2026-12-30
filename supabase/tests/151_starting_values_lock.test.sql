-- 010 T017 (US1): starting values are entered once and locked after the first bill (0043).
begin;
select * from no_plan();

select tests.setup_fixture();
create temp table ctx as select tests.block_id('Apartment X', 'A') as a;
grant select on ctx to authenticated;
select tests.make_flat('Apartment X', 'A', 'A-1', p_owner_email => 'owner1@test.local');
create temp table f as select id from public.flats where flat_number = 'A-1';
grant select on f to authenticated;

select tests.authenticate_as('ba.a@test.local');

-- ------------------------------------------------------------ before the first bill: editable
select lives_ok($$ select public.set_starting_balance((select a from ctx), date '2027-03-01', 5000) $$, 'admin sets the starting balance');
select lives_ok($$ select public.set_starting_balance((select a from ctx), date '2027-03-01', 5200) $$, 'admin corrects it before the first bill');
select is(public.block_starting_values_locked((select a from ctx)), false, 'not locked before the first bill');

-- ------------------------------------------------------------ first bill
select public.add_tanker_delivery((select a from ctx), date '2027-03-01', date '2027-03-05', 1, 1000, 10, 'V');
select public.save_meter_reading((select id from f), date '2027-03-01',
  (select m.starting_reading + 5000 from public.meters m where m.flat_id = (select id from f) and m.replaced_at is null),
  'none', null, null, true);
select lives_ok($$ select * from public.generate_bills((select a from ctx), date '2027-03-01') $$, 'first bill generated');
select is(public.block_starting_values_locked((select a from ctx)), true, 'locked after the first bill');

-- ------------------------------------------------------------ after: refused for everyone
select throws_ok($$ select public.set_starting_balance((select a from ctx), date '2027-03-01', 9999) $$,
  'P0001', 'STARTING_VALUE_LOCKED', 'admin cannot change the starting balance');
select throws_ok($$ select public.update_flat_meter((select id from f), 5::smallint, 1) $$,
  'P0001', 'METER_LOCKED', 'admin cannot change the starting reading');

select tests.authenticate_as('aa.x@test.local');
select throws_ok($$ select public.set_starting_balance((select a from ctx), date '2027-03-01', 9999) $$,
  'P0001', 'STARTING_VALUE_LOCKED', 'apartment admin cannot change it either');

select tests.authenticate_as('owner1@test.local');
select throws_ok($$ select public.set_starting_balance((select a from ctx), date '2027-03-01', 9999) $$,
  '42501', 'NOT_ALLOWED', 'an owner cannot change it');

select tests.clear_authentication();
select throws_ok($$ update public.block_balance_starts set opening_paise = 1 where block_id = (select a from ctx) $$,
  'P0001', 'STARTING_VALUE_LOCKED', 'a direct database update is refused too');
select throws_ok($$ delete from public.block_balance_starts where block_id = (select a from ctx) $$,
  'P0001', 'STARTING_VALUE_LOCKED', 'and so is deleting it');
select throws_ok($$ update public.meters set starting_reading = 1 where flat_id = (select id from f) $$,
  'P0001', 'METER_LOCKED', 'a direct meter update is refused');

select is((select opening_paise from public.block_balance_starts where block_id = (select a from ctx)), 520000::bigint,
  'the stored value is unchanged');

-- ------------------------------------------------------------ correction route: audited adjustment
select tests.authenticate_as('ba.a@test.local');
select lives_ok($$ select public.add_adjustment((select a from ctx), date '2027-03-01', 200, 'Opening balance correction') $$,
  'a difference is fixed with an adjustment');
select tests.clear_authentication();
select is((select count(*)::int from public.audit_log where table_name = 'balance_adjustments' and action = 'insert'), 1,
  'the adjustment is audited');

-- ------------------------------------------------------------ missing meter blocks the first bill
select tests.make_flat('Apartment X', 'B', 'B-1');
delete from public.meters where flat_id = (select id from public.flats where flat_number = 'B-1');
select tests.authenticate_as('ba.b@test.local');
select public.add_tanker_delivery(tests.block_id('Apartment X', 'B'), date '2027-03-01', date '2027-03-05', 1, 1000, 10, 'V');
select throws_ok($$ select * from public.generate_bills(tests.block_id('Apartment X', 'B'), date '2027-03-01') $$,
  'P0001', 'MISSING_STARTING_READING', 'a flat without a starting reading blocks bill generation');

select * from finish();
rollback;
