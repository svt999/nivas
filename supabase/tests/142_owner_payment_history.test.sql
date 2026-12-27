-- 009 T021: payment history shows only the caller's own flats.
begin;
select * from no_plan();

select tests.setup_fixture();

create temp table ctx as select tests.block_id('Apartment X', 'A') as a;
grant select on ctx to authenticated;

select tests.make_flat('Apartment X', 'A', 'A-1', p_owner_email => 'owner1@test.local');
select tests.make_flat('Apartment X', 'A', 'A-2', p_owner_email => 'owner2@test.local');
select tests.make_flat('Apartment X', 'B', 'B-1', p_owner_email => 'ownerb@test.local');

select tests.authenticate_as('ba.a@test.local');
select public.add_tanker_delivery((select a from ctx), date '2026-11-01', date '2026-11-05', 10, 1400, 10, 'Vendor');
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-1'), date '2026-11-01', 15000, 'none', null, null, true);
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-2'), date '2026-11-01', 5000, 'none', null, null, true);
select * from public.generate_bills((select a from ctx), date '2026-11-01');
select public.save_payment_details((select a from ctx), 'Assoc', 'SBI', '123456789', 'SBIN0001234', 'assoc@sbi');

create temp table bill as
  select b.id, f.flat_number from public.bills b join public.flats f on f.id = b.flat_id;
grant select on bill to authenticated;

-- A-1: one rejected then one verified. A-2: cash.
select tests.authenticate_as('owner1@test.local');
select public.submit_payment((select id from bill where flat_number = 'A-1'), 100, date '2026-11-20', '111111111111');
select tests.authenticate_as('ba.a@test.local');
select public.reject_payment((select id from public.payments where status = 'waiting'), 'Not in bank statement');
select tests.authenticate_as('owner1@test.local');
select public.submit_payment((select id from bill where flat_number = 'A-1'), 100, date '2026-11-22', '222222222222');
select tests.authenticate_as('ba.a@test.local');
select public.verify_payment((select id from public.payments where status = 'waiting'));
select public.record_cash_payment((select id from bill where flat_number = 'A-2'), 50, date '2026-11-21');

select tests.authenticate_as('owner1@test.local');
create temp table h as select * from public.my_payment_history((select a from ctx));
grant select on h to authenticated;

select is((select count(*) from h), 2::bigint, 'owner sees only own two payments');
select is((select count(*) from h where flat_number <> 'A-1'), 0::bigint, 'no other flat payments');
select is((select upi_ref from h limit 1), '222222222222', 'newest first');
select is((select reason from h where status = 'rejected'), 'Not in bank statement', 'rejection reason shown');
select is((select billing_month from h limit 1), date '2026-11-01', 'bill month included');

-- Admin without a flat: no rows (not other owners' payments).
select tests.authenticate_as('ba.a@test.local');
select is((select count(*) from public.my_payment_history((select a from ctx))), 0::bigint,
          'admin without flats sees no rows here');

select tests.authenticate_as('ownerb@test.local');
select throws_ok($$ select * from public.my_payment_history((select a from ctx)) $$,
                 '42501', null, 'block B owner refused');
select tests.authenticate_as('aa.y@test.local');
select throws_ok($$ select * from public.my_payment_history((select a from ctx)) $$,
                 '42501', null, 'other apartment refused');

select tests.clear_authentication();
select * from finish();
rollback;
