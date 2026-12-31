-- 017 T038, T046: what a tenant and the flat's owner can see and do.
begin;
select * from no_plan();

select tests.setup_fixture();
create temp table ctx as
  select tests.block_id('Apartment X', 'A') as a, tests.block_id('Apartment X', 'B') as b,
         tests.apartment_id('Apartment X') as apt;
grant select on ctx to authenticated;
create function pg_temp.bill(p_flat text, p_month date default '2026-11-01') returns uuid language sql security definer as $$
  select b.id from public.bills b where b.flat_id = tests.flat_id('Apartment X', 'A', p_flat) and b.billing_month = p_month
$$;

select tests.create_user('tara@test.local');
select tests.create_user('theo@test.local');
select tests.make_flat('Apartment X', 'A', 'A-1', 'Olga', 'owner1@test.local', p_owner_email => 'owner1@test.local');
select tests.make_flat('Apartment X', 'A', 'A-2', 'Omar', 'owner2@test.local', p_owner_email => 'owner2@test.local');
select tests.make_flat('Apartment X', 'B', 'B-1', 'Bina', p_owner_email => 'owner3@test.local');
-- An earlier tenant's bill for October on A-1, then Tara (split) from November.
create temp table old as select tests.make_tenancy(tests.flat_id('Apartment X', 'A', 'A-1'), 'Earlier') as id;
grant select on old to authenticated;
select tests.authenticate_as('ba.a@test.local');
select public.set_block_settings((select a from ctx), 1000, null, null, null, null);
select public.add_tanker_delivery((select a from ctx), date '2026-10-01', date '2026-10-05', 23, 1400, 10, 'V');
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-1'), date '2026-10-01', 0, 'none', null, null, true);
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-2'), date '2026-10-01', 0, 'none', null, null, true);
select * from public.generate_bills((select a from ctx), date '2026-10-01');
select public.record_cash_payment(pg_temp.bill('A-1', '2026-10-01'), 500, date '2026-11-01');
select public.end_tenancy((select id from old));
select tests.clear_authentication();
select tests.join_tenant(tests.make_tenancy(tests.flat_id('Apartment X', 'A', 'A-1'), 'Tara', 'tara@test.local', 'split'), 'tara@test.local');
select tests.join_tenant(tests.make_tenancy(tests.flat_id('Apartment X', 'A', 'A-2'), 'Theo', 'theo@test.local', 'tenant'), 'theo@test.local');
select tests.authenticate_as('ba.a@test.local');
select public.set_block_settings((select a from ctx), 1000, null, null, null, null);
select public.save_payment_details((select a from ctx), 'Assoc', 'SBI', '123456789', 'SBIN0001234', 'assoc@sbi');
select public.add_tanker_delivery((select a from ctx), date '2026-11-01', date '2026-11-05', 23, 1400, 10, 'V');
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-1'), date '2026-11-01', 15000, 'none', null, null, true);
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-2'), date '2026-11-01', 15000, 'none', null, null, true);
select * from public.generate_bills((select a from ctx), date '2026-11-01');
select tests.clear_authentication();

create temp table p as
  select apt::text || '/' || a::text || '/' as dir, tests.flat_id('Apartment X', 'A', 'A-1')::text as f1, tests.flat_id('Apartment X', 'A', 'A-2')::text as f2 from ctx;
grant select on p to authenticated;

-- ================================================================ tenant: like an owner
select tests.authenticate_as('tara@test.local');
select is((select count(*)::int from public.block_payment_details), 1, 'reads the payment details');
select lives_ok($$ select public.owner_block_accounts((select a from ctx), date '2026-11-01') $$, 'reads the block totals');
select is((select count(*)::int from public.block_register((select a from ctx), date '2026-11-01', date '2026-11-01')), 2, 'reads the register');
select results_eq($$ select flat_number, own_flat_id is not null from public.owner_block_bills((select a from ctx), date '2026-11-01') where is_mine $$,
  $$ values ('A-1', true) $$, 'their flat is marked as their own');
