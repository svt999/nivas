-- Exact tanker-cost allocation by total metered usage; only each final bill is rounded up.
-- Fixed maintenance in the fixture is ₹1,000.
begin;
select * from no_plan();

select tests.setup_fixture();
create temp table ctx as select tests.block_id('Apartment X', 'A') as a;
grant select on ctx to authenticated;
insert into public.flats (apartment_id, block_id, flat_number, owner_name)
values (tests.apartment_id('Apartment X'), (select a from ctx), 'A-1', 'One'),
       (tests.apartment_id('Apartment X'), (select a from ctx), 'A-2', 'Two'),
       (tests.apartment_id('Apartment X'), (select a from ctx), 'A-3', 'Three');
insert into public.meters (flat_id, apartment_id, block_id, digits, starting_reading)
select id, apartment_id, block_id, 6, 0 from public.flats;
create temp table f as select id, flat_number from public.flats;
grant select on f to authenticated;

-- ------------------------------------------------------------ pure rounding
select is(public.round_up_to_rupee(210020), 210100::bigint, '2,100.20 -> 2,101');
select is(public.round_up_to_rupee(199565), 199600::bigint, '1,995.65 -> 1,996');
select is(public.round_up_to_rupee(200000), 200000::bigint, '2,000.00 stays 2,000');
select is(public.round_up_to_rupee(120), 200::bigint, '1.20 -> 2');
select is(public.round_up_to_rupee(167), 200::bigint, '1.67 -> 2');
select is(public.round_up_to_rupee(-1040), -1000::bigint, '-10.40 -> -10 (towards zero)');
select is(public.round_up_to_rupee(100000.0001), 100100::bigint, 'any fraction of a paisa rounds up');

-- ------------------------------------------------------------ bill: 2,100.20 -> 2,101
-- One tanker at ₹1,100.20 for 10 KL; A-1 uses all 10,000 L: water exact 110020, + fixed 100000 = 210020.
select tests.authenticate_as('ba.a@test.local');
select public.add_tanker_delivery((select a from ctx), date '2027-03-01', date '2027-03-05', 1, 1100.20, 10, 'V');
select public.save_meter_reading((select id from f where flat_number = 'A-1'), date '2027-03-01', 10000, 'none', null, null, true);
select public.save_meter_reading((select id from f where flat_number = 'A-2'), date '2027-03-01', 0, 'none', null, null, true);
select public.save_meter_reading((select id from f where flat_number = 'A-3'), date '2027-03-01', 0, 'none', null, null, true);
select results_eq(
  $$ select flat_number, new_total_paise from public.generate_bills((select a from ctx), date '2027-03-01') where flat_number = 'A-1' $$,
  $$ values ('A-1', 210100::bigint) $$, 'bill of 2,100.20 is charged 2,101');
select is((select water_charge_exact_paise from public.bills b join f on f.id = b.flat_id where f.flat_number = 'A-1'),
  110020::numeric, 'exact water charge stored without rounding');
select is((select total_paise from public.bills b join f on f.id = b.flat_id where f.flat_number = 'A-2'),
  100000::bigint, 'zero litres: fixed only, already whole rupees');

