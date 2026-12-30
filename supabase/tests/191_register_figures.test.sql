-- 016 T007/T018: register figures for a month and a range (0060).
begin;
select * from no_plan();

select tests.setup_fixture();
create temp table ctx as select tests.block_id('Apartment X', 'A') as a, tests.block_id('Apartment X', 'B') as bb;
grant select on ctx to authenticated;
select tests.make_flat('Apartment X', 'A', 'A-1', 'Ravi Kumar', p_email => 'ravi@mail.in', p_mobile => '+919876543210', p_owner_email => 'owner1@test.local');
select tests.make_flat('Apartment X', 'A', 'A-2', 'Sita Rao', p_email => 'sita@mail.in', p_mobile => '+919123456780', p_owner_email => 'owner2@test.local');
select tests.make_flat('Apartment X', 'B', 'B-1', 'Other', p_owner_email => 'owner3@test.local');
create temp table f as select id, flat_number from public.flats;
grant select on f to authenticated;
-- March 2027: ₹1,000 for 10 KL; A-1 uses 4,000 L, A-2 6,000 L.
select tests.authenticate_as('ba.a@test.local');
select public.add_tanker_delivery((select a from ctx), date '2027-03-01', date '2027-03-05', 1, 1000, 10, 'V');
select public.save_meter_reading((select id from f where flat_number = 'A-1'), date '2027-03-01', 4000, 'none', null, null, true);
select public.save_meter_reading((select id from f where flat_number = 'A-2'), date '2027-03-01', 6000, 'none', null, null, true);
select * from public.generate_bills((select a from ctx), date '2027-03-01');
select tests.clear_authentication();
select tests.authenticate_as('ba.a@test.local');
-- April 2027: ₹2,000 for 10 KL; A-1 uses 1,000 L (4000 -> 5000); A-2's meter is replaced.
select public.add_tanker_delivery((select a from ctx), date '2027-04-01', date '2027-04-05', 1, 2000, 10, 'V');
select public.save_meter_reading((select id from f where flat_number = 'A-1'), date '2027-04-01', 5000, 'none', null, null, true);
select public.save_meter_reading((select id from f where flat_number = 'A-2'), date '2027-04-01', 500, 'replaced', 0, 'New meter', true, 6200);
select * from public.generate_bills((select a from ctx), date '2027-04-01');

-- ------------------------------------------------------------ one month = stored bills
select results_eq(
  $$ select r.flat_number, r.previous_reading, r.current_reading, r.litres, r.water_charge_paise,
            r.fixed_maintenance_paise, r.total_paise, r.months_billed
       from public.block_register((select a from ctx), date '2027-03-01', date '2027-03-01') r $$,
  $$ select f.flat_number, m.previous_reading::bigint, m.current_reading::bigint, b.litres_used::bigint,
            b.water_charge_paise, b.fixed_maintenance_paise, b.total_paise, 1
       from public.bills b join f on f.id = b.flat_id join public.meter_readings m on m.id = b.reading_id
      where b.billing_month = date '2027-03-01' order by f.flat_number $$,
  'one month matches the stored bills and readings');

-- ------------------------------------------------------------ range: sums, first/last readings
select results_eq(
  $$ select flat_number, previous_reading, current_reading, months_billed, meter_replaced
       from public.block_register((select a from ctx), date '2027-03-01', date '2027-04-01') $$,
  $$ values ('A-1', 0::bigint, 5000::bigint, 2, false), ('A-2', 0::bigint, 500::bigint, 2, true) $$,
  'range: first previous reading, last current reading, meter replaced flagged');
select results_eq(
  $$ select r.litres, r.water_charge_paise, r.fixed_maintenance_paise, r.total_paise
       from public.block_register((select a from ctx), date '2027-03-01', date '2027-04-01') r order by r.flat_number $$,
  $$ select sum(b.litres_used)::bigint, sum(b.water_charge_paise)::bigint, sum(b.fixed_maintenance_paise)::bigint, sum(b.total_paise)::bigint
       from public.bills b join f on f.id = b.flat_id group by f.flat_number order by f.flat_number $$,
  'range: litres and amounts are sums of the monthly bills');
select is(
  (select sum(total_paise) from public.block_register((select a from ctx), date '2027-03-01', date '2027-04-01')),
  (select sum(total_paise) from public.bills where block_id = (select a from ctx)),
  'totals row equals the sum of all bills in the range');

-- ------------------------------------------------------------ period rules
select throws_ok($$ select * from public.block_register((select a from ctx), date '2027-04-01', date '2027-03-01') $$,
  'P0001', 'INVALID_PERIOD', 'end before start refused');
select throws_ok($$ select * from public.block_register((select a from ctx), date '2026-04-01', date '2027-04-01') $$,
  'P0001', 'INVALID_PERIOD', '13 months refused');
select lives_ok($$ select * from public.block_register((select a from ctx), date '2026-04-01', date '2027-03-01') $$,
  'a financial year (12 months) is allowed');
select throws_ok($$ select * from public.block_register((select a from ctx), date '2027-03-15', date '2027-03-01') $$,
  'P0001', 'INVALID_PERIOD', 'dates must be the first of a month');

select * from finish();
rollback;