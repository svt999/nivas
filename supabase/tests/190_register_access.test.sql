-- 016 T006/T012: who sees the Maintenance Register and which columns (0060).
begin;
select * from no_plan();

select tests.setup_fixture();
create temp table ctx as select tests.block_id('Apartment X', 'A') as a, tests.block_id('Apartment X', 'B') as bb;
grant select on ctx to authenticated;
select tests.make_flat('Apartment X', 'A', 'A-1', 'Ravi Kumar', p_email => 'ravi@mail.in', p_mobile => '+919876543210', p_owner_email => 'owner1@test.local');
select tests.make_flat('Apartment X', 'A', 'A-2', 'Sita Rao', p_email => 'sita@mail.in', p_mobile => '+919123456780', p_owner_email => 'owner2@test.local');
select tests.make_flat('Apartment X', 'B', 'B-1', 'Other', p_owner_email => 'owner3@test.local');
create temp table f as select id, flat_number from public.flats;
grant select on f to authenticated;
-- March 2027: ₹1,000 for 10 KL; A-1 uses 4,000 L, A-2 6,000 L.
select tests.authenticate_as('ba.a@test.local');
select public.add_tanker_delivery((select a from ctx), date '2027-03-01', date '2027-03-05', 1, 1000, 10, 'V');
select public.save_meter_reading((select id from f where flat_number = 'A-1'), date '2027-03-01', 4000, 'none', null, null, true);
select public.save_meter_reading((select id from f where flat_number = 'A-2'), date '2027-03-01', 6000, 'none', null, null, true);
select * from public.generate_bills((select a from ctx), date '2027-03-01');
select tests.clear_authentication();
-- ------------------------------------------------------------ shape: never phone or email
select is(
  (select count(*)::int from information_schema.parameters p
     join information_schema.routines r on r.specific_name = p.specific_name
    where r.routine_schema = 'public' and r.routine_name = 'block_register'
      and p.parameter_mode = 'OUT' and p.parameter_name ~ '(mobile|phone|email|user)'),
  0, 'register returns no phone, mobile, email or user id column');

-- ------------------------------------------------------------ owner view
select tests.authenticate_as('owner1@test.local');
select results_eq(
  $$ select flat_number, owner_name, litres, status is not null, due_paise is not null
       from public.block_register((select a from ctx), date '2027-03-01', date '2027-03-01') $$,
  $$ values ('A-1', 'Ravi Kumar', 4000::bigint, true, true), ('A-2', 'Sita Rao', 6000::bigint, false, false) $$,
  'owner sees every billed flat, payment status only for their own');

-- ------------------------------------------------------------ admin views
select tests.authenticate_as('ba.a@test.local');
select is((select count(*)::int from public.block_register((select a from ctx), date '2027-03-01', date '2027-03-01') where status is null),
  0, 'block admin sees status for all flats');
select is((select min(status) from public.block_register((select a from ctx), date '2027-03-01', date '2027-03-01')),
  'unpaid', 'unpaid bills show as unpaid');
select tests.authenticate_as('aa.x@test.local');
select is((select count(*)::int from public.block_register((select a from ctx), date '2027-03-01', date '2027-03-01') where status is null),
  0, 'apartment admin sees status for all flats');

-- ------------------------------------------------------------ secretaries
select tests.clear_authentication();
select tests.make_secretary('owner2@test.local', 'Apartment X', 'A', array['payments']);
select tests.authenticate_as('owner2@test.local');
select is((select count(*)::int from public.block_register((select a from ctx), date '2027-03-01', date '2027-03-01') where status is null),
  0, 'secretary with verify payments sees status for all flats');
select tests.clear_authentication();
update public.secretary_permissions set can_payments = false, can_readings = true;
select tests.authenticate_as('owner2@test.local');
select results_eq(
  $$ select flat_number, status is not null from public.block_register((select a from ctx), date '2027-03-01', date '2027-03-01') $$,
  $$ values ('A-1', false), ('A-2', true) $$,
  'secretary without verify payments sees the owner view');

-- ------------------------------------------------------------ refused
select tests.authenticate_as('owner3@test.local');
select throws_ok($$ select * from public.block_register((select a from ctx), date '2027-03-01', date '2027-03-01') $$,
  '42501', null, 'member of another block is refused');
select tests.authenticate_as('outsider@test.local');
select throws_ok($$ select * from public.block_register((select a from ctx), date '2027-03-01', date '2027-03-01') $$,
  '42501', null, 'outsider is refused');
select tests.authenticate_as('aa.y@test.local');
select throws_ok($$ select * from public.block_register((select a from ctx), date '2027-03-01', date '2027-03-01') $$,
  '42501', null, 'admin of another apartment is refused');
select tests.authenticate_as('super@test.local');
select throws_ok($$ select * from public.block_register((select a from ctx), date '2027-03-01', date '2027-03-01') $$,
  '42501', null, 'platform admin who is not acting is refused');
select public.start_acting(tests.apartment_id('Apartment X'));
select is((select count(*)::int from public.block_register((select a from ctx), date '2027-03-01', date '2027-03-01') where status is null),
  0, 'acting platform admin sees the admin view');

-- ------------------------------------------------------------ empty month
select tests.authenticate_as('owner1@test.local');
select is((select count(*)::int from public.block_register((select a from ctx), date '2027-04-01', date '2027-04-01')),
  0, 'month with no bills returns no rows');

select * from finish();
rollback;