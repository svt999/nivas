-- 017 T028: payments for each person's part.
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
select tests.make_flat('Apartment X', 'A', 'A-1', 'Olga', p_owner_email => 'owner1@test.local');
select tests.make_flat('Apartment X', 'A', 'A-2', 'Omar', p_owner_email => 'owner2@test.local');
select tests.make_flat('Apartment X', 'A', 'A-3', 'Oma', p_owner_email => 'owner3@test.local');
select tests.make_flat('Apartment X', 'A', 'A-4', 'Plain', p_owner_email => 'owner4@test.local');
select tests.join_tenant(tests.make_tenancy(tests.flat_id('Apartment X', 'A', 'A-1'), 'Tara', p_payer => 'split'), 'tara@test.local');
select tests.join_tenant(tests.make_tenancy(tests.flat_id('Apartment X', 'A', 'A-2'), 'Theo', p_payer => 'tenant'), 'theo@test.local');
select tests.make_tenancy(tests.flat_id('Apartment X', 'A', 'A-3'), 'Zero', p_payer => 'split');
select tests.authenticate_as('ba.a@test.local');
select public.set_block_settings((select a from ctx), 1000, null, null, null, null);
select public.save_payment_details((select a from ctx), 'Assoc', 'SBI', '123456789', 'SBIN0001234', 'assoc@sbi');
select public.add_tanker_delivery((select a from ctx), date '2026-11-01', date '2026-11-05', 23, 1400, 10, 'V');
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-1'), date '2026-11-01', 15000, 'none', null, null, true);
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-2'), date '2026-11-01', 15000, 'none', null, null, true);
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-4'), date '2026-11-01', 15000, 'none', null, null, true);
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-3'), date '2026-11-01', 0, 'none', null, null, true);
select * from public.generate_bills((select a from ctx), date '2026-11-01');
select tests.clear_authentication();

-- ================================================================ split: both parts at once
select tests.authenticate_as('tara@test.local');
select lives_ok($$ select public.submit_payment(pg_temp.bill('A-1'), 2100, date '2026-12-01', '111111111111') $$, 'the tenant pays the water part');
select throws_ok($$ select public.submit_payment(pg_temp.bill('A-1'), 2100, date '2026-12-01', '111111111112') $$, 'P0001', 'PAYMENT_WAITING', 'one waiting payment per person');
select tests.authenticate_as('owner1@test.local');
select lives_ok($$ select public.submit_payment(pg_temp.bill('A-1'), 1500, date '2026-12-01', '222222222222') $$, 'the owner''s part can wait at the same time');
select results_eq($$ select party, payer_name, amount_paise from public.payments where bill_id = pg_temp.bill('A-1') order by party $$,
  $$ values ('owner', 'Olga', 150000::bigint), ('tenant', 'Tara', 210000::bigint) $$, 'each payment keeps its person');

-- ================================================================ review
select tests.authenticate_as('ba.a@test.local');
select results_eq($$ select party, party_amount_paise from public.waiting_payments((select a from ctx)) order by party $$,
  $$ values ('owner'::text, 100000::bigint), ('tenant'::text, 210000::bigint) $$, 'each waiting payment carries the part it is for');
select results_eq($$ select party, payer_name from public.waiting_payments((select a from ctx)) order by party $$,
  $$ values ('owner', 'Olga'), ('tenant', 'Tara') $$, 'the review list names each person');
select public.verify_payment((select payment_id from public.waiting_payments((select a from ctx)) where party = 'owner'));
select tests.clear_authentication();
select is((select status from public.bill_party_state(pg_temp.bill('A-1'), 'owner')), 'paid', 'the owner has paid (₹500 too much)');
select is((select due_paise from public.bill_payment_state(pg_temp.bill('A-1'))), 210000::bigint, 'overpaying does not reduce the tenant''s part');
select is((select status from public.bill_payment_state(pg_temp.bill('A-1'))), 'waiting', 'the bill is not paid yet');
select tests.authenticate_as('ba.a@test.local');
select public.reject_payment((select payment_id from public.waiting_payments((select a from ctx))), 'Wrong amount');
select results_eq($$ select x ->> 'party', x ->> 'status', (x ->> 'due_paise')::bigint, x ->> 'name'
  from public.block_payment_overview((select a from ctx), date '2026-11-01') o, jsonb_array_elements(o.parties) x where o.flat_number = 'A-1' order by 1 $$,
  $$ values ('owner', 'paid', 0::bigint, 'Olga'), ('tenant', 'rejected', 210000::bigint, 'Tara') $$, 'the overview shows a row per part');
