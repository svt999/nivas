-- T020: tanker month summary calculations (US2; Principle VI and IX).
begin;
select * from no_plan();

select tests.setup_fixture();

create temp table ctx as select tests.block_id('Apartment X', 'A') as a, tests.block_id('Apartment X', 'B') as b;
grant select on ctx to authenticated;

-- ---------------------------------------------------------------- empty month
select tests.authenticate_as('ba.a@test.local');
select results_eq(
  $$ select * from public.tanker_month_summary((select a from ctx), date '2027-03-01') $$,
  $$ values (0::bigint, 0::bigint, 0::bigint, null::bigint, null::bigint) $$,
  'empty month: zero totals and null averages');

-- ---------------------------------------------------------------- the worked example
select public.add_tanker_delivery((select a from ctx), date '2027-03-01', date '2027-03-02', 15, 1400, 10, 'Vendor 1');
select public.add_tanker_delivery((select a from ctx), date '2027-03-01', date '2027-03-09', 8, 1200, 10, 'Vendor 2');

select results_eq(
  $$ select * from public.tanker_month_summary((select a from ctx), date '2027-03-01') $$,
  $$ values (23::bigint, 3060000::bigint, 230000::bigint, 133043::bigint, 13304::bigint) $$,
  '15 x 1400 + 8 x 1200, all 10 KL: 23 tankers, 3,060,000 paise, 230,000 L, 133,043 and 13,304 paise');

select isnt(
  (select avg_rate_paise from public.tanker_month_summary((select a from ctx), date '2027-03-01')),
  130000::bigint, 'average is not the mean of the two rates (1300)');
select is(
  (select avg_rate_paise from public.tanker_month_summary((select a from ctx), date '2027-03-01')),
  round(3060000::numeric / 23)::bigint, 'average equals total cost divided by total tankers');

-- ---------------------------------------------------------------- fractional capacity is exact
select public.add_tanker_delivery((select a from ctx), date '2027-04-01', date '2027-04-05', 3, 1000.50, 7.5, 'Small');
select results_eq(
  $$ select total_cost_paise, total_litres from public.tanker_month_summary((select a from ctx), date '2027-04-01') $$,
  $$ values (300150::bigint, 22500::bigint) $$,
  '3 x 1000.50 = 300,150 paise; 3 x 7.5 KL = 22,500 L');

-- ---------------------------------------------------------------- rounding only at the end
-- 1 tanker at 1000.01 (100001 paise) and 2 at 1000.00 (100000): total 300001 / 3 = 100000.33 -> 100000
select public.add_tanker_delivery((select a from ctx), date '2027-05-01', date '2027-05-01', 1, 1000.01, 10, 'R1');
select public.add_tanker_delivery((select a from ctx), date '2027-05-01', date '2027-05-02', 2, 1000, 10, 'R2');
select is(
  (select avg_rate_paise from public.tanker_month_summary((select a from ctx), date '2027-05-01')),
  100000::bigint, 'average rounds down at the final step (100000.33 -> 100000)');
-- 300001 / 3 = 100000.33 -> 100000 again, with three single-tanker entries
select public.add_tanker_delivery((select a from ctx), date '2027-06-01', date '2027-06-01', 1, 1000, 10, 'U1');
select public.add_tanker_delivery((select a from ctx), date '2027-06-01', date '2027-06-02', 1, 1000, 10, 'U2');
select public.add_tanker_delivery((select a from ctx), date '2027-06-01', date '2027-06-03', 1, 1000.01, 10, 'U3');
select is(
  (select avg_rate_paise from public.tanker_month_summary((select a from ctx), date '2027-06-01')),
  100000::bigint, '300001 / 3 rounds to 100000');
select public.add_tanker_delivery((select a from ctx), date '2027-07-01', date '2027-07-01', 1, 1000, 10, 'V1');
select public.add_tanker_delivery((select a from ctx), date '2027-07-01', date '2027-07-02', 1, 1000.01, 10, 'V2');
select is(
  (select avg_rate_paise from public.tanker_month_summary((select a from ctx), date '2027-07-01')),
  100001::bigint, '200001 / 2 = 100000.5 rounds up to 100001');

-- ---------------------------------------------------------------- only the selected month and block
select is(
  (select total_tankers from public.tanker_month_summary((select a from ctx), date '2027-03-01')),
  23::bigint, 'other months do not leak into March');
select tests.authenticate_as('ba.b@test.local');
select is(
  (select total_tankers from public.tanker_month_summary((select a from ctx), date '2027-03-01')),
  0::bigint, 'another block''s admin gets zero for block A (RLS applies to the summary)');

select * from finish();
rollback;
