-- 008 T012, T025: starting balance, carry-forward and adjustment entries.
begin;
select * from no_plan();

select tests.setup_fixture();
select tests.set_name('ba.a@test.local', 'Asha Admin');

create temp table ctx as select tests.block_id('Apartment X', 'A') as a;
grant select on ctx to authenticated;
select tests.make_flat('Apartment X', 'A', 'A-1', p_owner_email => 'owner1@test.local');

select tests.authenticate_as('ba.a@test.local');

-- ================================================================ starting balance
select throws_ok($$ select public.set_starting_balance((select a from ctx), date '2026-10-15', 100) $$,
  'P0001', 'INVALID_MONTH', 'start month must be a first day');
select throws_ok($$ select public.set_starting_balance((select a from ctx), date '2026-10-01', 1.005) $$,
  'P0001', 'INVALID_AMOUNT', 'three decimals refused');
select lives_ok($$ select public.set_starting_balance((select a from ctx), date '2026-10-01', -250.50) $$, 'negative allowed');
select lives_ok($$ select public.set_starting_balance((select a from ctx), date '2026-10-01', 10000) $$, 'admin sets ₹10,000');
select results_eq($$ select start_month, opening_paise from public.block_starting_balance((select a from ctx)) $$,
  $$ values (date '2026-10-01', 1000000::bigint) $$, 'stored in paise, one row');

select is(public.block_month_summary((select a from ctx), date '2026-09-01') ->> 'opening_paise', null, 'before start: not set');

-- October: ₹2,000 expense. November: ₹500 expense. December: nothing.
select public.add_expense((select a from ctx), date '2026-10-01', 'repairs', 2000, date '2026-10-05', 'pump');
select public.add_expense((select a from ctx), date '2026-11-01', 'mops', 500, date '2026-11-05');

select is((public.block_month_summary((select a from ctx), date '2026-10-01') ->> 'opening_paise')::bigint, 1000000::bigint, 'Oct opening = start');
select is((public.block_month_summary((select a from ctx), date '2026-10-01') ->> 'closing_paise')::bigint, 800000::bigint, 'Oct closing = 10,000 − 2,000');
select is((public.block_month_summary((select a from ctx), date '2026-11-01') ->> 'opening_paise')::bigint, 800000::bigint, 'Nov opening = Oct closing');
select is((public.block_month_summary((select a from ctx), date '2026-12-01') ->> 'opening_paise')::bigint, 750000::bigint, 'Dec opening = Nov closing');
select is((public.block_month_summary((select a from ctx), date '2027-01-01') ->> 'opening_paise')::bigint, 750000::bigint, 'empty month carries through');

-- ================================================================ adjustments
select throws_ok($$ select public.add_adjustment((select a from ctx), date '2026-12-01', 0, 'x') $$, 'P0001', 'INVALID_AMOUNT', 'zero refused');
select throws_ok($$ select public.add_adjustment((select a from ctx), date '2026-12-01', -500, '  ') $$, 'P0001', 'REASON_REQUIRED', 'reason required');
select throws_ok($$ select public.add_adjustment((select a from ctx), date '2026-12-01', -500, 'x', date '2026-12-01') $$,
  'P0001', 'INVALID_MONTH', 'corrected month must be earlier');
select lives_ok($$ select public.add_adjustment((select a from ctx), date '2026-12-01', -500, 'Electricity entered twice in Nov', date '2026-11-01') $$,
  'admin adds −₹500');
select is((public.block_month_summary((select a from ctx), date '2026-12-01') ->> 'adjustments_paise')::bigint, -50000::bigint, 'adjustments line');
select is((public.block_month_summary((select a from ctx), date '2026-12-01') ->> 'closing_paise')::bigint, 700000::bigint, 'closing falls by ₹500');
select is((public.block_month_summary((select a from ctx), date '2026-12-01') ->> 'spent_paise')::bigint, 0::bigint, 'spent unchanged by adjustment');
select is((public.block_month_summary((select a from ctx), date '2026-11-01') ->> 'closing_paise')::bigint, 750000::bigint, 'November unchanged');

create temp table adj as select id from public.balance_adjustments;
grant select on adj to authenticated;
select lives_ok($$ select public.update_adjustment((select id from adj), -400, 'Corrected') $$, 'admin edits');
select is((select amount_paise from public.list_adjustments((select a from ctx), date '2026-12-01')), -40000::bigint, 'edited amount');
select is((select created_by_email from public.list_adjustments((select a from ctx), date '2026-12-01')), 'Asha Admin', 'creator shown');
select ok(exists (select 1 from public.audit_log where table_name = 'balance_adjustments' and action = 'update'), 'edit audited');

select tests.authenticate_as('owner1@test.local');
select throws_ok($$ select public.add_adjustment((select a from ctx), date '2026-12-01', 10, 'x') $$, '42501', null, 'owner cannot add');
select throws_ok($$ select public.delete_adjustment((select id from adj)) $$, '42501', 'NOT_ALLOWED', 'owner cannot delete it');
select throws_ok($$ select public.set_starting_balance((select a from ctx), date '2026-10-01', 1) $$, '42501', null, 'owner cannot set balance');

select tests.authenticate_as('ba.a@test.local');
select lives_ok($$ select public.delete_adjustment((select id from adj)) $$, 'admin deletes');

select * from finish();
rollback;
