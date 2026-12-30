-- platform_audit (0050): filters, IST day boundaries, keyset paging, refusal for others.
begin;
select * from no_plan();

select tests.setup_fixture();
create temp table ctx as
  select tests.apartment_id('Apartment X') as x, tests.apartment_id('Apartment Y') as y;
grant select on ctx to authenticated;

-- 31 Dec 2026 23:59 IST and 1 Jan 2027 00:00 IST straddle a day boundary.
insert into public.platform_audit_log (action, apartment_id, created_at) values
  ('view.apartment', (select x from ctx), timestamptz '2026-12-31 18:29:00+00'),
  ('view.apartment', (select x from ctx), timestamptz '2026-12-31 18:30:00+00'),
  ('view.apartment', (select y from ctx), timestamptz '2027-01-01 05:00:00+00');
insert into public.platform_audit_log (action, apartment_id, created_at)
select 'view.apartment', (select x from ctx), timestamptz '2026-06-01 06:00:00+00' from generate_series(1, 60);

select tests.authenticate_as('super@test.local');
select is((select count(*)::int from public.platform_audit((select y from ctx))), 1, 'apartment filter');
select is((select count(*)::int from public.platform_audit((select x from ctx), date '2026-12-31', date '2026-12-31')), 1,
  '31 Dec IST includes 23:59 IST only');
select is((select count(*)::int from public.platform_audit(null, date '2027-01-01', date '2027-01-01')), 2,
  '1 Jan IST includes 00:00 IST and the Y entry');
select throws_ok($$ select * from public.platform_audit(null, date '2027-01-02', date '2027-01-01') $$,
  'P0001', 'INVALID_DATES', 'to before from refused');

select is((select count(*)::int from public.platform_audit()), 50, 'first page is 50 rows');
create temp table page1 as select * from public.platform_audit();
select is((select count(*)::int from public.platform_audit(p_before_id => (select min(id) from page1))), 13,
  'second page holds the rest');
select ok((select max(id) from public.platform_audit(p_before_id => (select min(id) from page1)))
          < (select min(id) from page1), 'pages do not overlap');
select is((select apartment_name from public.platform_audit((select y from ctx))), 'Apartment Y', 'apartment name joined');

select tests.authenticate_as('aa.x@test.local');
select throws_ok($$ select * from public.platform_audit() $$, '42501', 'NOT_ALLOWED', 'apartment admin refused');
select tests.authenticate_as('owner1@test.local');
select throws_ok($$ select * from public.platform_audit() $$, '42501', 'NOT_ALLOWED', 'owner refused');

select * from finish();
rollback;
