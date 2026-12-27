-- 006 T042: AMC reminders — 30-day window, superseded contracts, admins only (FR-012, FR-013).
begin;
select * from no_plan();

select tests.setup_fixture();

insert into public.flats (apartment_id, block_id, flat_number, owner_name)
values (tests.apartment_id('Apartment X'), tests.block_id('Apartment X', 'A'), 'A-1', 'Owner One');
select tests.make_membership('owner1@test.local', 'owner', 'Apartment X', 'A',
  (select id from public.flats where flat_number = 'A-1'));

create temp table ctx as select tests.block_id('Apartment X', 'A') as a;
grant select on ctx to authenticated;

select tests.authenticate_as('ba.a@test.local');
-- Today is 27 Dec 2026 throughout (passed explicitly).
select public.add_amc((select a from ctx), 'generator', 'Gen Co', date '2026-01-21', date '2027-01-20', 18000);  -- 24 days
select public.add_amc((select a from ctx), 'lift', 'ABC Lifts', date '2026-02-10', date '2027-02-10', 36000);     -- 45 days

select results_eq(
  $$ select amc_type, vendor, end_date, days_left from public.amc_reminders((select a from ctx), date '2026-12-27') $$,
  $$ values ('generator', 'Gen Co', date '2027-01-20', 24) $$,
  'generator ending in 24 days reminds; lift ending in 45 days does not');

select is((select count(*)::int from public.amc_reminders((select a from ctx), date '2027-01-11')), 2,
  'both remind once each is within 30 days (lift: exactly 30 days left)');
select is((select days_left from public.amc_reminders((select a from ctx), date '2027-01-11') where amc_type = 'lift'), 30,
  'day 30 is included');
select is((select count(*)::int from public.amc_reminders((select a from ctx), date '2027-01-10') where amc_type = 'lift'), 0,
  'day 31 is excluded');
select is((select days_left from public.amc_reminders((select a from ctx), date '2027-01-20') where amc_type = 'generator'), 0,
  'the end date itself still reminds (0 days left)');
select is((select count(*)::int from public.amc_reminders((select a from ctx), date '2027-01-21') where amc_type = 'generator'), 0,
  'an ended contract no longer reminds');

-- Recording the renewal removes the reminder.
select public.add_amc((select a from ctx), 'generator', 'Gen Co', date '2027-01-21', date '2028-01-20', 19000);
select is((select count(*)::int from public.amc_reminders((select a from ctx), date '2026-12-27')), 0,
  'a later generator contract supersedes the reminder');

-- Status in the contract list.
select results_eq(
  $$ select vendor, end_date, status, days_left, is_superseded from public.list_amc_contracts((select a from ctx), date '2026-12-27')
      where amc_type = 'generator' order by end_date $$,
  $$ values ('Gen Co', date '2027-01-20', 'ending_soon', 24, true),
            ('Gen Co', date '2028-01-20', 'upcoming', 389, false) $$,
  'list shows ending soon / upcoming with days left and superseded flag');
select is((select status from public.list_amc_contracts((select a from ctx), date '2026-12-27') where amc_type = 'lift'),
  'active', 'lift with 45 days left is active');
select is((select status from public.list_amc_contracts((select a from ctx), date '2027-03-01') where amc_type = 'lift'),
  'ended', 'after the end date it is ended');

-- Apartment admin also gets reminders.
select tests.authenticate_as('aa.x@test.local');
select is((select count(*)::int from public.amc_reminders((select a from ctx), date '2027-01-11')), 1,
  'apartment admin sees the remaining lift reminder');

-- Others get nothing.
select tests.authenticate_as('owner1@test.local');
select is((select count(*)::int from public.amc_reminders((select a from ctx), date '2027-01-11')), 0, 'owner gets no reminders');
select tests.authenticate_as('ba.b@test.local');
select is((select count(*)::int from public.amc_reminders((select a from ctx), date '2027-01-11')), 0, 'other block admin gets none');
select tests.authenticate_as('super@test.local');
select is((select count(*)::int from public.amc_reminders((select a from ctx), date '2027-01-11')), 0, 'super admin gets none');

select * from finish();
rollback;