select is((select own_flat_id from public.owner_block_bills((select a from ctx), date '2026-10-01') where is_mine), null::uuid, 'an earlier resident''s statement cannot be opened');

-- ================================================================ tenant: split bill shows their part only
select results_eq($$ select billing_month, total_paise, due_paise, bill_total_paise, payer, party, can_pay from public.my_bill_payments((select a from ctx)) $$,
  $$ values (date '2026-11-01', 210000::bigint, 210000::bigint, null::bigint, 'split', 'tenant', true) $$, 'home shows the water part and no whole total');
select results_eq($$ select fixed_maintenance_paise, water_charge_paise, total_paise from public.my_flat_bills(date '2026-11-01') $$,
  $$ values (null::bigint, 210000::bigint, 210000::bigint) $$, 'own bill shows the water part');
select is((select count(*)::int from public.bills), 0, 'a split bill row cannot be read directly');
select is((public.my_statement((select f1::uuid from p), date '2026-11-01') -> 'bill' ->> 'total_paise')::bigint, 210000::bigint, 'the statement shows the water part');
select is(public.my_statement((select f1::uuid from p), date '2026-11-01') -> 'bill' ->> 'fixed_maintenance_paise', null, 'and no maintenance');
select is(position('310000' in public.my_statement((select f1::uuid from p), date '2026-11-01')::text), 0, 'nor the whole total anywhere for the bill');
select is((select count(*)::int from public.my_flat_bills(date '2026-10-01')), 0, 'no bill from an earlier resident');
select throws_ok($$ select public.my_statement((select f1::uuid from p), date '2026-10-01') $$, 'P0001', 'NOT_FOUND', 'nor its statement');
select throws_ok($$ select public.my_statement((select f2::uuid from p), date '2026-11-01') $$, '42501', 'NOT_ALLOWED', 'nor another flat''s');

-- ================================================================ tenant: nothing private, no changes
select is((select count(*)::int from public.flat_owner_contacts), 0, 'no owner contacts');
select is((select count(*)::int from public.tenancies), 0, 'no tenancy table');
select is((select count(*)::int from public.payments), 0, 'no earlier or other payments');
select is((select count(*)::int from public.my_payment_history((select a from ctx))), 0, 'none in the history either');
select is((select count(*)::int from public.meter_readings), 1, 'only their own reading');
select is((select count(*)::int from public.flats where block_id = (select b from ctx)), 0, 'no other block');
select throws_ok($$ select * from public.block_register((select b from ctx), date '2026-11-01', date '2026-11-01') $$, '42501', 'NOT_ALLOWED', 'no other block''s register');
select is(tests.rows_affected($$ update public.flats set owner_name = 'X' $$), 0, 'cannot change flats');
select throws_ok($$ select public.update_flat((select f1::uuid from p), 'A-1', 'X', null, null) $$, '42501', 'NOT_ALLOWED', 'nor through the function');
select throws_ok($$ select public.change_bill_payer(pg_temp.bill('A-1'), 'owner') $$, '42501', 'NOT_ALLOWED', 'cannot change the payer');
select throws_ok($$ select public.start_tenancy((select f1::uuid from p), 'X') $$, '42501', 'NOT_ALLOWED', 'cannot manage tenancies');
select throws_ok($$ select public.save_meter_reading((select f1::uuid from p), date '2026-11-01', 15001, 'none', null, null, true) $$, '42501', null, 'cannot change readings');
select throws_ok($$ select * from public.generate_bills((select a from ctx), date '2026-11-01') $$, '42501', 'NOT_ALLOWED', 'cannot generate bills');
select throws_ok($$ select public.record_cash_payment(pg_temp.bill('A-1'), 100, date '2026-12-01', null, 'tenant') $$, '42501', 'NOT_ALLOWED', 'cannot record cash');
select throws_ok($$ select * from public.waiting_payments((select a from ctx)) $$, '42501', 'NOT_ALLOWED', 'cannot review payments');

