-- 006 T006, T024: month spending totals (expenses and paid AMCs), exact paise, counted once.
begin;
select * from no_plan();

select tests.setup_fixture();

create temp table ctx as select tests.block_id('Apartment X', 'A') as a;
grant select on ctx to authenticated;

select tests.authenticate_as('ba.a@test.local');

-- ---------------------------------------------------------------- empty month
select results_eq(
  $$ select category, total_paise, month_total_paise
       from public.block_month_spending_totals((select a from ctx), date '2026-12-01') $$,
  $$ values ('common_electricity', 0::bigint, 0::bigint), ('watchman_salary', 0::bigint, 0::bigint),
            ('mops', 0::bigint, 0::bigint), ('phenyl', 0::bigint, 0::bigint),
            ('repairs', 0::bigint, 0::bigint), ('other', 0::bigint, 0::bigint),
            ('lift_amc', 0::bigint, 0::bigint), ('generator_amc', 0::bigint, 0::bigint) $$,
  'empty month: every category zero, in a fixed order');

-- ---------------------------------------------------------------- expenses only
select public.add_expense((select a from ctx), date '2026-12-01', 'watchman_salary', 12000, date '2026-12-05', 'December salary');
select public.add_expense((select a from ctx), date '2026-12-01', 'common_electricity', 3456.78, date '2026-12-10');
select public.add_expense((select a from ctx), date '2026-12-01', 'mops', 250.50, date '2026-12-12');
select public.add_expense((select a from ctx), date '2026-12-01', 'mops', 99.99, date '2026-12-20');
select public.add_expense((select a from ctx), date '2026-11-01', 'repairs', 5000, date '2026-11-30');
select public.add_expense((select a from ctx), date '2027-01-01', 'phenyl', 120, date '2027-01-01');

select results_eq(
  $$ select category, total_paise from public.block_month_spending_totals((select a from ctx), date '2026-12-01')
      where total_paise > 0 $$,
  $$ values ('common_electricity', 345678::bigint), ('watchman_salary', 1200000::bigint),
            ('mops', 35049::bigint) $$,
  'December totals per category to the paisa; neighbouring months excluded');
select is(
  (select distinct month_total_paise from public.block_month_spending_totals((select a from ctx), date '2026-12-01')),
  1580727::bigint, 'December month total equals the sum of its items');
select is(
  (select count(*)::int from public.block_month_spending_items((select a from ctx), date '2026-12-01')),
  4, 'December lists four items');
select results_eq(
  $$ select item_date from public.block_month_spending_items((select a from ctx), date '2026-12-01') $$,
  $$ values (date '2026-12-05'), (date '2026-12-10'), (date '2026-12-12'), (date '2026-12-20') $$,
  'items are date-ordered');
select is(
  (select sum(amount_paise)::bigint from public.block_month_spending_items((select a from ctx), date '2026-12-01')),
  (select distinct month_total_paise from public.block_month_spending_totals((select a from ctx), date '2026-12-01')),
  'month total = sum of listed items (SC-004)');

-- ---------------------------------------------------------------- paid AMC counted once, in the payment month
select tests.clear_authentication();
select tests.authenticate_as('ba.a@test.local');
create temp table amc as
  select public.add_amc((select a from ctx), 'lift', 'ABC Elevators', date '2027-01-01', date '2027-12-31', 36000) as id;
grant select on amc to authenticated;

select is(
  (select total_paise from public.block_month_spending_totals((select a from ctx), date '2027-01-01') where category = 'lift_amc'),
  0::bigint, 'unpaid AMC is not spending');

select public.mark_amc_paid((select id from amc), date '2026-12-20');
select is(
  (select total_paise from public.block_month_spending_totals((select a from ctx), date '2026-12-01') where category = 'lift_amc'),
  3600000::bigint, 'AMC paid on 20 Dec 2026 counts in December 2026 (payment month)');
select is(
  (select total_paise from public.block_month_spending_totals((select a from ctx), date '2027-01-01') where category = 'lift_amc'),
  0::bigint, 'it does not count in the contract start month');
select is(
  (select count(*)::int from public.block_month_spending_items((select a from ctx), date '2026-12-01') where source = 'amc'),
  1, 'the paid AMC appears exactly once in the items');
select is(
  (select count(*)::int from public.expenses where category not in
     ('common_electricity', 'watchman_salary', 'mops', 'phenyl', 'repairs', 'other')),
  0, 'no expense row is created for a paid AMC');
select is(
  (select distinct month_total_paise from public.block_month_spending_totals((select a from ctx), date '2026-12-01')),
  1580727::bigint + 3600000, 'month total includes the paid AMC');

select public.mark_amc_unpaid((select id from amc));
select is(
  (select total_paise from public.block_month_spending_totals((select a from ctx), date '2026-12-01') where category = 'lift_amc'),
  0::bigint, 'marking unpaid removes it from December');

-- Generator AMC lands in its own category.
select public.mark_amc_paid(
  public.add_amc((select a from ctx), 'generator', 'Gen Co', date '2026-06-01', date '2027-05-31', 18000.50),
  date '2026-12-02');
select is(
  (select total_paise from public.block_month_spending_totals((select a from ctx), date '2026-12-01') where category = 'generator_amc'),
  1800050::bigint, 'generator AMC totals under generator_amc');

select * from finish();
rollback;
