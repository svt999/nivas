-- 017 T049: ending a tenancy ends access and keeps history.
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
select tests.create_user('nina@test.local');
select tests.make_flat('Apartment X', 'A', 'A-1', 'Olga', 'owner1@test.local', p_owner_email => 'owner1@test.local');
select tests.make_flat('Apartment X', 'A', 'A-2', 'Omar', 'owner2@test.local', p_owner_email => 'owner2@test.local');
create temp table t as select tests.make_tenancy(tests.flat_id('Apartment X', 'A', 'A-1'), 'Tara', 'tara@test.local') as t1,
  tests.make_tenancy(tests.flat_id('Apartment X', 'A', 'A-2'), 'Uma', 'uma@test.local') as t2,
  tests.flat_id('Apartment X', 'A', 'A-1') as f1;
grant select on t to authenticated;
select tests.join_tenant((select t1 from t), 'tara@test.local');
select tests.authenticate_as('ba.a@test.local');
select public.set_block_settings((select a from ctx), 1000, null, null, null, null);
select public.save_payment_details((select a from ctx), 'Assoc', 'SBI', '123456789', 'SBIN0001234', 'assoc@sbi');
select public.add_tanker_delivery((select a from ctx), date '2026-11-01', date '2026-11-05', 23, 1400, 10, 'V');
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-1'), date '2026-11-01', 15000, 'none', null, null, true);
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-2'), date '2026-11-01', 15000, 'none', null, null, true);
select * from public.generate_bills((select a from ctx), date '2026-11-01');
select tests.clear_authentication();

select tests.authenticate_as('tara@test.local');
select public.submit_payment(pg_temp.bill('A-1'), 1000, date '2026-12-01', '111111111111');
select tests.authenticate_as('ba.a@test.local');
select public.verify_payment((select payment_id from public.waiting_payments((select a from ctx))));

-- A change of owner does not end the tenancy.
select public.update_flat((select f1 from t), 'A-1', 'New Owner', 'newowner@test.local', null);
select tests.authenticate_as('tara@test.local');
select is(public.is_flat_tenant((select f1 from t)), true, 'the tenancy survives a change of owner');

select tests.authenticate_as('owner2@test.local');
select throws_ok($$ select public.end_tenancy((select t1 from t)) $$, '42501', 'NOT_ALLOWED', 'another owner cannot end it');
select public.prepare_tenant_invitation((select t2 from t));
select lives_ok($$ select public.end_tenancy((select t2 from t)) $$, 'the flat''s owner can end a tenancy');
select tests.authenticate_as('ba.a@test.local');
select is((select status from public.tenant_invitations where tenancy_id = (select t2 from t)), 'cancelled', 'the open invitation is cancelled');
select is((select unpaid_paise from public.flat_tenancy((select f1 from t))), 210000::bigint, 'the unpaid amount is shown before ending');
select lives_ok($$ select public.end_tenancy((select t1 from t)) $$, 'the admin can end one');
select throws_ok($$ select public.end_tenancy((select t1 from t)) $$, 'P0001', 'TENANCY_ENDED', 'not twice');
select throws_ok($$ select public.update_tenancy((select t1 from t), 'X', null, null, 'owner') $$, 'P0001', 'TENANCY_ENDED', 'and no changes after');
select is((select count(*)::int from public.flat_tenancy((select f1 from t))), 0, 'the flat is not rented any more');
select results_eq($$ select ended_at is not null, ended_by = auth.uid() from public.tenancies where id = (select t1 from t) $$, $$ values (true, true) $$, 'who ended it is stored');
select ok(exists (select 1 from public.audit_history(array['tenancies'], (select t1 from t)) h where h.new_values ? 'ended_at'), 'and logged');

-- ================================================================ the former tenant sees nothing
select tests.authenticate_as('tara@test.local');
select is(public.is_block_member((select a from ctx)), false, 'no longer a member of the block');
select is((select count(*)::int from public.flats), 0, 'no flats');
select is((select count(*)::int from public.bills), 0, 'no bills');
select is((select count(*)::int from public.payments), 0, 'no payments');
select is((select count(*)::int from public.my_bill_payments((select a from ctx))), 0, 'nothing on home');
select throws_ok($$ select public.submit_payment(pg_temp.bill('A-1'), 100, date '2026-12-01', '222222222222') $$, '42501', 'NOT_ALLOWED', 'cannot pay');
select throws_ok($$ select * from public.block_register((select a from ctx), date '2026-11-01', date '2026-11-01') $$, '42501', 'NOT_ALLOWED', 'no register');
select throws_ok($$ select * from public.flat_tenancy((select f1 from t)) $$, '42501', 'NOT_ALLOWED', 'no tenancy details');

-- ================================================================ history and the next tenant
select tests.clear_authentication();
select results_eq($$ select payer, tenant_name, owner_name from public.bill_payers where bill_id = pg_temp.bill('A-1') $$, $$ values ('tenant', 'Tara', 'Olga') $$, 'the bill keeps both names');
select is((select payer_name from public.payments), 'Tara', 'so does the payment');
select is((select due_paise from public.bill_party_state(pg_temp.bill('A-1'), 'tenant')), 210000::bigint, 'the unpaid part stays with the former tenant');
select tests.authenticate_as('ba.a@test.local');
select lives_ok($$ select public.change_bill_payer(pg_temp.bill('A-2'), 'owner') $$, 'the admin can move an unpaid bill to the owner');
select lives_ok($$ select public.start_tenancy((select f1 from t), 'Nina', 'nina@test.local') $$, 'a new tenant can be added');
select public.prepare_tenant_invitation((select tenancy_id from public.flat_tenancy((select f1 from t))));
select tests.authenticate_as('nina@test.local');
select is((select joined from public.claim_tenant_invitations()), 1, 'and joins');
select is((select count(*)::int from public.my_bill_payments((select a from ctx))), 0, 'without seeing the former tenant''s bill');
select is((select count(*)::int from public.bills), 0, 'or its row');
select is((select count(*)::int from public.payments), 0, 'or payments');

select * from finish();
rollback;
