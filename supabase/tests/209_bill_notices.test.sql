-- 017 T045: a new bill of a rented flat tells the owner and the joined tenant who pays.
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
select tests.create_user('tess@test.local');
select tests.create_user('ulla@test.local');
select tests.make_flat('Apartment X', 'A', 'A-1', 'O1', p_owner_email => 'owner1@test.local');
select tests.make_flat('Apartment X', 'A', 'A-2', 'O2', p_owner_email => 'owner2@test.local');
select tests.make_flat('Apartment X', 'A', 'A-3', 'O3', p_owner_email => 'owner3@test.local');
select tests.make_flat('Apartment X', 'A', 'A-4', 'O4', p_owner_email => 'owner4@test.local');
select tests.join_tenant(tests.make_tenancy(tests.flat_id('Apartment X', 'A', 'A-1'), 'Tara', p_payer => 'tenant'), 'tara@test.local');
select tests.join_tenant(tests.make_tenancy(tests.flat_id('Apartment X', 'A', 'A-2'), 'Theo', p_payer => 'owner'), 'theo@test.local');
select tests.join_tenant(tests.make_tenancy(tests.flat_id('Apartment X', 'A', 'A-3'), 'Tess', p_payer => 'split'), 'tess@test.local');
create function pg_temp.said(p_email text) returns text language sql security definer as $$
  select string_agg(body, ' | ') from public.user_notices where user_id = tests.user_id(p_email) and kind = 'bill_ready'
$$;
select tests.authenticate_as('ba.a@test.local');
select public.set_block_settings((select a from ctx), 1000, null, null, null, null);
select public.save_payment_details((select a from ctx), 'Assoc', 'SBI', '123456789', 'SBIN0001234', 'assoc@sbi');
select public.add_tanker_delivery((select a from ctx), date '2026-11-01', date '2026-11-05', 23, 1400, 10, 'V');
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-1'), date '2026-11-01', 15000, 'none', null, null, true);
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-2'), date '2026-11-01', 15000, 'none', null, null, true);
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-3'), date '2026-11-01', 15000, 'none', null, null, true);
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-4'), date '2026-11-01', 15000, 'none', null, null, true);
select * from public.generate_bills((select a from ctx), date '2026-11-01');
select tests.clear_authentication();

select is(pg_temp.said('tara@test.local'), 'Your bill for Nov 2026 is ready. You pay ₹3100.00.', 'tenant pays all: the tenant');
select is(pg_temp.said('owner1@test.local'), 'The bill for Nov 2026 is ready: ₹3100.00. Your tenant pays it.', 'tenant pays all: the owner');
select is(pg_temp.said('owner2@test.local'), 'Your bill for Nov 2026 is ready. You pay ₹3100.00.', 'owner pays all: the owner');
select is(pg_temp.said('theo@test.local'), 'The bill for Nov 2026 is ready: ₹3100.00. The owner pays it.', 'owner pays all: the tenant');
select is(pg_temp.said('owner3@test.local'), 'Your bill for Nov 2026 is ready. You pay ₹1000.00.', 'split: the owner''s part');
select is(pg_temp.said('tess@test.local'), 'Your bill for Nov 2026 is ready. You pay ₹2100.00.', 'split: the tenant''s part, without the whole total');
select is(pg_temp.said('owner4@test.local'), null, 'nothing for a flat that is not rented');

select tests.authenticate_as('ba.a@test.local');
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-1'), date '2026-11-01', 16000, 'none', null, null, true);
select * from public.generate_bills((select a from ctx), date '2026-11-01');
select tests.clear_authentication();
select is((select count(*)::int from public.user_notices where kind = 'bill_ready'), 6, 'regenerating sends nothing more');
select tests.authenticate_as('tara@test.local');
select is((select title from public.my_notices() where kind = 'bill_ready'), 'Bill ready for A-1', 'shown with the other notices');

-- A tenant who has not joined gets nothing; the owner still does.
select tests.authenticate_as('ba.a@test.local');
select public.start_tenancy(tests.flat_id('Apartment X', 'A', 'A-4'), 'Ulla', 'ulla@test.local');
select public.add_tanker_delivery((select a from ctx), date '2026-12-01', date '2026-12-05', 23, 1400, 10, 'V');
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', x), date '2026-12-01', 17000, 'none', null, null, true) from unnest(array['A-1', 'A-2', 'A-3', 'A-4']) x;
select * from public.generate_bills((select a from ctx), date '2026-12-01');
select tests.clear_authentication();
select is(pg_temp.said('ulla@test.local'), null, 'not joined: no notice');
select ok(pg_temp.said('owner4@test.local') like '%Your tenant pays it.', 'the owner is still told');

select * from finish();
rollback;
