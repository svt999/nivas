-- 008 T006: dashboard, balance, close and adjustment data are admin-only and block-scoped.
begin;
select * from no_plan();

select tests.setup_fixture();

create temp table ctx as select tests.block_id('Apartment X', 'A') as a, tests.apartment_id('Apartment X') as apt;
grant select on ctx to authenticated;
select tests.make_flat('Apartment X', 'A', 'A-1', p_owner_email => 'owner1@test.local');

select tests.authenticate_as('ba.a@test.local');
select public.set_starting_balance((select a from ctx), date '2026-10-01', 10000);
select public.add_adjustment((select a from ctx), date '2026-11-01', 50, 'Interest');
select public.close_month((select a from ctx), date '2026-10-01');

select lives_ok($$ select public.block_month_summary((select a from ctx), date '2026-11-01') $$, 'block admin reads');
select tests.authenticate_as('aa.x@test.local');
select lives_ok($$ select public.block_month_summary((select a from ctx), date '2026-11-01') $$, 'apartment admin reads');
select is((select count(*)::int from public.month_closes), 1, 'apartment admin sees the close record');

-- Everyone else: no summary, no rows.
select tests.authenticate_as('owner1@test.local');
select throws_ok($$ select public.block_month_summary((select a from ctx), date '2026-11-01') $$, '42501', null, 'owner refused');
select is((select count(*)::int from public.balance_adjustments) + (select count(*)::int from public.month_closes)
          + (select count(*)::int from public.block_balance_starts), 0, 'owner reads no rows');

select tests.authenticate_as('ba.b@test.local');
select throws_ok($$ select public.block_month_summary((select a from ctx), date '2026-11-01') $$, '42501', null, 'block B admin refused');
select throws_ok($$ select public.close_month((select a from ctx), date '2026-11-01') $$, '42501', null, 'block B admin cannot close');
select is((select count(*)::int from public.balance_adjustments) + (select count(*)::int from public.month_closes), 0, 'block B admin reads no rows');

select tests.authenticate_as('aa.y@test.local');
select throws_ok($$ select public.block_month_summary((select a from ctx), date '2026-11-01') $$, '42501', null, 'other apartment refused');

select tests.authenticate_as('super@test.local');
select throws_ok($$ select public.block_month_summary((select a from ctx), date '2026-11-01') $$, '42501', null, 'super admin refused');
select throws_ok($$ select public.support_read_block_summary((select a from ctx), date '2026-11-01') $$, '42501', null,
  'super admin needs a support grant');
select is((select count(*)::int from public.month_closes), 0, 'super admin reads no close rows');

-- Direct writes refused even for the admin.
select tests.authenticate_as('ba.a@test.local');
select throws_ok(format($$ insert into public.balance_adjustments (apartment_id, block_id, entry_month, amount_paise, reason)
                          values (%L, %L, date '2026-12-01', 1, 'x') $$, (select apt from ctx), (select a from ctx)),
  '42501', null, 'admin cannot insert directly');
select throws_ok($$ delete from public.block_balance_starts $$, '42501', null, 'admin cannot delete the starting balance directly');

select * from finish();
rollback;
