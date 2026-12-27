-- 007 T015, T028, T035: submit, verify, reject, undo, cash, status and collected totals.
begin;
select * from no_plan();

select tests.setup_fixture();

create temp table ctx as
  select tests.block_id('Apartment X', 'A') as a, tests.apartment_id('Apartment X') as apt;
grant select on ctx to authenticated;

select tests.make_flat('Apartment X', 'A', 'A-1', p_owner_email => 'owner1@test.local');
select tests.make_flat('Apartment X', 'A', 'A-2', p_owner_email => 'owner2@test.local');

-- Bills for November 2026: A-1 ₹3,100 (310000 paise), A-2 ₹1,700 (170000 paise).
select tests.authenticate_as('ba.a@test.local');
select public.add_tanker_delivery((select a from ctx), date '2026-11-01', date '2026-11-05', 23, 1400, 10, 'Vendor');
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-1'), date '2026-11-01', 15000, 'none', null, null, true);
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-2'), date '2026-11-01', 5000, 'none', null, null, true);
select * from public.generate_bills((select a from ctx), date '2026-11-01');

create temp table bill as
  select b.id, f.flat_number from public.bills b join public.flats f on f.id = b.flat_id;
grant select on bill to authenticated;

-- ================================================================ submit (owner)
select tests.authenticate_as('owner1@test.local');
select throws_ok($$ select public.submit_payment((select id from bill where flat_number = 'A-1'), 3100, date '2026-12-01', '123456789012') $$,
  'P0001', 'NO_PAYMENT_DETAILS', 'cannot report before details exist');

select tests.authenticate_as('ba.a@test.local');
select public.save_payment_details((select a from ctx), 'Assoc', 'SBI', '123456789', 'SBIN0001234', 'assoc@sbi');

select tests.authenticate_as('owner1@test.local');
select results_eq(
  $$ select flat_number, total_paise, due_paise, upi_amount, status from public.my_bill_payments((select a from ctx)) $$,
  $$ values ('A-1', 310000::bigint, 310000::bigint, '3100.00', 'unpaid') $$,
  'owner sees only their own flat, due and UPI amount text from paise');

select throws_ok($$ select public.submit_payment((select id from bill where flat_number = 'A-2'), 1700, date '2026-12-01', '123456789012') $$,
  '42501', null, 'owner cannot report for another flat');
select throws_ok($$ select public.submit_payment((select id from bill where flat_number = 'A-1'), 0, date '2026-12-01', '123456789012') $$,
  'P0001', 'INVALID_AMOUNT', 'zero amount refused');
select throws_ok($$ select public.submit_payment((select id from bill where flat_number = 'A-1'), 3100, public.today_ist() + 1, '123456789012') $$,
  'P0001', 'INVALID_PAYMENT_DATE', 'future date refused');
select throws_ok($$ select public.submit_payment((select id from bill where flat_number = 'A-1'), 3100, date '2026-12-01', '12345') $$,
  'P0001', 'INVALID_UPI_REF', 'short reference refused');
select throws_ok(
  format($$ select public.submit_payment((select id from bill where flat_number = 'A-1'), 3100, date '2026-12-01', '123456789012', %L) $$,
         (select apt from ctx)::text || '/' || (select a from ctx)::text || '/' || tests.flat_id('Apartment X', 'A', 'A-2')::text || '/s.jpg'),
  'P0001', 'INVALID_SCREENSHOT_PATH', 'screenshot in another flat''s folder refused');

select lives_ok(
  format($$ select public.submit_payment((select id from bill where flat_number = 'A-1'), 3100, date '2026-12-01', ' 123456789012 ', %L) $$,
         (select apt from ctx)::text || '/' || (select a from ctx)::text || '/' || tests.flat_id('Apartment X', 'A', 'A-1')::text || '/1735-ab.jpg'),
  'owner reports a UPI payment with a screenshot');
select results_eq($$ select status, amount_paise, upi_ref, method from public.payments $$,
  $$ values ('waiting', 310000::bigint, '123456789012', 'upi') $$, 'stored as waiting, in paise, ref trimmed');
select is((select status from public.my_bill_payments((select a from ctx))), 'waiting', 'bill shows waiting');
select throws_ok($$ select public.submit_payment((select id from bill where flat_number = 'A-1'), 3100, date '2026-12-01', '999999999999') $$,
  'P0001', 'PAYMENT_WAITING', 'second report while one is waiting refused');

select tests.authenticate_as('owner2@test.local');
select throws_ok($$ select public.submit_payment((select id from bill where flat_number = 'A-2'), 1700, date '2026-12-01', '123456789012') $$,
  'P0001', 'DUPLICATE_UPI_REF', 'same reference refused for another flat in the block');

-- ================================================================ review
select tests.authenticate_as('owner1@test.local');
create temp table p1 as select id from public.payments;
grant select on p1 to authenticated;
select throws_ok($$ select public.verify_payment((select id from p1)) $$, '42501', null, 'owner cannot verify');

select tests.authenticate_as('ba.a@test.local');
select results_eq($$ select flat_number, amount_paise, bill_total_paise from public.waiting_payments((select a from ctx)) $$,
  $$ values ('A-1', 310000::bigint, 310000::bigint) $$, 'admin sees the waiting report');
