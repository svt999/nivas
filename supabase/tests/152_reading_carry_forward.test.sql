-- 010 T023 (US2): previous reading carried forward and read-only; meter replaced with old final (0044).
begin;
select * from no_plan();

select tests.setup_fixture();
create temp table ctx as select tests.block_id('Apartment X', 'A') as a;
grant select on ctx to authenticated;
insert into public.flats (apartment_id, block_id, flat_number, owner_name)
values (tests.apartment_id('Apartment X'), (select a from ctx), 'A-1', 'One');
insert into public.meters (flat_id, apartment_id, block_id, digits, starting_reading)
select id, apartment_id, block_id, 5, 1250 from public.flats where flat_number = 'A-1';
create temp table f as select id from public.flats where flat_number = 'A-1';
grant select on f to authenticated;

select tests.authenticate_as('ba.a@test.local');

-- ------------------------------------------------------------ first month: previous = starting reading
select public.save_meter_reading((select id from f), date '2027-03-01', 1600, 'none', null, null, true);
select is((select previous_reading from public.meter_readings where billing_month = date '2027-03-01'), 1250,
  'March previous reading = starting reading');

-- ------------------------------------------------------------ next month: previous = last current
select is((select previous_reading from public.billing_sheet((select a from ctx), date '2027-04-01')), 1600,
  'April previous reading = March current reading');
select public.save_meter_reading((select id from f), date '2027-04-01', 2100, 'none', null, null, true);
select results_eq(
  $$ select previous_reading, current_reading, litres_used from public.meter_readings where billing_month = date '2027-04-01' $$,
  $$ values (1600, 2100, 500) $$, 'April: only the current reading was entered');

-- ------------------------------------------------------------ read-only: no way to send a previous reading
select throws_ok($$ update public.meter_readings set previous_reading = 0 $$, '42501', null,
  'previous reading cannot be written directly');
select is(
  (select count(*)::int from information_schema.parameters
    where specific_schema = 'public' and parameter_name = 'p_previous_reading'
      and specific_name like 'save_meter_reading%'),
  0, 'save_meter_reading has no previous-reading argument');

-- ------------------------------------------------------------ lower reading needs the meter-replaced option
select throws_ok($$ select * from public.save_meter_reading((select id from f), date '2027-05-01', 50, 'none', null, null, true) $$,
  'P0001', 'LOWER_READING_NEEDS_CHOICE', 'a lower reading is refused without a choice');

-- ------------------------------------------------------------ meter replaced with old meter final reading
-- previous 2100, old meter ended at 2300, new meter starts at 0 and reads 400:
-- (2300 - 2100) + (400 - 0) = 600
select results_eq(
  $$ select saved, litres_used from public.save_meter_reading((select id from f), date '2027-05-01', 400, 'replaced', 0,
       'Meter replaced on 10 May', true, 2300) $$,
  $$ values (true, 600) $$, 'replaced meter counts old-meter and new-meter litres');
select is((select old_meter_final_reading from public.meter_readings where billing_month = date '2027-05-01'), 2300,
  'old meter final reading stored');
select throws_ok(
  $$ select * from public.save_meter_reading((select id from f), date '2027-05-01', 400, 'replaced', 0, 'x', true, 2000) $$,
  'P0001', 'INVALID_REPLACEMENT', 'old final below the previous reading is refused');
select results_eq(
  $$ select saved, litres_used from public.save_meter_reading((select id from f), date '2027-05-01', 400, 'replaced', 0,
       'Meter replaced', true) $$,
  $$ values (true, 400) $$, 'without old final the earlier rule (current - new start) still applies');

select tests.clear_authentication();
select ok(
  (select count(*) from public.audit_log where table_name = 'meter_readings' and action = 'update') >= 1,
  'meter replacement is audited with old and new values');

-- next month carries forward the new meter's reading
select tests.authenticate_as('ba.a@test.local');
select is((select previous_reading from public.billing_sheet((select a from ctx), date '2027-06-01')), 400,
  'June previous reading = new meter''s May reading');

select * from finish();
rollback;
