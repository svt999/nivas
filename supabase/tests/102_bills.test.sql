-- T024, T034: bill generation, regeneration and change reporting, direct-write protection (US5, US6).
begin;
select * from no_plan();

select tests.setup_fixture();

create temp table ctx as select tests.block_id('Apartment X', 'A') as a;
grant select on ctx to authenticated;

insert into public.flats (apartment_id, block_id, flat_number, owner_name, is_active)
values (tests.apartment_id('Apartment X'), (select a from ctx), 'A-1', 'One', true),
       (tests.apartment_id('Apartment X'), (select a from ctx), 'A-2', 'Two', true),
       (tests.apartment_id('Apartment X'), (select a from ctx), 'A-3', 'Inactive', false);
insert into public.meters (flat_id, apartment_id, block_id, digits, starting_reading)
select id, apartment_id, block_id, 5, 0 from public.flats;
create temp table f as select id, flat_number from public.flats;
grant select on f to authenticated;

select tests.authenticate_as('ba.a@test.local');
select public.add_tanker_delivery((select a from ctx), date '2027-03-01', date '2027-03-05', 23, 1400, 10, 'Vendor');
select public.save_meter_reading((select id from f where flat_number = 'A-1'), date '2027-03-01', 15000, 'none', null, null, true);
select public.save_meter_reading((select id from f where flat_number = 'A-2'), date '2027-03-01', 5000, 'none', null, null, true);

-- ------------------------------------------------------------ generation
select results_eq(
  $$ select flat_number, status, new_water_paise, new_total_paise from public.generate_bills((select a from ctx), date '2027-03-01') $$,
  $$ values ('A-1', 'new', 2415000::bigint, 2515000::bigint),
            ('A-2', 'new', 805000::bigint, 905000::bigint) $$,
  'tanker expense is shared by the two active flats according to their 15,000:5,000 usage');
select is((select count(*)::int from public.bills), 2, 'one bill per active flat');

-- Legacy bills have no denominator snapshot and must be regenerated while the month is open.
select tests.clear_authentication();
update public.bills set metered_litres = null;
select tests.authenticate_as('ba.a@test.local');
select results_eq(
  $$ select flat_number from public.billing_sheet((select a from ctx), date '2027-03-01') where bill_status = 'out_of_date' $$,
  $$ values ('A-1'), ('A-2') $$,
  'open legacy bills without a metered-usage snapshot are marked out of date');
select results_eq(
  $$ select status from public.generate_bills((select a from ctx), date '2027-03-01') order by flat_number $$,
  $$ values ('unchanged'), ('unchanged') $$,
  'regeneration stores the new denominator snapshot without reporting amount changes');

-- block override of fixed maintenance is used at generation time
select tests.clear_authentication();
update public.block_settings set fixed_maintenance_paise = 150000 where block_id = (select a from ctx);
select tests.authenticate_as('ba.a@test.local');
select results_eq(
  $$ select flat_id::text from public.bills_out_of_date((select a from ctx), date '2027-03-01') order by 1 $$,
  $$ select id::text from f where flat_number in ('A-1', 'A-2') order by 1 $$,
  'changed fixed maintenance makes both bills out of date');
select results_eq(
  $$ select status, new_total_paise from public.generate_bills((select a from ctx), date '2027-03-01') order by flat_number $$,
  $$ values ('changed', 2565000::bigint), ('changed', 955000::bigint) $$,
  'regeneration uses the block override and reports changed bills');
select is((select count(*)::int from public.bills_out_of_date((select a from ctx), date '2027-03-01')), 0,
  'after regeneration nothing is out of date');

-- ------------------------------------------------------------ nothing changed: no rewrite, no audit
select tests.clear_authentication();
create temp table before_audit as select count(*) as n from public.audit_log where table_name = 'bills';
select tests.authenticate_as('ba.a@test.local');
select results_eq(
  $$ select status from public.generate_bills((select a from ctx), date '2027-03-01') order by flat_number $$,
  $$ values ('unchanged'), ('unchanged') $$, 'a second regeneration reports every bill unchanged');
