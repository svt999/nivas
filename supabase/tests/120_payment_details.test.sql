-- 007 T005, T040: payment details validation, upsert, unchanged-save no-op, history and notices.
begin;
select * from no_plan();

select tests.setup_fixture();
select tests.set_name('ba.a@test.local', 'Asha Admin');

create temp table ctx as
  select tests.block_id('Apartment X', 'A') as a, tests.block_id('Apartment X', 'B') as b,
         tests.apartment_id('Apartment X') as apt;
grant select on ctx to authenticated;

select tests.make_flat('Apartment X', 'A', 'A-1', p_owner_email => 'owner1@test.local');

select tests.authenticate_as('ba.a@test.local');

-- ================================================================ validation
select throws_ok($$ select public.save_payment_details((select a from ctx), '  ', 'SBI', '123456789', 'SBIN0001234', 'assoc@sbi') $$,
  'P0001', 'INVALID_ACCOUNT_NAME', 'blank account name refused');
select throws_ok($$ select public.save_payment_details((select a from ctx), 'Assoc', '', '123456789', 'SBIN0001234', 'assoc@sbi') $$,
  'P0001', 'INVALID_BANK_NAME', 'blank bank refused');
select throws_ok($$ select public.save_payment_details((select a from ctx), 'Assoc', 'SBI', '12345678', 'SBIN0001234', 'assoc@sbi') $$,
  'P0001', 'INVALID_ACCOUNT_NUMBER', '8-digit account refused');
select throws_ok($$ select public.save_payment_details((select a from ctx), 'Assoc', 'SBI', '12345abc9', 'SBIN0001234', 'assoc@sbi') $$,
  'P0001', 'INVALID_ACCOUNT_NUMBER', 'letters in account refused');
select throws_ok($$ select public.save_payment_details((select a from ctx), 'Assoc', 'SBI', '123456789', 'SBIN1001234', 'assoc@sbi') $$,
  'P0001', 'INVALID_IFSC', 'IFSC without 0 in 5th place refused');
select throws_ok($$ select public.save_payment_details((select a from ctx), 'Assoc', 'SBI', '123456789', 'SBIN0001234', 'assoc') $$,
  'P0001', 'INVALID_UPI_ID', 'UPI ID without @ refused');
select throws_ok(
  format($$ select public.save_payment_details((select a from ctx), 'Assoc', 'SBI', '123456789', 'SBIN0001234', 'ab@sbi', %L) $$,
         (select apt from ctx)::text || '/' || (select b from ctx)::text || '/qr-1.png'),
  'P0001', 'INVALID_QR_PATH', 'QR in another block''s folder refused');

-- ================================================================ save and normalise
select lives_ok(
  format($$ select public.save_payment_details((select a from ctx), ' Block A Association ', 'SBI', '00123456789',
            'sbin0001234', 'Assoc.A@SBI', %L) $$, (select apt from ctx)::text || '/' || (select a from ctx)::text || '/qr-1735-ab.png'),
  'admin saves details with a QR');
select results_eq(
  $$ select account_name, account_number, ifsc, upi_id from public.block_payment_details $$,
  $$ values ('Block A Association', '00123456789', 'SBIN0001234', 'assoc.a@sbi') $$,
  'trimmed, leading zeros kept, IFSC upper case, UPI ID lower case');

create temp table t0 as select changed_at, (select count(*) from public.audit_log where table_name = 'block_payment_details') as n
  from public.block_payment_details;
grant select on t0 to authenticated;

-- Unchanged save (different case/spaces) writes nothing.
select lives_ok(
  format($$ select public.save_payment_details((select a from ctx), 'Block A Association', 'SBI', '00123456789',
            'SBIN0001234', 'assoc.a@sbi', %L) $$, (select apt from ctx)::text || '/' || (select a from ctx)::text || '/qr-1735-ab.png'),
  'unchanged save accepted');
select is((select count(*) from public.audit_log where table_name = 'block_payment_details'), (select n from t0),
  'unchanged save writes no audit row');
select is((select changed_at from public.block_payment_details), (select changed_at from t0),
  'unchanged save keeps changed_at (no new notice)');
select is((select count(*)::int from public.block_payment_details), 1, 'still one row per block');

-- ================================================================ notices
select tests.authenticate_as('owner1@test.local');
select is((select count(*)::int from public.payment_details_notice((select a from ctx))), 1, 'owner sees the notice');
select lives_ok($$ select public.ack_payment_details((select a from ctx)) $$, 'owner dismisses it');
select is((select count(*)::int from public.payment_details_notice((select a from ctx))), 0, 'notice gone after dismissing');
select is((select count(*)::int from public.payment_detail_acks), 1, 'owner sees only their own ack');

select tests.authenticate_as('ba.a@test.local');
select is((select count(*)::int from public.payment_details_notice((select a from ctx))), 0, 'admin is not notified');
-- Make the change visibly later than the owner's ack.
select tests.clear_authentication();
update public.payment_detail_acks set seen_at = now() - interval '1 minute';
select tests.authenticate_as('ba.a@test.local');
select public.save_payment_details((select a from ctx), 'Block A Association', 'SBI', '00123456789', 'SBIN0001234', 'new.a@sbi');

select tests.authenticate_as('owner1@test.local');
select is((select count(*)::int from public.payment_details_notice((select a from ctx))), 1, 'notice shown again after a new change');
select throws_ok($$ select public.ack_payment_details((select b from ctx)) $$, '42501', null,
  'cannot ack a block the owner does not belong to');

-- ================================================================ history
select tests.authenticate_as('ba.a@test.local');
select results_eq(
  $$ select actor_email, old_values ->> 'upi_id', new_values ->> 'upi_id'
       from public.payment_details_history((select a from ctx)) limit 1 $$,
  $$ values ('Asha Admin', 'assoc.a@sbi', 'new.a@sbi') $$,
  'history shows actor and old/new UPI ID');
select ok((select bool_and(not (new_values ? 'changed_at')) from public.payment_details_history((select a from ctx))),
  'bookkeeping columns hidden in history');

select tests.authenticate_as('owner1@test.local');
select throws_ok($$ select * from public.payment_details_history((select a from ctx)) $$, '42501', null,
  'owner cannot read the history');

select * from finish();
rollback;
