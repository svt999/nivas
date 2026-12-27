-- 009 T014: block accounts for owners equal the admin dashboard, minus private parts.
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
select public.add_expense((select a from ctx), date '2026-11-01', 'mops', 500, date '2026-11-10');
select public.set_starting_balance((select a from ctx), date '2026-11-01', 10000);
select public.add_adjustment((select a from ctx), date '2026-11-01', -100, 'Bank charge private reason', null);

create temp table admin_view as select public.block_month_summary((select a from ctx), date '2026-11-01') as j;
grant select on admin_view to authenticated;

select tests.authenticate_as('owner1@test.local');
create temp table o as select public.owner_block_accounts((select a from ctx), date '2026-11-01') as j;
grant select on o to authenticated;

select ok(not ((select j from o) ? 'unpaid_flats'), 'no unpaid flats list');
select ok(not ((select j from o) ? 'pending_paise'), 'no pending amount');
select ok(not ((select j from o) ? 'closed_by_email'), 'no closer email');
select ok((select j from o)::text not like '%private reason%', 'no adjustment reasons');

select is((select j from o),
          (select j - 'unpaid_flats' - 'pending_paise' - 'closed_by_email' from admin_view),
          'every shared figure equals the admin dashboard');
select is(((select j from o) ->> 'closing_paise')::bigint,
          ((select j from admin_view) ->> 'closing_paise')::bigint, 'same closing balance');
select is(((select j from o) ->> 'adjustments_paise')::bigint, -10000::bigint, 'adjustment total shown');

-- Owners cannot list adjustments (reasons) through the admin function.
select throws_ok($$ select * from public.list_adjustments((select a from ctx), date '2026-11-01') $$,
                 '42501', null, 'owner cannot list adjustments');
select throws_ok($$ select public.block_month_summary((select a from ctx), date '2026-11-01') $$,
                 '42501', null, 'owner cannot read the admin summary');

-- Closed month: owner sees the saved figures.
select tests.authenticate_as('ba.a@test.local');
select public.close_month((select a from ctx), date '2026-11-01');
select tests.authenticate_as('owner1@test.local');
select is(((public.owner_block_accounts((select a from ctx), date '2026-11-01')) ->> 'is_closed')::boolean, true,
          'closed month shown as closed');

-- Isolation.
select tests.authenticate_as('ownerb@test.local');
select throws_ok($$ select public.owner_block_accounts((select a from ctx), date '2026-11-01') $$,
                 '42501', null, 'block B owner refused');
select tests.authenticate_as('aa.y@test.local');
select throws_ok($$ select public.owner_block_accounts((select a from ctx), date '2026-11-01') $$,
                 '42501', null, 'other apartment refused');

select tests.clear_authentication();
select * from finish();
rollback;