select tests.clear_authentication();
select is((select count(*) from public.audit_log where table_name = 'bills'), (select n from before_audit),
  'unchanged bills write no audit rows');

-- ------------------------------------------------------------ tanker change -> changed bills with old and new values
select tests.authenticate_as('ba.a@test.local');
select public.delete_tanker_delivery((select id from public.tanker_deliveries limit 1));
select public.add_tanker_delivery((select a from ctx), date '2027-03-01', date '2027-03-06', 15, 1400, 10, 'V1');
select public.add_tanker_delivery((select a from ctx), date '2027-03-01', date '2027-03-09', 8, 1200, 10, 'V2');
select is((select count(*)::int from public.bills_out_of_date((select a from ctx), date '2027-03-01')), 2,
  'a changed tanker entry makes the bills out of date');
select results_eq(
  $$ select status, old_water_paise, new_water_paise from public.generate_bills((select a from ctx), date '2027-03-01') order by flat_number $$,
  $$ values ('changed', 2415000::bigint, 2295000::bigint),
            ('changed', 805000::bigint, 765000::bigint) $$,
  'changed tanker expenses are reallocated using the same flat-usage proportions');
select tests.clear_authentication();
select is(
  (select count(*)::int from public.audit_log
    where table_name = 'bills' and action = 'update'
      and old_values->>'water_charge_paise' = '805000' and new_values->>'water_charge_paise' = '765000'),
  1, 'the audit log keeps old and new amounts');
select isnt((select actor_id from public.audit_log where table_name = 'bills' order by id desc limit 1), null,
  'the audit log records who regenerated');

-- ------------------------------------------------------------ editing a reading after generation
select tests.authenticate_as('ba.a@test.local');
select public.save_meter_reading((select id from f where flat_number = 'A-1'), date '2027-03-01', 16000, 'none', null, null, true);
select results_eq(
  $$ select flat_number from public.billing_sheet((select a from ctx), date '2027-03-01') where bill_status = 'out_of_date' $$,
  $$ values ('A-1'), ('A-2') $$,
  'editing one reading changes the shared usage denominator and marks affected bills out of date');

-- ------------------------------------------------------------ forged direct writes
select throws_ok($$ update public.bills set water_charge_paise = 100 $$, '42501', null,
  'an admin cannot update a bill directly');
select throws_ok(
  format($$ insert into public.bills (apartment_id, block_id, flat_id, billing_month, reading_id, litres_used, tanker_cost_paise, tanker_litres, fixed_maintenance_paise, water_charge_paise, total_paise)
    select apartment_id, block_id, flat_id, date '2027-04-01', id, 1, 1, 1, 0, 0, 0 from public.meter_readings limit 1 $$),
  '42501', null, 'an admin cannot insert a bill directly');
select throws_ok($$ update public.meter_readings set litres_used = 1 $$, '42501', null,
  'an admin cannot update a reading directly');
select throws_ok($$ delete from public.bills $$, '42501', null, 'an admin cannot delete bills');

-- ------------------------------------------------------------ closed month
select tests.clear_authentication();
create or replace function public.month_is_closed(p_block_id uuid, p_month date)
returns boolean language sql stable set search_path = '' as $$ select p_month = date '2027-03-01' $$;
select tests.authenticate_as('ba.a@test.local');
select throws_ok($$ select * from public.generate_bills((select a from ctx), date '2027-03-01') $$,
  'P0001', 'MONTH_CLOSED', 'a closed month cannot be regenerated');
select throws_ok(
  $$ select * from public.save_meter_reading((select id from f where flat_number = 'A-2'), date '2027-03-01', 5100, 'none', null, null, true) $$,
  'P0001', 'MONTH_CLOSED', 'a closed month cannot have readings changed');

select * from finish();
rollback;