select throws_ok($$ select public.reject_payment((select id from p1), '   ') $$, 'P0001', 'REASON_REQUIRED', 'reject needs a reason');
select lives_ok($$ select public.reject_payment((select id from p1), 'Not in bank statement') $$, 'admin rejects');
select throws_ok($$ select public.verify_payment((select id from p1)) $$, 'P0001', 'INVALID_STATE', 'rejected payment cannot be verified');

select tests.authenticate_as('owner1@test.local');
select results_eq($$ select status, latest_reason from public.my_bill_payments((select a from ctx)) $$,
  $$ values ('rejected', 'Not in bank statement') $$, 'owner sees the rejection reason');
select lives_ok($$ select public.submit_payment((select id from bill where flat_number = 'A-1'), 2000, date '2026-12-02', '123456789012') $$,
  'owner resubmits; a rejected reference may be reused');

select tests.authenticate_as('ba.a@test.local');
create temp table p2 as select id from public.payments where status = 'waiting';
grant select on p2 to authenticated;
select lives_ok($$ select public.verify_payment((select id from p2)) $$, 'admin verifies');
select results_eq(
  $$ select status, verified_paise, due_paise, upi_amount from public.block_payment_overview((select a from ctx), date '2026-11-01') where flat_number = 'A-1' $$,
  $$ values ('partly_paid', 200000::bigint, 110000::bigint, '1100.00') $$, 'part payment leaves the rest due');
select is(public.block_month_collections((select a from ctx), date '2026-12-01'), 200000::bigint,
  'collected counts verified payments by payment month');
select is(public.block_month_collections((select a from ctx), date '2026-11-01'), 0::bigint,
  'bill month is not the collection month');

-- ================================================================ cash
select throws_ok($$ select public.record_cash_payment((select id from bill where flat_number = 'A-1'), 0, date '2026-12-03') $$,
  'P0001', 'INVALID_AMOUNT', 'zero cash refused');
select lives_ok($$ select public.record_cash_payment((select id from bill where flat_number = 'A-1'), 1200, date '2026-12-03', 'Paid at office') $$,
  'admin records the rest in cash (overpay allowed)');
select is((select status from public.block_payment_overview((select a from ctx), date '2026-11-01') where flat_number = 'A-1'),
  'paid', 'verified sum ≥ total → paid');
select throws_ok($$ select public.record_cash_payment((select id from bill where flat_number = 'A-1'), 10, date '2026-12-03') $$,
  'P0001', 'BILL_ALREADY_PAID', 'no cash on a paid bill');
select lives_ok($$ select public.record_cash_payment((select id from bill where flat_number = 'A-2'), 1700, date '2026-12-03') $$,
  'full cash payment');
select results_eq($$ select status, paid_by_cash from public.block_payment_overview((select a from ctx), date '2026-11-01') where flat_number = 'A-2' $$,
  $$ values ('paid', true) $$, 'shown as paid by cash');

select tests.authenticate_as('owner1@test.local');
select throws_ok($$ select public.submit_payment((select id from bill where flat_number = 'A-1'), 10, date '2026-12-04', '555555555555') $$,
  'P0001', 'BILL_ALREADY_PAID', 'owner cannot report on a paid bill');
select throws_ok($$ select public.record_cash_payment((select id from bill where flat_number = 'A-1'), 10, date '2026-12-03') $$,
  '42501', null, 'owner cannot record cash');

-- ================================================================ undo and closed month
select tests.authenticate_as('ba.a@test.local');
select throws_ok($$ select public.undo_payment_verification((select id from p2), '') $$, 'P0001', 'REASON_REQUIRED', 'undo needs a reason');
select lives_ok($$ select public.undo_payment_verification((select id from p2), 'Bounced') $$, 'admin undoes a verification');
select is((select status from public.payments where id = (select id from p2)), 'rejected', 'undone payment is rejected');

select tests.clear_authentication();
create or replace function public.month_is_closed(p_block_id uuid, p_month date)
returns boolean language sql stable set search_path = '' as $$ select p_month = date '2026-12-01' $$;
select tests.authenticate_as('ba.a@test.local');
create temp table cash as select id from public.payments where method = 'cash' and flat_id = tests.flat_id('Apartment X', 'A', 'A-2');
grant select on cash to authenticated;
select throws_ok($$ select public.undo_payment_verification((select id from cash), 'oops') $$, 'P0001', 'MONTH_CLOSED',
  'cannot undo in a closed month');
select throws_ok($$ select public.record_cash_payment((select id from bill where flat_number = 'A-1'), 10, date '2026-12-05') $$,
  'P0001', 'MONTH_CLOSED', 'cannot record cash dated in a closed month');

-- ================================================================ audit
select ok((select count(*) from public.audit_log where table_name = 'payments' and action = 'update') >= 3,
  'every review is in the audit log');

-- ================================================================ support read
select tests.authenticate_as('super@test.local');
select throws_ok($$ select public.support_read_block_collections((select a from ctx), date '2026-12-01') $$, '42501', null,
  'super admin needs a support grant');

select * from finish();
rollback;