-- ------------------------------------------------------------ formula and no intermediate rounding
-- April: ₹10,000 for 30,000 L. A-1 4,500 L -> exactly ₹1,500.00 water.
-- A-2 and A-3 split 25,500 L as 12,751 / 12,749 -> fractional paise in each share.
select public.add_tanker_delivery((select a from ctx), date '2027-04-01', date '2027-04-02', 3, 3333.33, 10, 'V');
select public.add_tanker_delivery((select a from ctx), date '2027-04-01', date '2027-04-03', 1, 0.01, 0.001, 'V');
-- totals: 3 x 333333 + 1 paisa = 1000000 paise; 30,000 + 1 = 30,001 L
select public.save_meter_reading((select id from f where flat_number = 'A-1'), date '2027-04-01', 14500, 'none', null, null, true);
select public.save_meter_reading((select id from f where flat_number = 'A-2'), date '2027-04-01', 12751, 'none', null, null, true);
select public.save_meter_reading((select id from f where flat_number = 'A-3'), date '2027-04-01', 12750, 'none', null, null, true);
select * from public.generate_bills((select a from ctx), date '2027-04-01');
select results_eq(
  $$ select f.flat_number,
            b.water_charge_exact_paise = (
              b.litres_used::numeric * b.tanker_cost_paise /
              (select sum(b2.litres_used)::numeric from public.bills b2
                where b2.block_id = b.block_id and b2.billing_month = b.billing_month)),
            b.total_paise = public.round_up_to_rupee(b.fixed_maintenance_paise + b.litres_used::numeric * b.tanker_cost_paise /
              (select sum(b2.litres_used)::numeric from public.bills b2
                where b2.block_id = b.block_id and b2.billing_month = b.billing_month)),
            b.total_paise % 100 = 0
       from public.bills b join f on f.id = b.flat_id
      where b.billing_month = date '2027-04-01' order by f.flat_number $$,
  $$ values ('A-1', true, true, true), ('A-2', true, true, true), ('A-3', true, true, true) $$,
  'each bill = ceil(fixed + litres x total cost / total litres), exact until the final step');
select ok(
  (select bool_and(total_paise = fixed_maintenance_paise + water_charge_paise) from public.bills),
  'water part as charged = total - fixed');

-- ------------------------------------------------------------ spec example: 4,500 L x ₹10,000 / 30,000 L
select is(4500::numeric * 1000000 / 30000, 150000::numeric, 'formula gives exactly ₹1,500.00');

-- ------------------------------------------------------------ tanker costs shared across total metered use
-- May: 23 x ₹1,400 = ₹32,200; delivered 230,000 L; metered usage totals 267,602 L.
select public.add_tanker_delivery((select a from ctx), date '2027-05-01', date '2027-05-02', 23, 1400, 10, 'V');
select public.save_meter_reading((select id from f where flat_number = 'A-1'), date '2027-05-01', 114500, 'none', null, null, true);
select public.save_meter_reading((select id from f where flat_number = 'A-2'), date '2027-05-01', 112751, 'none', null, null, true);
select public.save_meter_reading((select id from f where flat_number = 'A-3'), date '2027-05-01', 80352, 'none', null, null, true);
select * from public.generate_bills((select a from ctx), date '2027-05-01');
select is((select sum(litres_used)::bigint from public.bills where billing_month = date '2027-05-01'),
  267602::bigint, 'all active flat usage is the allocation denominator');
select is(round((select sum(water_charge_exact_paise) from public.bills where billing_month = date '2027-05-01'), 0),
  3220000::numeric, 'exact per-flat water shares sum to the tanker expense before final bill rounding');
select is((select tanker_litres from public.bills where billing_month = date '2027-05-01' limit 1),
  230000::bigint, 'bill snapshot still records actual tanker-delivered volume');
select is((select metered_litres from public.bills where billing_month = date '2027-05-01' limit 1),
  267602::bigint, 'bill snapshot records total metered usage used as the allocation denominator');
select is((select water_charge_exact_paise from public.bills b join f on f.id = b.flat_id
            where b.billing_month = date '2027-05-01' and f.flat_number = 'A-1'),
  100000::numeric * 3220000 / 267602, 'a flat share uses its portion of the total metered consumption');

-- A month with no metered usage cannot allocate tanker costs by usage.
select public.add_tanker_delivery((select a from ctx), date '2027-06-01', date '2027-06-02', 1, 1400, 10, 'V');
select public.save_meter_reading((select id from f where flat_number = 'A-1'), date '2027-06-01', 114500, 'none', null, null, true);
select public.save_meter_reading((select id from f where flat_number = 'A-2'), date '2027-06-01', 112751, 'none', null, null, true);
select public.save_meter_reading((select id from f where flat_number = 'A-3'), date '2027-06-01', 80352, 'none', null, null, true);
select throws_ok($$ select * from public.generate_bills((select a from ctx), date '2027-06-01') $$,
  'P0001', 'NO_METERED_USAGE', 'zero total metered usage is refused rather than dividing by zero');

select * from finish();
rollback;
