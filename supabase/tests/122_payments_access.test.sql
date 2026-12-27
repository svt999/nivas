-- 007 T006, T016: who can read and change payment details and payments (cross-flat, cross-block,
-- cross-apartment, super admin) and that direct table writes are refused.
begin;
select * from no_plan();

select tests.setup_fixture();

create temp table ctx as
  select tests.block_id('Apartment X', 'A') as a, tests.block_id('Apartment X', 'B') as b,
         tests.block_id('Apartment Y', 'Main') as y, tests.apartment_id('Apartment X') as apt;
grant select on ctx to authenticated;

select tests.make_flat('Apartment X', 'A', 'A-1', p_owner_email => 'owner1@test.local');
select tests.make_flat('Apartment X', 'A', 'A-2', p_owner_email => 'owner2@test.local');
select tests.make_flat('Apartment X', 'B', 'B-1', p_owner_email => 'owner3@test.local');

select tests.authenticate_as('ba.a@test.local');
select public.save_payment_details((select a from ctx), 'Assoc', 'SBI', '123456789', 'SBIN0001234', 'assoc@sbi');
select public.add_tanker_delivery((select a from ctx), date '2026-11-01', date '2026-11-05', 2, 1400, 10, 'Vendor');
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-1'), date '2026-11-01', 1000, 'none', null, null, true);
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-2'), date '2026-11-01', 1000, 'none', null, null, true);
select * from public.generate_bills((select a from ctx), date '2026-11-01');

select tests.authenticate_as('owner1@test.local');
select public.submit_payment(
  (select b.id from public.bills b where b.flat_id = tests.flat_id('Apartment X', 'A', 'A-1')),
  100, date '2026-12-01', '111111111111');

-- ================================================================ payment details
select tests.authenticate_as('owner2@test.local');
select is((select count(*)::int from public.block_payment_details), 1, 'owner in the block reads the details');
select throws_ok($$ select public.save_payment_details((select a from ctx), 'X', 'Y', '123456789', 'SBIN0001234', 'x@y') $$,
  '42501', null, 'owner cannot change the details');
select throws_ok(
  format($$ insert into public.block_payment_details (block_id, apartment_id, account_name, bank_name, account_number, ifsc, upi_id)
            values (%L, %L, 'X', 'Y', '123456789', 'SBIN0001234', 'x@y') $$, (select b from ctx), (select apt from ctx)),
  '42501', null, 'direct insert refused');

select tests.authenticate_as('aa.x@test.local');
select lives_ok($$ select public.save_payment_details((select a from ctx), 'Assoc', 'SBI', '123456789', 'SBIN0001234', 'assoc2@sbi') $$,
  'apartment admin can change a block''s details');

select tests.authenticate_as('owner3@test.local');
select is((select count(*)::int from public.block_payment_details), 0, 'owner in block B cannot read block A details');
select tests.authenticate_as('ba.b@test.local');
select is((select count(*)::int from public.block_payment_details), 0, 'block B admin cannot read block A details');
select throws_ok($$ select public.save_payment_details((select a from ctx), 'X', 'Y', '123456789', 'SBIN0001234', 'x@y') $$,
  '42501', null, 'block B admin cannot change block A details');
select tests.authenticate_as('aa.y@test.local');
select is((select count(*)::int from public.block_payment_details), 0, 'other apartment reads nothing');
select tests.authenticate_as('super@test.local');
select is((select count(*)::int from public.block_payment_details), 0, 'super admin reads nothing without a grant');
select throws_ok($$ select public.save_payment_details((select a from ctx), 'X', 'Y', '123456789', 'SBIN0001234', 'x@y') $$,
  '42501', null, 'super admin cannot change details');

-- ================================================================ payments
select tests.authenticate_as('owner1@test.local');
select is((select count(*)::int from public.payments), 1, 'owner reads their own flat''s payment');
select tests.authenticate_as('owner2@test.local');
select is((select count(*)::int from public.payments), 0, 'another flat''s owner reads nothing');
select is((select count(*)::int from public.my_bill_payments((select a from ctx))), 1, 'my_bill_payments lists only own flat');
select tests.authenticate_as('owner3@test.local');
select is((select count(*)::int from public.payments), 0, 'owner in block B reads nothing');
select tests.authenticate_as('ba.b@test.local');
select is((select count(*)::int from public.payments), 0, 'block B admin reads nothing');
select throws_ok($$ select * from public.waiting_payments((select a from ctx)) $$, '42501', null, 'block B admin cannot list block A waiting');
select throws_ok($$ select public.verify_payment((select id from public.payments limit 1)) $$, 'P0001', 'NOT_FOUND',
  'block B admin cannot even see the payment to verify');
select tests.authenticate_as('aa.y@test.local');
select is((select count(*)::int from public.payments), 0, 'other apartment reads nothing');
select tests.authenticate_as('super@test.local');
select is((select count(*)::int from public.payments), 0, 'super admin reads nothing');
select throws_ok($$ select * from public.block_payment_overview((select a from ctx), date '2026-11-01') $$, '42501', null,
  'super admin cannot read the overview');
select tests.authenticate_as('aa.x@test.local');
select is((select count(*)::int from public.payments), 1, 'apartment admin reads the block');

-- Direct writes are refused for everyone, admins included.
select tests.authenticate_as('ba.a@test.local');
select throws_ok($$ update public.payments set status = 'verified' $$, '42501', null, 'admin cannot update directly');
select throws_ok($$ delete from public.payments $$, '42501', null, 'admin cannot delete directly');
select tests.authenticate_as('owner1@test.local');
select throws_ok(
  format($$ insert into public.payments (apartment_id, block_id, flat_id, bill_id, method, amount_paise, paid_on, upi_ref, status)
            select apartment_id, block_id, flat_id, id, 'upi', 1, date '2026-12-01', '222222222222', 'verified' from public.bills $$),
  '42501', null, 'owner cannot insert a verified payment');

select * from finish();
rollback;
