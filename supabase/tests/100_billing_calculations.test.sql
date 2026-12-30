-- T019, T023: litres used (rollover, replacement) and water-charge money calculations (US2, US5).
begin;
select * from no_plan();

select tests.setup_fixture();

create temp table ctx as select tests.block_id('Apartment X', 'A') as a;
grant select on ctx to authenticated;

-- Flat A-1 with a 5-digit meter starting at 0.
insert into public.flats (apartment_id, block_id, flat_number, owner_name)
values (tests.apartment_id('Apartment X'), (select a from ctx), 'A-1', 'One');
insert into public.meters (flat_id, apartment_id, block_id, digits, starting_reading)
select id, apartment_id, block_id, 5, 0 from public.flats where flat_number = 'A-1';

-- ------------------------------------------------------------ litres used: pure function
select is(public.meter_litres_used(1234, 2234, 5, 'none', null), 1000, 'plain: 2234 - 1234 = 1000');
select is(public.meter_litres_used(500, 500, 5, 'none', null), 0, 'equal readings give 0 litres');
select is(public.meter_litres_used(92500, 7500, 5, 'rollover', null), 15000, 'rollover 5 digits: 92500 -> 07500 = 15000');
select is(public.meter_litres_used(992500, 7500, 6, 'rollover', null), 15000, 'rollover 6 digits uses 1,000,000');
select is(public.meter_litres_used(9000, 600, 5, 'replaced', 100), 500, 'replaced: 600 - new start 100 = 500');
select throws_ok($$ select public.meter_litres_used(92500, 7500, 5, 'none', null) $$, 'P0001',
  'LOWER_READING_NEEDS_CHOICE', 'a lower reading without a choice is refused');
select throws_ok($$ select public.meter_litres_used(100, 200, 5, 'rollover', null) $$, 'P0001',
  'INVALID_ROLLOVER', 'rollover needs a lower reading');
select throws_ok($$ select public.meter_litres_used(9000, 600, 5, 'replaced', null) $$, 'P0001',
  'INVALID_REPLACEMENT', 'replacement needs a new starting reading');
select throws_ok($$ select public.meter_litres_used(9000, 50, 5, 'replaced', 100) $$, 'P0001',
  'INVALID_REPLACEMENT', 'current below the new start is refused');
select throws_ok($$ select public.meter_litres_used(9000, 600, 5, 'replaced', 100000) $$, 'P0001',
  'INVALID_READING', 'new start with too many digits is refused');
select throws_ok($$ select public.meter_litres_used(1, 100000, 5, 'none', null) $$, 'P0001',
  'INVALID_READING', 'reading with too many digits is refused');
select throws_ok($$ select public.meter_litres_used(1, -1, 5, 'none', null) $$, 'P0001',
  'INVALID_READING', 'negative reading is refused');

-- ------------------------------------------------------------ water charge: 23 x 1400, 10 KL
select tests.authenticate_as('ba.a@test.local');
select public.add_tanker_delivery((select a from ctx), date '2027-03-01', date '2027-03-05', 23, 1400, 10, 'V');
select results_eq(
  $$ select saved, litres_used from public.save_meter_reading(
       (select id from public.flats where flat_number = 'A-1'), date '2027-03-01', 15000, 'none', null, null, true) $$,
  $$ values (true, 15000) $$, 'reading saved: 15000 litres');
select results_eq(
  $$ select status, new_water_paise, new_total_paise from public.generate_bills((select a from ctx), date '2027-03-01') $$,
  $$ values ('new', 210000::bigint, 310000::bigint) $$,
  '23 x 1400 over 230,000 L: 15,000 L costs 2,100 rupees; plus 1,000 fixed = 3,100');
select results_eq(
  $$ select tanker_cost_paise, tanker_litres, fixed_maintenance_paise, water_charge_paise, total_paise, litres_used
       from public.bills $$,
  $$ values (3220000::bigint, 230000::bigint, 100000::bigint, 210000::bigint, 310000::bigint, 15000) $$,
  'bill stores the snapshot of tanker totals, fixed maintenance and litres');

-- ------------------------------------------------------------ 15 x 1400 + 8 x 1200, 10 KL
select public.add_tanker_delivery((select a from ctx), date '2027-04-01', date '2027-04-02', 15, 1400, 10, 'V1');
select public.add_tanker_delivery((select a from ctx), date '2027-04-01', date '2027-04-09', 8, 1200, 10, 'V2');
select public.save_meter_reading(
  (select id from public.flats where flat_number = 'A-1'), date '2027-04-01', 30000, 'none', null, null, true);
select results_eq(
  $$ select new_water_paise from public.generate_bills((select a from ctx), date '2027-04-01') $$,
  $$ values (199600::bigint) $$,
  '3,060,000 paise over 230,000 L: 15,000 L = 1,995.65 rupees; final bill rounded up to 2,996');
select is((select total_paise % 100 from public.bills where billing_month = date '2027-04-01'), 0::bigint,
  'the final bill is a whole number of rupees');

-- ------------------------------------------------------------ rounding only at the end, always up
select is(
  public.round_up_to_rupee(15000::numeric * 3060000 / 230000), 199600::bigint,
  'formula: one rounding, at the end, up');
select isnt(
  (15 * round(3060000::numeric / 230 / 100) * 100)::bigint, 199600::bigint,
  'rounding the per-KL rate to a rupee first (133) would give a different, wrong answer (1,995)');

-- ------------------------------------------------------------ refusals
select throws_ok($$ select * from public.generate_bills((select a from ctx), date '2027-05-01') $$, 'P0001',
  'NO_TANKER_ENTRIES', 'no tanker entries: generation refused');
select public.add_tanker_delivery((select a from ctx), date '2027-05-01', date '2027-05-02', 1, 1000, 10, 'V');
select throws_ok($$ select * from public.generate_bills((select a from ctx), date '2027-05-01') $$, 'P0001',
  'MISSING_READINGS', 'a flat without a reading: generation refused');

select * from finish();
rollback;
