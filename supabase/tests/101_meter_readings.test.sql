-- T013, T030: billing sheet, saving readings, warnings and confirmation (US1, US3).
begin;
select * from no_plan();

select tests.setup_fixture();

create temp table ctx as select tests.block_id('Apartment X', 'A') as a, tests.block_id('Apartment X', 'B') as b;
grant select on ctx to authenticated;

insert into public.flats (apartment_id, block_id, flat_number, owner_name, is_active)
values (tests.apartment_id('Apartment X'), (select a from ctx), 'A-1', 'One', true),
       (tests.apartment_id('Apartment X'), (select a from ctx), 'A-2', 'Two', true),
       (tests.apartment_id('Apartment X'), (select a from ctx), 'A-3', 'Inactive', false);
insert into public.meters (flat_id, apartment_id, block_id, digits, starting_reading)
select id, apartment_id, block_id, 5, case flat_number when 'A-1' then 1234 else 0 end from public.flats;
create temp table f as select id, flat_number from public.flats;
grant select on f to authenticated;

select tests.authenticate_as('ba.a@test.local');

-- ------------------------------------------------------------ sheet
select results_eq(
  $$ select flat_number, previous_reading, current_reading, bill_status from public.billing_sheet((select a from ctx), date '2027-03-01') $$,
  $$ values ('A-1', 1234, null::integer, 'none'), ('A-2', 0, null::integer, 'none') $$,
  'only active flats; previous reading is the meter starting reading; nothing entered yet');

-- ------------------------------------------------------------ save
select results_eq(
  $$ select saved, litres_used, warning from public.save_meter_reading((select id from f where flat_number = 'A-1'), date '2027-03-01', 2234, 'none') $$,
  $$ values (true, 1000, null::text) $$, '1234 -> 2234 saves 1000 litres');
select results_eq(
  $$ select previous_reading, current_reading, litres_used, handling from public.meter_readings $$,
  $$ values (1234, 2234, 1000, 'none') $$, 'previous reading and litres are derived by the database');
select isnt((select locked_at from public.meters where flat_id = (select id from f where flat_number = 'A-1')), null,
  'the first reading locks the meter');
select lives_ok(
  $$ select * from public.save_meter_reading((select id from f where flat_number = 'A-1'), date '2027-03-01', 2500, 'none') $$,
  'saving again for the same month updates the reading');
select is((select count(*)::int from public.meter_readings), 1, 'still one reading for the flat and month');
select is((select litres_used from public.meter_readings), 1266, 'updated to 2500 - 1234');

select throws_ok($$ select * from public.save_meter_reading((select id from f where flat_number = 'A-2'), date '2027-03-01', 100000, 'none') $$,
  'P0001', 'INVALID_READING', 'more digits than the meter shows is refused');
select throws_ok($$ select * from public.save_meter_reading((select id from f where flat_number = 'A-2'), date '2027-03-01', -5, 'none') $$,
  'P0001', 'INVALID_READING', 'negative reading is refused');
select throws_ok($$ select * from public.save_meter_reading((select id from f where flat_number = 'A-2'), date '2027-03-15', 500, 'none') $$,
  'P0001', 'INVALID_MONTH', 'month must be the first day');
select throws_ok($$ select * from public.save_meter_reading((select id from f where flat_number = 'A-3'), date '2027-03-01', 500, 'none') $$,
  'P0001', 'NOT_FOUND', 'inactive flat cannot be read');
select throws_ok(
  $$ select * from public.save_meter_reading((select id from f where flat_number = 'A-1'), date '2027-04-01', 100, 'none') $$,
  'P0001', 'LOWER_READING_NEEDS_CHOICE', 'a lower reading needs a choice');
select throws_ok(
  $$ select * from public.save_meter_reading((select id from f where flat_number = 'A-1'), date '2027-04-01', 100, 'replaced', 50, '  ') $$,
  'P0001', 'INVALID_REPLACEMENT', 'replacement needs a note');
select results_eq(
  $$ select saved, litres_used from public.save_meter_reading((select id from f where flat_number = 'A-1'), date '2027-04-01', 600, 'replaced', 100, 'New meter fitted') $$,
  $$ values (true, 500) $$, 'replacement: 600 - 100 = 500 litres');
select results_eq(
  $$ select handling, new_start_reading, note from public.meter_readings where billing_month = date '2027-04-01' $$,
  $$ values ('replaced', 100, 'New meter fitted') $$, 'replacement details are kept with the reading');
select is(public.flat_previous_reading((select id from f where flat_number = 'A-1'), date '2027-05-01'), 600,
  'after a replacement the next previous reading is that month''s current reading');
select is((select previous_reading from public.billing_sheet((select a from ctx), date '2027-05-01') where flat_number = 'A-1'), 600,
  'the sheet shows it');

-- ------------------------------------------------------------ warnings (earlier usage: 1266 and 500 litres)
select results_eq(
  $$ select saved, litres_used from public.save_meter_reading((select id from f where flat_number = 'A-1'), date '2027-05-01', 1700, 'none') $$,
  $$ values (true, 1100) $$, '1100 L is within double the usual (avg 883): saved without a warning');
select results_eq(
  $$ select saved, litres_used, warning from public.save_meter_reading((select id from f where flat_number = 'A-1'), date '2027-06-01', 6000, 'none') $$,
  $$ values (false, 4300, 'high') $$, 'more than double the usual: warning, nothing saved');
select is((select count(*)::int from public.meter_readings where billing_month = date '2027-06-01'), 0,
  'nothing is written without confirmation');
select results_eq(
  $$ select saved, litres_used, warning from public.save_meter_reading((select id from f where flat_number = 'A-1'), date '2027-06-01', 6000, 'none', null, null, true) $$,
  $$ values (true, 4300, 'high') $$, 'with confirmation it saves');
select results_eq(
  $$ select warning, warning_confirmed from public.meter_readings where billing_month = date '2027-06-01' $$,
  $$ values ('high', true) $$, 'the confirmed warning is recorded');
select results_eq(
  $$ select saved, litres_used, warning from public.save_meter_reading((select id from f where flat_number = 'A-2'), date '2027-03-01', 40, 'none') $$,
  $$ values (false, 40, 'low') $$, 'under 100 litres is a close-to-zero warning (no earlier usage, so never "high")');
select results_eq(
  $$ select saved from public.save_meter_reading((select id from f where flat_number = 'A-2'), date '2027-03-01', 400, 'none') $$,
  $$ values (true) $$, 'a normal reading for a flat with no history saves without a warning');
select results_eq(
  $$ select saved, litres_used, warning from public.save_meter_reading((select id from f where flat_number = 'A-2'), date '2027-04-01', 900, 'none') $$,
  $$ values (true, 500, null::text) $$, 'the next month, 500 L against a usual 400 L saves without a warning');

select * from finish();
rollback;