select is((select payer from public.block_payment_overview((select a from ctx), date '2026-11-01') where flat_number = 'A-1'), 'split', 'and the payer');
select throws_ok($$ select public.record_cash_payment(pg_temp.bill('A-1'), 2100, date '2026-12-01') $$, 'P0001', 'PARTY_REQUIRED', 'cash on a split bill needs the person');
select throws_ok($$ select public.record_cash_payment(pg_temp.bill('A-1'), 10, date '2026-12-01', null, 'owner') $$, 'P0001', 'BILL_ALREADY_PAID', 'a paid part takes no more');
select lives_ok($$ select public.record_cash_payment(pg_temp.bill('A-1'), 2100, date '2026-12-01', null, 'tenant') $$, 'cash for the tenant''s part');
select tests.clear_authentication();
select is((select status from public.bill_payment_state(pg_temp.bill('A-1'))), 'paid', 'both parts paid: the bill is paid');
select is((select payer_name from public.payments where method = 'cash'), 'Tara', 'cash keeps the person''s name');

-- ================================================================ tenant pays all
select tests.authenticate_as('owner2@test.local');
select throws_ok($$ select public.submit_payment(pg_temp.bill('A-2'), 3100, date '2026-12-01', '333333333333') $$, 'P0001', 'NOT_PAYER', 'the owner is not the payer');
select tests.authenticate_as('ba.a@test.local');
select throws_ok($$ select public.submit_payment(pg_temp.bill('A-2'), 3100, date '2026-12-01', '333333333333') $$, 'P0001', 'NOT_PAYER', 'nor is the admin');
select throws_ok($$ select public.record_cash_payment(pg_temp.bill('A-2'), 3100, date '2026-12-01', null, 'owner') $$, 'P0001', 'NOT_PAYER', 'cash cannot be put on the wrong person');
select tests.authenticate_as('tara@test.local');
select throws_ok($$ select public.submit_payment(pg_temp.bill('A-2'), 3100, date '2026-12-01', '333333333333') $$, '42501', 'NOT_ALLOWED', 'nor another flat''s tenant');
select tests.authenticate_as('theo@test.local');
select lives_ok($$ select public.submit_payment(pg_temp.bill('A-2'), 3100, date '2026-12-01', '333333333333') $$, 'the tenant pays all of it');
select tests.authenticate_as('ba.a@test.local');
select public.reject_payment((select payment_id from public.waiting_payments((select a from ctx))), 'Try again');
select public.change_bill_payer(pg_temp.bill('A-2'), 'owner');
select tests.authenticate_as('theo@test.local');
select throws_ok($$ select public.submit_payment(pg_temp.bill('A-2'), 3100, date '2026-12-01', '444444444444') $$, 'P0001', 'NOT_PAYER', 'owner pays all: the tenant cannot');
select tests.authenticate_as('owner2@test.local');
select lives_ok($$ select public.submit_payment(pg_temp.bill('A-2'), 3100, date '2026-12-01', '444444444444') $$, 'and the owner can');

-- ================================================================ no water charge
select tests.clear_authentication();
select is((select water_charge_paise from public.bills where id = pg_temp.bill('A-3')), 0::bigint, 'a flat that used no water');
select is((select due_paise from public.bill_party_state(pg_temp.bill('A-3'), 'tenant')), 0::bigint, 'the tenant owes nothing');
select tests.authenticate_as('ba.a@test.local');
select throws_ok($$ select public.record_cash_payment(pg_temp.bill('A-3'), 1, date '2026-12-01', null, 'tenant') $$, 'P0001', 'BILL_ALREADY_PAID', 'nothing to pay');
select public.record_cash_payment(pg_temp.bill('A-3'), 1000, date '2026-12-01', null, 'owner');
select tests.clear_authentication();
select tests.join_tenant((select id from public.tenancies where tenant_name = 'Zero'), 'outsider@test.local');
select tests.authenticate_as('outsider@test.local');
select throws_ok($$ select public.submit_payment(pg_temp.bill('A-3'), 1, date '2026-12-01', '555555555555') $$, 'P0001', 'BILL_ALREADY_PAID', 'the tenant cannot submit one either');
select tests.clear_authentication();
select is((select status from public.bill_payment_state(pg_temp.bill('A-3'))), 'paid', 'paid once the owner''s part is verified');

-- ================================================================ not rented: as before
select tests.authenticate_as('owner4@test.local');
select lives_ok($$ select public.submit_payment(pg_temp.bill('A-4'), 3100, date '2026-12-01', '666666666666') $$, 'an owner of a flat that is not rented pays as before');
select tests.clear_authentication();
select is((select sum(amount_paise) from public.payments where status = 'verified'), 460000::numeric, 'verified payments: 1,500 + 2,100 + 1,000');
select is((public.month_summary_live((select a from ctx), date '2026-12-01') ->> 'collected_paise')::bigint, 460000::bigint, 'the collected total still adds up verified payments');
select throws_ok($$ update public.payments set party = 'tenant' where flat_id = tests.flat_id('Apartment X', 'A', 'A-4') $$, 'P0001', 'INVALID_STATE', 'the person is fixed');
select throws_ok($$ insert into public.payments (apartment_id, block_id, flat_id, bill_id, method, amount_paise, paid_on, status, party)
  select apartment_id, block_id, flat_id, id, 'cash', 100, date '2026-12-01', 'rejected', 'tenant' from public.bills where id = pg_temp.bill('A-4') $$, 'P0001', 'NOT_PAYER', 'no payment for someone who is not a payer');

select * from finish();
rollback;
