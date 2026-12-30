-- 009 T008: every flat's bill for owners, with no names or contacts, isolated by block and apartment.
begin;
select * from no_plan();

select tests.setup_fixture();

create temp table ctx as select tests.block_id('Apartment X', 'A') as a;
grant select on ctx to authenticated;

select tests.make_flat('Apartment X', 'A', 'A-1', p_owner_email => 'owner1@test.local');
select tests.make_flat('Apartment X', 'A', 'A-2', p_owner_email => 'owner2@test.local');
update public.flats set owner_name = 'Secret Name' where flat_number = 'A-2';
select tests.make_flat('Apartment X', 'B', 'B-1', p_owner_email => 'owner3@test.local');

select tests.authenticate_as('ba.a@test.local');
select public.add_tanker_delivery((select a from ctx), date '2026-11-01', date '2026-11-05', 10, 1400, 10, 'Vendor');
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-1'), date '2026-11-01', 15000, 'none', null, null, true);
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-2'), date '2026-11-01', 5000, 'none', null, null, true);
select * from public.generate_bills((select a from ctx), date '2026-11-01');

-- Owner of A-1 sees both flats, own first, with own flat id only.
select tests.authenticate_as('owner1@test.local');
create temp table r as select * from public.owner_block_bills((select a from ctx), date '2026-11-01');
grant select on r to authenticated;

select is((select count(*) from r), 2::bigint, 'owner sees every billed flat');
select is((select flat_number from r limit 1), 'A-1', 'own flat first');
select is((select is_mine from r where flat_number = 'A-1'), true, 'A-1 marked as mine');
select is((select own_flat_id from r where flat_number = 'A-2'), null, 'no flat id for other flats');
select is((select own_flat_id from r where flat_number = 'A-1'),
          tests.flat_id('Apartment X', 'A', 'A-1'), 'own flat id returned');
select is((select litres_used from r where flat_number = 'A-2'), 5000, 'other flat usage visible');
-- 5,000 L x (10 tankers x Rs 1,400 / 100,000 L) = Rs 700 water + Rs 1,000 fixed. Read as the owner,
-- the bills table itself hides A-2, so compare with the known amount.
select is((select total_paise from r where flat_number = 'A-2'), 170000::bigint, 'other flat total visible');

-- Exactly the allowed columns: no names, phones, emails or payment status.
select set_eq(
  $$ select a.attname::text from pg_attribute a
      where a.attrelid = 'pg_temp.r'::regclass and a.attnum > 0 and not a.attisdropped $$,
  array['flat_number', 'is_mine', 'own_flat_id', 'litres_used', 'water_charge_paise',
        'fixed_maintenance_paise', 'total_paise'],
  'only flat number and bill figures are returned');
select is((select count(*) from r where row_to_json(r)::text like '%Secret Name%'), 0::bigint,
          'other owner name never returned');
select is((select count(*) from r where row_to_json(r)::text like '%@test.local%'), 0::bigint,
          'no emails returned');

-- The admin can use the same view.
select tests.authenticate_as('ba.a@test.local');
select is((select count(*) from public.owner_block_bills((select a from ctx), date '2026-11-01')), 2::bigint,
          'block admin sees the same list');

-- Other block, other apartment, outsider: refused.
select tests.authenticate_as('owner3@test.local');
select throws_ok($$ select * from public.owner_block_bills((select a from ctx), date '2026-11-01') $$,
                 '42501', null, 'block B owner refused');
select tests.authenticate_as('ba.b@test.local');
select throws_ok($$ select * from public.owner_block_bills((select a from ctx), date '2026-11-01') $$,
                 '42501', null, 'block B admin refused');
select tests.authenticate_as('aa.y@test.local');
select throws_ok($$ select * from public.owner_block_bills((select a from ctx), date '2026-11-01') $$,
                 '42501', null, 'other apartment admin refused');
select tests.authenticate_as('outsider@test.local');
select throws_ok($$ select * from public.owner_block_bills((select a from ctx), date '2026-11-01') $$,
                 '42501', null, 'outsider refused');

-- Owners still cannot read the bills table for other flats directly.
select tests.authenticate_as('owner1@test.local');
select is((select count(*) from public.bills), 1::bigint, 'bills table still shows only own bill');

select tests.clear_authentication();
select * from finish();
rollback;
