-- 006 T008, T026: expense and AMC access isolation, owner read-only, super admin grant (contracts/access-matrix.md).
begin;
select * from no_plan();

select tests.setup_fixture();

insert into public.flats (apartment_id, block_id, flat_number, owner_name)
values (tests.apartment_id('Apartment X'), tests.block_id('Apartment X', 'A'), 'A-1', 'Owner One');
select tests.make_membership('owner1@test.local', 'owner', 'Apartment X', 'A',
  (select id from public.flats where flat_number = 'A-1'));

create temp table ctx as
  select tests.block_id('Apartment X', 'A') as a, tests.apartment_id('Apartment X') as apt;
grant select on ctx to authenticated;

select tests.authenticate_as('ba.a@test.local');
select public.add_expense((select a from ctx), date '2026-12-01', 'mops', 100, date '2026-12-05');
select public.mark_amc_paid(
  public.add_amc((select a from ctx), 'lift', 'ABC', date '2027-01-01', date '2027-12-31', 36000), date '2026-12-20');
select tests.clear_authentication();
create temp table ids as
  select (select id from public.expenses limit 1) as e, (select id from public.amc_contracts limit 1) as m;
grant select on ids to authenticated;

-- ---------------------------------------------------------------- readers
select tests.authenticate_as('aa.x@test.local');
select is((select count(*)::int from public.expenses), 1, 'apartment admin reads expenses');
select lives_ok($$ select public.add_expense((select a from ctx), date '2026-12-01', 'phenyl', 50, date '2026-12-06') $$,
  'apartment admin can add an expense');
select lives_ok($$ select public.add_amc((select a from ctx), 'generator', 'Gen', date '2027-01-01', date '2027-12-31', 1) $$,
  'apartment admin can add a contract');

select tests.authenticate_as('owner1@test.local');
select is((select count(*)::int from public.expenses), 2, 'owner reads the block''s expenses');
select is((select count(*)::int from public.amc_contracts), 2, 'owner reads the block''s contracts');
select is((select count(*)::int from public.list_amc_contracts((select a from ctx))), 2, 'owner reads contract status');
select is((select distinct month_total_paise from public.block_month_spending_totals((select a from ctx), date '2026-12-01')),
  3615000::bigint, 'owner reads month spending');

-- ---------------------------------------------------------------- owner cannot write
select throws_ok($$ select public.add_expense((select a from ctx), date '2026-12-01', 'mops', 1, date '2026-12-07') $$,
  '42501', 'NOT_ALLOWED', 'owner cannot add an expense');
select throws_ok(format($$ select public.update_expense(%L, date '2026-12-01', 'mops', 1, date '2026-12-07') $$, (select e from ids)),
  '42501', 'NOT_ALLOWED', 'owner cannot edit an expense');
select throws_ok(format($$ select public.delete_expense(%L) $$, (select e from ids)),
  '42501', 'NOT_ALLOWED', 'owner cannot delete an expense');
select throws_ok($$ select public.add_amc((select a from ctx), 'lift', 'V', date '2027-01-01', date '2027-12-31', 1) $$,
  '42501', 'NOT_ALLOWED', 'owner cannot add a contract');
select throws_ok(format($$ select public.mark_amc_unpaid(%L) $$, (select m from ids)),
  '42501', 'NOT_ALLOWED', 'owner cannot mark unpaid');
select throws_ok(format($$ select public.update_amc_dates(%L, date '2027-01-02', date '2027-12-31', null) $$, (select m from ids)),
  '42501', 'NOT_ALLOWED', 'owner cannot correct dates');
select throws_ok(format($$ select public.delete_amc(%L) $$, (select m from ids)),
  '42501', 'NOT_ALLOWED', 'owner cannot delete a contract');
select throws_ok(format($$ insert into public.expenses (apartment_id, block_id, category, amount_paise, expense_date)
  values (%L, %L, 'mops', 1, date '2026-12-07') $$, (select apt from ctx), (select a from ctx)),
  '42501', null, 'owner direct insert refused by RLS');
select is((with u as (update public.expenses set amount_paise = 1 returning 1) select count(*)::int from u), 0,
  'owner direct expense update changes nothing');
select is((with u as (update public.amc_contracts set paid_on = null returning 1) select count(*)::int from u), 0,
  'owner direct contract update changes nothing');
select throws_ok($$ select * from public.spending_history((select a from ctx)) $$, '42501', 'NOT_ALLOWED',
  'owner cannot read history');
select is((select count(*)::int from public.amc_reminders((select a from ctx), date '2027-12-10')), 0,
  'owner gets no AMC reminders');

-- ---------------------------------------------------------------- cross-block, same apartment
select tests.authenticate_as('ba.b@test.local');
select is((select count(*)::int from public.expenses), 0, 'admin of block B reads no block A expenses');
select is((select count(*)::int from public.amc_contracts), 0, 'admin of block B reads no block A contracts');
select is((select distinct month_total_paise from public.block_month_spending_totals((select a from ctx), date '2026-12-01')),
  0::bigint, 'admin of block B sees zero spending for block A');
select throws_ok($$ select public.add_expense((select a from ctx), date '2026-12-01', 'mops', 1, date '2026-12-07') $$,
  '42501', 'NOT_ALLOWED', 'admin of block B cannot add to block A');
select throws_ok(format($$ select public.update_expense(%L, date '2026-12-01', 'mops', 1, date '2026-12-07') $$, (select e from ids)),
  'P0001', 'NOT_FOUND', 'admin of block B cannot see or edit a block A expense');
