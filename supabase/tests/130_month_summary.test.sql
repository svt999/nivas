-- 008 T005, T030: month summary figures and the month-by-month report.
begin;
select * from no_plan();

select tests.setup_fixture();

create temp table ctx as select tests.block_id('Apartment X', 'A') as a;
grant select on ctx to authenticated;

select tests.make_flat('Apartment X', 'A', 'A-1', p_owner_email => 'owner1@test.local');
select tests.make_flat('Apartment X', 'A', 'A-2', p_owner_email => 'owner2@test.local');

-- November 2026: 23 tankers × ₹1,400 × 10 KL; A-1 used 15,000 L, A-2 used 5,000 L.
select tests.authenticate_as('ba.a@test.local');
select public.add_tanker_delivery((select a from ctx), date '2026-11-01', date '2026-11-05', 23, 1400, 10, 'Vendor');
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-1'), date '2026-11-01', 15000, 'none', null, null, true);
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-2'), date '2026-11-01', 5000, 'none', null, null, true);
select * from public.generate_bills((select a from ctx), date '2026-11-01');
select public.add_expense((select a from ctx), date '2026-11-01', 'mops', 500, date '2026-11-10');
select public.save_payment_details((select a from ctx), 'Assoc', 'SBI', '123456789', 'SBIN0001234', 'assoc@sbi');

create temp table bill as
  select b.id, f.flat_number, b.total_paise from public.bills b join public.flats f on f.id = b.flat_id;
grant select on bill to authenticated;

-- A-2 pays in full by cash; A-1 pays ₹1,000 by UPI, verified.
select public.record_cash_payment((select id from bill where flat_number = 'A-2'),
  (select total_paise from bill where flat_number = 'A-2') / 100.0, date '2026-11-20');
select tests.authenticate_as('owner1@test.local');
select public.submit_payment((select id from bill where flat_number = 'A-1'), 1000, date '2026-11-21', '123456789012');
select tests.authenticate_as('ba.a@test.local');
select public.verify_payment((select id from public.payments where status = 'waiting'));

create temp table s as select public.block_month_summary((select a from ctx), date '2026-11-01') as j;
grant select on s to authenticated;

select is(((select j from s) ->> 'billed_paise')::bigint, (select sum(total_paise) from bill)::bigint, 'billed = sum of bill totals');
select is(((select j from s) ->> 'collected_paise')::bigint,
  100000 + (select total_paise from bill where flat_number = 'A-2'), 'collected = verified UPI + cash in the month');
select is(((select j from s) ->> 'pending_paise')::bigint,
  (select total_paise from bill where flat_number = 'A-1') - 100000, 'pending = what A-1 still owes');
select is(jsonb_array_length((select j from s) -> 'unpaid_flats'), 1, 'one unpaid flat');
select is((select j from s) -> 'unpaid_flats' -> 0 ->> 'flat_number', 'A-1', 'A-1 is listed');

select is(((select j from s) ->> 'tanker_count')::bigint, 23::bigint, '23 tankers');
select is(((select j from s) ->> 'avg_rate_paise')::bigint, 140000::bigint, 'average rate ₹1,400');
select is(((select j from s) ->> 'cost_per_kl_paise')::bigint, 14000::bigint, 'cost per KL ₹140');
select is(((select j from s) ->> 'spent_paise')::bigint, 3220000::bigint + 50000, 'spent = tankers + expenses');
select is((select (e ->> 'total_paise')::bigint from jsonb_array_elements((select j from s) -> 'spent_by_category') e
            where e ->> 'category' = 'tankers'), 3220000::bigint, 'tankers is its own category');
select is((select (e ->> 'total_paise')::bigint from jsonb_array_elements((select j from s) -> 'spent_by_category') e
            where e ->> 'category' = 'mops'), 50000::bigint, 'mops category');

select is(((select j from s) ->> 'delivered_litres')::bigint, 230000::bigint, 'delivered 230 KL');
select is(((select j from s) ->> 'used_litres')::bigint, 20000::bigint, 'used 20 KL');
select is(((select j from s) ->> 'water_difference_litres')::bigint, 210000::bigint, 'difference 210 KL');
select is(((select j from s) ->> 'water_difference_pct')::numeric, 91.3, 'difference 91.3%');
select is((select j from s) ->> 'opening_paise', null, 'no starting balance → opening not set');
select is(((select j from s) ->> 'balance_started')::boolean, false, 'balance not started');

-- Empty month: no tankers → averages null, not zero.
select is(public.block_month_summary((select a from ctx), date '2026-10-01') ->> 'avg_rate_paise', null,
  'no tankers → no average rate');

-- Overpayment never makes pending negative.
select public.record_cash_payment((select id from bill where flat_number = 'A-1'),
  (select total_paise from bill where flat_number = 'A-1') / 100.0, date '2026-11-22');
select is((public.block_month_summary((select a from ctx), date '2026-11-01') ->> 'pending_paise')::bigint, 0::bigint,
  'overpaid flat owes 0');

-- ================================================================ report
select is((select count(*)::int from public.block_month_report((select a from ctx), date '2026-10-01', date '2026-12-01')), 3,
  'one row per month');
select is((select billed_paise from public.block_month_report((select a from ctx), date '2026-10-01', date '2026-12-01')
            where month = date '2026-11-01'), (select sum(total_paise) from bill)::bigint, 'report row matches the summary');
select is((select bool_and(not can_export) from public.block_month_report((select a from ctx), date '2026-10-01', date '2026-12-01')),
  true, 'free plan cannot export');
select throws_ok($$ select * from public.block_month_report((select a from ctx), date '2026-12-01', date '2026-10-01') $$,
  'P0001', 'INVALID_MONTH', 'from after to refused');
select throws_ok($$ select * from public.block_month_report((select a from ctx), date '2020-01-01', date '2026-12-01') $$,
  'P0001', 'INVALID_MONTH', 'more than 60 months refused');

select tests.clear_authentication();
update public.apartments set plan = 'paid' where name = 'Apartment X';
select tests.authenticate_as('ba.a@test.local');
select is((select bool_and(can_export) from public.block_month_report((select a from ctx), date '2026-10-01', date '2026-12-01')),
  true, 'paid plan can export');

select tests.authenticate_as('owner1@test.local');
select throws_ok($$ select * from public.block_month_report((select a from ctx), date '2026-10-01', date '2026-12-01') $$,
  '42501', null, 'owner cannot read the report');

select * from finish();
rollback;
