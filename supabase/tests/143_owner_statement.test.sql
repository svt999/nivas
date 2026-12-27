-- 009 T027: statement data for the flat's owner only; can_download follows the plan.
begin;
select * from no_plan();

select tests.setup_fixture();

create temp table ctx as select tests.block_id('Apartment X', 'A') as a;
grant select on ctx to authenticated;

select tests.make_flat('Apartment X', 'A', 'A-1', p_owner_email => 'owner1@test.local');
select tests.make_flat('Apartment X', 'A', 'A-2', p_owner_email => 'owner2@test.local');

select tests.authenticate_as('ba.a@test.local');
select public.add_tanker_delivery((select a from ctx), date '2026-11-01', date '2026-11-05', 10, 1400, 10, 'Vendor');
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-1'), date '2026-11-01', 15000, 'none', null, null, true);
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-2'), date '2026-11-01', 5000, 'none', null, null, true);
select * from public.generate_bills((select a from ctx), date '2026-11-01');
select public.save_payment_details((select a from ctx), 'Assoc', 'SBI', '123456789', 'SBIN0001234', 'assoc@sbi');

create temp table bill as
  select b.id, f.flat_number, b.total_paise from public.bills b join public.flats f on f.id = b.flat_id;
grant select on bill to authenticated;

select tests.authenticate_as('owner1@test.local');
select public.submit_payment((select id from bill where flat_number = 'A-1'), 100, date '2026-11-20', '111111111111');
select tests.authenticate_as('ba.a@test.local');
select public.verify_payment((select id from public.payments where status = 'waiting'));

select tests.authenticate_as('owner1@test.local');
create temp table st as
  select public.my_statement(tests.flat_id('Apartment X', 'A', 'A-1'), date '2026-11-01') as j;
grant select on st to authenticated;

select is((select j from st) ->> 'flat_number', 'A-1', 'flat number');
select is((select j from st) ->> 'block_name', 'A', 'block name');
select is(((select j from st) -> 'bill' ->> 'total_paise')::bigint,
          (select total_paise from bill where flat_number = 'A-1'), 'bill total');
select is(((select j from st) ->> 'verified_paise')::bigint, 10000::bigint, 'verified ₹100');
select is(((select j from st) ->> 'due_paise')::bigint,
          (select total_paise from bill where flat_number = 'A-1') - 10000, 'due = total − verified');
select is(jsonb_array_length((select j from st) -> 'payments'), 1, 'one payment listed');
select ok(not ((select j from st) -> 'accounts' ? 'unpaid_flats'), 'accounts without unpaid list');
select is(((select j from st) ->> 'can_download')::boolean, false, 'free plan cannot download');

select tests.clear_authentication();
update public.apartments set plan = 'paid' where name = 'Apartment X';
select tests.authenticate_as('owner1@test.local');
select is((public.my_statement(tests.flat_id('Apartment X', 'A', 'A-1'), date '2026-11-01') ->> 'can_download')::boolean,
          true, 'paid plan can download');

select throws_ok($$ select public.my_statement(tests.flat_id('Apartment X', 'A', 'A-2'), date '2026-11-01') $$,
                 '42501', null, 'other flat in same block refused');
select throws_ok($$ select public.my_statement(tests.flat_id('Apartment X', 'A', 'A-1'), date '2026-10-01') $$,
                 'P0001', 'NOT_FOUND', 'no bill that month');

select tests.authenticate_as('ba.a@test.local');
select throws_ok($$ select public.my_statement(tests.flat_id('Apartment X', 'A', 'A-1'), date '2026-11-01') $$,
                 '42501', null, 'admin who does not own the flat refused');
select tests.authenticate_as('aa.y@test.local');
select throws_ok($$ select public.my_statement(tests.flat_id('Apartment X', 'A', 'A-1'), date '2026-11-01') $$,
                 '42501', null, 'other apartment refused');

select tests.clear_authentication();
select * from finish();
rollback;
