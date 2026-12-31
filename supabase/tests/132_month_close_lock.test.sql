-- 008 T018, T019: closing rules, snapshot, and the lock on every kind of data dated in a closed month.
begin;
select * from no_plan();

select tests.setup_fixture();
select tests.set_name('ba.a@test.local', 'Asha Admin');

create temp table ctx as select tests.block_id('Apartment X', 'A') as a;
grant select on ctx to authenticated;
select tests.make_flat('Apartment X', 'A', 'A-1', p_owner_email => 'owner1@test.local');

select tests.authenticate_as('ba.a@test.local');

-- ================================================================ blockers
select throws_ok($$ select public.close_month((select a from ctx), date '2026-10-01') $$, 'P0001', 'NO_STARTING_BALANCE', 'needs a starting balance');
-- A future starting month cannot be closed yet.
select public.set_starting_balance((select a from ctx), (date_trunc('month', public.today_ist()) + interval '1 month')::date, 1);
select throws_ok($$ select public.close_month((select a from ctx), (date_trunc('month', public.today_ist()) + interval '1 month')::date) $$,
  'P0001', 'FUTURE_MONTH', 'a month that has not started is refused');

select public.set_starting_balance((select a from ctx), date '2026-10-01', 10000);
select throws_ok($$ select public.close_month((select a from ctx), date '2026-09-01') $$, 'P0001', 'BEFORE_START', 'before start refused');
select throws_ok($$ select public.close_month((select a from ctx), date '2026-11-01') $$, 'P0001', 'PREVIOUS_OPEN', 'October must close first');
select is((select blocker from public.close_month_preview((select a from ctx), date '2026-11-01')), 'PREVIOUS_OPEN', 'preview shows the blocker');

-- November data: tanker, reading, bill, expense, a waiting UPI payment.
select public.add_tanker_delivery((select a from ctx), date '2026-11-01', date '2026-11-05', 2, 1400, 10, 'Vendor');
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-1'), date '2026-11-01', 1000, 'none', null, null, true);
select * from public.generate_bills((select a from ctx), date '2026-11-01');
select public.add_expense((select a from ctx), date '2026-11-01', 'mops', 500, date '2026-11-05');
select public.save_payment_details((select a from ctx), 'Assoc', 'SBI', '123456789', 'SBIN0001234', 'assoc@sbi');
select public.record_cash_payment((select id from public.bills), 100, date '2026-11-20');
create temp table cash as select id from public.payments;
grant select on cash to authenticated;

select lives_ok($$ select public.close_month((select a from ctx), date '2026-10-01') $$, 'October closes');
select throws_ok($$ select public.close_month((select a from ctx), date '2026-10-01') $$, 'P0001', 'ALREADY_CLOSED', 'cannot close twice');

select results_eq($$ select can_close, waiting_payments, out_of_date_bills, flats_without_reading
                     from public.close_month_preview((select a from ctx), date '2026-11-01') $$,
  $$ values (true, 0, 0, 0) $$, 'November can close; no warnings');

create temp table live as select public.block_month_summary((select a from ctx), date '2026-11-01') as j;
grant select on live to authenticated;
select lives_ok($$ select public.close_month((select a from ctx), date '2026-11-01') $$, 'November closes');
select is((select snapshot ->> 'closing_paise' from public.month_closes where month = date '2026-11-01'),
  (select j ->> 'closing_paise' from live), 'snapshot holds the closing balance');
select is((public.block_month_summary((select a from ctx), date '2026-11-01') ->> 'is_closed')::boolean, true, 'summary shows closed');
select is(public.block_month_summary((select a from ctx), date '2026-11-01') ->> 'closed_by_email', 'Asha Admin', 'who closed it');
select is((public.block_month_summary((select a from ctx), date '2026-12-01') ->> 'opening_paise'),
  (select j ->> 'closing_paise' from live), 'December opens with November''s saved closing');

-- ================================================================ lock (all kinds of data dated November)
select throws_ok($$ select public.add_tanker_delivery((select a from ctx), date '2026-11-01', date '2026-11-06', 1, 1400, 10, 'V') $$,
  'P0001', 'MONTH_CLOSED', 'tanker refused');
select throws_ok($$ select public.add_expense((select a from ctx), date '2026-11-01', 'mops', 10, date '2026-11-06') $$,
  'P0001', 'MONTH_CLOSED', 'expense refused');
select throws_ok($$ select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-1'), date '2026-11-01', 1200, 'none', null, null, true) $$,
  'P0001', 'MONTH_CLOSED', 'reading refused');
select tests.clear_authentication();
select throws_ok($$ update public.bills set generated_at = now() $$,
  'P0001', 'MONTH_CLOSED', 'bills of a closed month cannot change, even directly');
select tests.authenticate_as('ba.a@test.local');
select throws_ok($$ select public.record_cash_payment((select id from public.bills), 10, date '2026-11-25') $$,
  'P0001', 'MONTH_CLOSED', 'cash dated November refused');
select throws_ok($$ select public.undo_payment_verification((select id from cash), 'oops') $$,
  'P0001', 'MONTH_CLOSED', 'undo of a November payment refused');
select throws_ok($$ select public.add_adjustment((select a from ctx), date '2026-11-01', 10, 'x') $$,
  'P0001', 'MONTH_CLOSED', 'adjustment in November refused');
select lives_ok($$ select public.add_amc((select a from ctx), 'lift', 'L', date '2026-11-01', date '2027-10-31', 100, null) $$,
  'unpaid AMC can still be added (no money in November)');
select throws_ok($$ select public.mark_amc_paid((select id from public.amc_contracts limit 1), date '2026-11-10') $$,
  'P0001', 'MONTH_CLOSED', 'AMC payment dated November refused');
select throws_ok($$ select public.set_starting_balance((select a from ctx), date '2026-10-01', 1) $$,
  'P0001', 'MONTH_CLOSED', 'starting balance locked once its month is closed');

select tests.clear_authentication();
select throws_ok($$ update public.month_closes set snapshot = '{}' $$, 'P0001', 'MONTH_CLOSED', 'close record cannot be changed');
select throws_ok($$ delete from public.month_closes $$, 'P0001', 'MONTH_CLOSED', 'close record cannot be deleted');
select tests.authenticate_as('ba.a@test.local');

-- December is still open.
select lives_ok($$ select public.add_expense((select a from ctx), date '2026-12-01', 'mops', 10, date '2026-12-02') $$, 'December expense allowed');
select lives_ok($$ select public.add_adjustment((select a from ctx), date '2026-12-01', -5, 'fix', date '2026-11-01') $$, 'December adjustment allowed');
select is((select snapshot ->> 'closing_paise' from public.month_closes where month = date '2026-11-01'),
  (select j ->> 'closing_paise' from live), 'November snapshot unchanged after December changes');

-- Owner cannot close.
select tests.authenticate_as('owner1@test.local');
select throws_ok($$ select public.close_month((select a from ctx), date '2026-12-01') $$, '42501', null, 'owner cannot close');

select * from finish();
rollback;
