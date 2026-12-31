-- 017 T053: the register names the tenant of a rented flat and holds no contacts.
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

select tests.make_flat('Apartment X', 'A', 'A-1', 'Olga', 'owner1@test.local', '+919876543210', p_owner_email => 'owner1@test.local');
select tests.make_flat('Apartment X', 'A', 'A-2', 'Omar');
create temp table t as select tests.make_tenancy(tests.flat_id('Apartment X', 'A', 'A-1'), 'Tara', 'tara@test.local') as id;
grant select on t to authenticated;
select tests.authenticate_as('ba.a@test.local');
select public.set_block_settings((select a from ctx), 1000, null, null, null, null);
select public.save_payment_details((select a from ctx), 'Assoc', 'SBI', '123456789', 'SBIN0001234', 'assoc@sbi');
select public.add_tanker_delivery((select a from ctx), date '2026-11-01', date '2026-11-05', 23, 1400, 10, 'V');
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-1'), date '2026-11-01', 15000, 'none', null, null, true);
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-2'), date '2026-11-01', 15000, 'none', null, null, true);
select * from public.generate_bills((select a from ctx), date '2026-11-01');
select tests.clear_authentication();

select tests.authenticate_as('ba.a@test.local');
select results_eq($$ select flat_number, owner_name, tenant_name from public.block_register((select a from ctx), date '2026-11-01', date '2026-11-01') $$,
  $$ values ('A-1', 'Olga', 'Tara'), ('A-2', 'Omar', null) $$, 'the tenant''s name for the rented flat only');
select public.end_tenancy((select id from t));
select is((select tenant_name from public.block_register((select a from ctx), date '2026-11-01', date '2026-11-01') where flat_number = 'A-1'), 'Tara', 'a past month keeps the former tenant');
select public.start_tenancy(tests.flat_id('Apartment X', 'A', 'A-1'), 'Nina');
select public.add_tanker_delivery((select a from ctx), date '2026-12-01', date '2026-12-05', 23, 1400, 10, 'V');
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-1'), date '2026-12-01', 16000, 'none', null, null, true);
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-2'), date '2026-12-01', 16000, 'none', null, null, true);
select * from public.generate_bills((select a from ctx), date '2026-12-01');
select is((select tenant_name from public.block_register((select a from ctx), date '2026-11-01', date '2026-12-01') where flat_number = 'A-1'), 'Nina', 'a range shows the last billed month');
select is((select tenant_name from public.block_register((select a from ctx), date '2026-11-01', date '2026-11-01') where flat_number = 'A-1'), 'Tara', 'the earlier month is unchanged');
select is((select count(*)::int from public.block_register((select a from ctx), date '2026-11-01', date '2026-12-01') r
  where to_jsonb(r)::text ~ '@|\+91'), 0, 'no email or phone number in any column');
select tests.authenticate_as('owner1@test.local');
select is((select tenant_name from public.block_register((select a from ctx), date '2026-12-01', date '2026-12-01') where flat_number = 'A-1'), 'Nina', 'owners see the same names');

select * from finish();
rollback;