select throws_ok(format($$ select public.mark_amc_unpaid(%L) $$, (select m from ids)),
  'P0001', 'NOT_FOUND', 'admin of block B cannot touch a block A contract');
select throws_ok(format($$ select public.update_amc_dates(%L, date '2027-01-02', date '2027-12-31', null) $$, (select m from ids)),
  '42501', 'NOT_ALLOWED', 'admin of block B cannot correct block A dates');
select is((select count(*)::int from public.amc_reminders((select a from ctx), date '2027-12-10')), 0,
  'admin of block B gets no block A reminders');

-- ---------------------------------------------------------------- cross-apartment
select tests.authenticate_as('aa.y@test.local');
select is((select count(*)::int from public.expenses), 0, 'another apartment''s admin reads no expenses');
select is((select count(*)::int from public.amc_contracts), 0, 'another apartment''s admin reads no contracts');
select throws_ok($$ select public.add_amc((select a from ctx), 'lift', 'V', date '2027-01-01', date '2027-12-31', 1) $$,
  '42501', 'NOT_ALLOWED', 'another apartment''s admin cannot add a contract');
select tests.authenticate_as('outsider@test.local');
select is((select count(*)::int from public.expenses), 0, 'user without memberships reads nothing');

-- ---------------------------------------------------------------- mismatched ids refused
select tests.authenticate_as('ba.a@test.local');
select throws_ok(format($$ insert into public.expenses (apartment_id, block_id, category, amount_paise, expense_date)
  values (%L, %L, 'mops', 1, date '2026-12-07') $$, tests.apartment_id('Apartment Y'), (select a from ctx)),
  '23503', null, 'apartment id that does not match the block is refused');

-- ---------------------------------------------------------------- super admin
select tests.authenticate_as('super@test.local');
select is((select count(*)::int from public.expenses), 0, 'super admin reads no expenses directly');
select is((select count(*)::int from public.amc_contracts), 0, 'super admin reads no contracts directly');
select throws_ok(format($$ select public.update_amc_dates(%L, date '2027-01-02', date '2027-12-31', date '2026-12-20') $$, (select m from ids)),
  '42501', 'NOT_ALLOWED', 'no grant: super admin cannot correct dates');
select throws_ok($$ select * from public.support_read_block_spending((select a from ctx), date '2026-12-01') $$,
  '42501', 'NOT_ALLOWED', 'no grant: support spending read refused');
select throws_ok($$ select * from public.support_list_amc_contracts((select a from ctx)) $$,
  '42501', 'NOT_ALLOWED', 'no grant: support contract list refused');

select tests.clear_authentication();
insert into public.support_access (apartment_id, hours, starts_at, expires_at, granted_by)
values ((select apt from ctx), 2, now(), now() + interval '2 hours', tests.user_id('aa.x@test.local'));

select tests.authenticate_as('aa.y@test.local');
select throws_ok(format($$ select public.update_amc_dates(%L, date '2027-01-02', date '2027-12-31', date '2026-12-20') $$, (select m from ids)),
  '42501', 'NOT_ALLOWED', 'non-super-admin cannot use another apartment''s grant');

select tests.authenticate_as('super@test.local');
select lives_ok(format($$ select public.update_amc_dates(%L, date '2027-01-02', date '2027-12-31', date '2026-12-20') $$, (select m from ids)),
  'active grant: super admin corrects dates');
select is((select count(*)::int from public.support_list_amc_contracts((select a from ctx))), 2,
  'active grant: super admin lists contracts through the logged function');
select lives_ok($$ select * from public.support_read_block_spending((select a from ctx), date '2026-12-01') $$,
  'active grant: support spending read works');
select is((select count(*)::int from public.amc_contracts), 0, 'a grant still gives no direct table read');
select throws_ok(format($$ select public.add_expense((select a from ctx), date '2026-12-01', 'mops', 1, date '2026-12-07') $$),
  '42501', 'NOT_ALLOWED', 'a grant does not allow adding expenses');
select tests.clear_authentication();
select is((select start_date from public.amc_contracts where id = (select m from ids)), date '2027-01-02',
  'the super admin correction was saved');
select is((select a.actor_id from public.audit_log a where a.table_name = 'amc_contracts' and a.row_id = (select m from ids)
             and a.action = 'update' order by a.id desc limit 1),
  tests.user_id('super@test.local'), 'the correction is audited with the super admin as actor');
select is((select count(*)::int from public.support_access_log where event = 'used' and detail->>'action' = 'update_amc_dates'),
  1, 'the correction was logged as support access use');
select is((select count(*)::int from public.support_access_log where event = 'used' and detail->>'read' = 'block_month_spending'),
  1, 'the spending read was logged');

update public.support_access set expires_at = now() - interval '1 minute', starts_at = now() - interval '2 hours'
 where apartment_id = (select apt from ctx);
select tests.authenticate_as('super@test.local');
select throws_ok(format($$ select public.update_amc_dates(%L, date '2027-01-03', date '2027-12-31', date '2026-12-20') $$, (select m from ids)),
  '42501', 'NOT_ALLOWED', 'expired grant: super admin cannot correct dates');

-- ---------------------------------------------------------------- suspended apartment
select tests.clear_authentication();
update public.apartments set status = 'suspended', suspended_at = now() where id = (select apt from ctx);
select tests.authenticate_as('ba.a@test.local');
select is((select count(*)::int from public.expenses), 0, 'suspended apartment: expenses not readable');
select throws_ok($$ select public.add_expense((select a from ctx), date '2026-12-01', 'mops', 1, date '2026-12-08') $$,
  '42501', 'NOT_ALLOWED', 'suspended apartment: no writes');

select * from finish();
rollback;