-- ================================================================ register status
select ok((select status is not null from public.block_register((select a from ctx), date '2026-11-01', date '2026-11-01') where flat_number = 'A-1'), 'sees the status of their own flat');
select is((select status from public.block_register((select a from ctx), date '2026-11-01', date '2026-11-01') where flat_number = 'A-2'), null, 'not of another flat');
select is((select status from public.block_register((select a from ctx), date '2026-10-01', date '2026-11-01') where flat_number = 'A-1'), null, 'hidden when the range includes an earlier resident');

-- ================================================================ screenshots
select lives_ok($$ insert into storage.objects (bucket_id, name) select 'payment-screenshots', dir || f1 || '/tara.jpg' from p $$, 'uploads for their flat');
select throws_ok($$ insert into storage.objects (bucket_id, name) select 'payment-screenshots', dir || f2 || '/x.jpg' from p $$, '42501', null, 'not for another flat');
select tests.authenticate_as('owner1@test.local');
select lives_ok($$ insert into storage.objects (bucket_id, name) select 'payment-screenshots', dir || f1 || '/olga.jpg' from p $$, 'the owner uploads');
select is((select count(*)::int from storage.objects where bucket_id = 'payment-screenshots'), 2, 'the owner sees both files');
select is((select count(*)::int from storage.objects o where bucket_id = 'payment-screenshots' and public.can_remove_payment_screenshot(o.name, o.owner_id)), 1, 'but may remove only their own');
select tests.authenticate_as('tara@test.local');
select is((select count(*)::int from storage.objects where bucket_id = 'payment-screenshots'), 1, 'the tenant sees only their own file');
select tests.authenticate_as('theo@test.local');
select is((select count(*)::int from storage.objects where bucket_id = 'payment-screenshots'), 0, 'another tenant sees none');

-- ================================================================ tenant pays all
select results_eq($$ select total_paise, bill_total_paise, can_pay, payer_name from public.my_bill_payments((select a from ctx)) $$,
  $$ values (310000::bigint, 310000::bigint, true, 'Theo') $$, 'the paying tenant sees the whole bill');
select is((select count(*)::int from public.bills), 1, 'and can read it');
select public.submit_payment(pg_temp.bill('A-2'), 3100, date '2026-12-01', '111111111111', (select dir || f2 || '/theo.jpg' from p));
select is((select count(*)::int from public.my_payment_history((select a from ctx))), 1, 'their payment is in the history');

-- ================================================================ owner: read-only while rented
select tests.authenticate_as('owner2@test.local');
select results_eq($$ select total_paise, can_pay, payer, payer_name, jsonb_array_length(payments), payments -> 0 ->> 'payer_name' from public.my_bill_payments((select a from ctx)) $$,
  $$ values (310000::bigint, false, 'tenant', 'Theo', 1, 'Theo') $$, 'the owner sees the bill and the tenant''s payment, but cannot pay');
select is((select payer_name from public.my_payment_history((select a from ctx))), 'Theo', 'and who paid in the history');
select throws_ok($$ select public.submit_payment(pg_temp.bill('A-2'), 3100, date '2026-12-01', '222222222222') $$, 'P0001', 'NOT_PAYER', 'paying is refused');
select is((select count(*)::int from public.bills), 2, 'every bill of the flat stays readable');
select tests.authenticate_as('owner1@test.local');
select results_eq($$ select total_paise, bill_total_paise, party, can_pay from public.my_bill_payments((select a from ctx)) $$,
  $$ values (100000::bigint, 310000::bigint, 'owner', true) $$, 'split: the owner pays the maintenance and sees the whole');
select results_eq($$ select (s -> 'bill' ->> 'total_paise')::bigint, (s ->> 'part_paise')::bigint from public.my_statement((select f1::uuid from p), date '2026-11-01') s $$,
  $$ values (310000::bigint, 100000::bigint) $$, 'the owner''s statement has both');
select lives_ok($$ select public.my_statement((select f1::uuid from p), date '2026-10-01') $$, 'and earlier months');

select * from finish();
rollback;
