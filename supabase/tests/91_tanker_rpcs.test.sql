-- T011, T012, T026: tanker RPC validation, pre-fill, edit, delete and closed-month guard (US1, US3).
begin;
select * from no_plan();

select tests.setup_fixture();

create temp table ctx as select tests.block_id('Apartment X', 'A') as a;
grant select on ctx to authenticated;

-- ---------------------------------------------------------------- pre-fill from block defaults
update public.apartment_settings set tanker_rate_paise = 140000, tanker_capacity_litres = 10000
 where apartment_id = tests.apartment_id('Apartment X');

select tests.authenticate_as('ba.a@test.local');
select results_eq(
  $$ select * from public.tanker_prefill((select a from ctx)) $$,
  $$ values (140000::bigint, 10000, 'block_default') $$,
  'no entries: pre-fill uses the block defaults');

-- ---------------------------------------------------------------- add and validation
select lives_ok(
  $$ select public.add_tanker_delivery((select a from ctx), date '2027-03-01', date '2027-03-05',
       15, 1400.50, 7.5, '  Sri Water  ', '  first one ') $$,
  'admin adds a delivery');
select results_eq(
  $$ select delivery_date, tanker_count, rate_paise, capacity_litres, vendor, note
       from public.tanker_deliveries $$,
  $$ values (date '2027-03-05', 15, 140050::bigint, 7500, 'Sri Water', 'first one') $$,
  'stored exactly: paise, litres, trimmed vendor and note');
select is((select apartment_id from public.tanker_deliveries), tests.apartment_id('Apartment X'),
  'apartment id is derived from the block');
select is((select created_by from public.tanker_deliveries), tests.user_id('ba.a@test.local'),
  'created_by is the caller');

select throws_ok($$ select public.add_tanker_delivery((select a from ctx), date '2027-03-01', date '2027-04-01', 1, 1, 1, 'V') $$,
  'P0001', 'DATE_OUT_OF_MONTH', 'date after the month refused');
select throws_ok($$ select public.add_tanker_delivery((select a from ctx), date '2027-03-01', date '2027-02-28', 1, 1, 1, 'V') $$,
  'P0001', 'DATE_OUT_OF_MONTH', 'date before the month refused');
select throws_ok($$ select public.add_tanker_delivery((select a from ctx), date '2027-03-01', date '2027-03-05', 0, 1, 1, 'V') $$,
  'P0001', 'INVALID_TANKER_COUNT', 'zero tankers refused');
select throws_ok($$ select public.add_tanker_delivery((select a from ctx), date '2027-03-01', date '2027-03-05', 1, -1, 1, 'V') $$,
  'P0001', 'INVALID_RATE', 'negative rate refused');
select throws_ok($$ select public.add_tanker_delivery((select a from ctx), date '2027-03-01', date '2027-03-05', 1, 10.001, 1, 'V') $$,
  'P0001', 'INVALID_RATE', 'rate with 3 decimals refused');
select throws_ok($$ select public.add_tanker_delivery((select a from ctx), date '2027-03-01', date '2027-03-05', 1, 1, 0, 'V') $$,
  'P0001', 'INVALID_CAPACITY', 'zero capacity refused');
select throws_ok($$ select public.add_tanker_delivery((select a from ctx), date '2027-03-01', date '2027-03-05', 1, 1, 50.001, 'V') $$,
  'P0001', 'INVALID_CAPACITY', 'capacity above 50 KL refused');
select throws_ok($$ select public.add_tanker_delivery((select a from ctx), date '2027-03-01', date '2027-03-05', 1, 1, 1, '   ') $$,
  'P0001', 'INVALID_VENDOR', 'blank vendor refused');
select throws_ok(format($$ select public.add_tanker_delivery((select a from ctx), date '2027-03-01', date '2027-03-05', 1, 1, 1, 'V', %L) $$, repeat('x', 501)),
  'P0001', 'INVALID_NOTE', 'over-long note refused');

select lives_ok($$ select public.add_tanker_delivery((select a from ctx), date '2027-03-01', date '2027-03-05', 2, 1300, 10, 'Other', null) $$,
  'a second delivery on the same date is allowed');
select is((select count(*)::int from public.tanker_deliveries where delivery_date = date '2027-03-05'), 2,
  'both same-date deliveries are kept');

-- ---------------------------------------------------------------- pre-fill from the last entry; settings untouched
select results_eq(
  $$ select * from public.tanker_prefill((select a from ctx)) $$,
  $$ values (130000::bigint, 10000, 'last_entry') $$,
  'pre-fill uses the latest entry');
select is((select tanker_rate_paise from public.apartment_settings where apartment_id = tests.apartment_id('Apartment X')),
  140000::bigint, 'block defaults are unchanged by entries');

-- ---------------------------------------------------------------- edit and delete
select lives_ok(
  format($$ select public.update_tanker_delivery(%L, date '2027-03-01', date '2027-03-06', 9, 1250, 8, 'Edited', null) $$,
         (select id from public.tanker_deliveries where vendor = 'Other')),
  'admin edits a delivery');
select results_eq(
  $$ select delivery_date, tanker_count, rate_paise, capacity_litres, vendor, note
       from public.tanker_deliveries where vendor = 'Edited' $$,
  $$ values (date '2027-03-06', 9, 125000::bigint, 8000, 'Edited', null::text) $$,
  'all fields updated');
select throws_ok(
  format($$ select public.update_tanker_delivery(%L, date '2027-03-01', date '2027-04-02', 9, 1250, 8, 'Edited') $$,
         (select id from public.tanker_deliveries where vendor = 'Edited')),
  'P0001', 'DATE_OUT_OF_MONTH', 'edit moving the date outside the month refused');
select lives_ok(
  format($$ select public.delete_tanker_delivery(%L) $$, (select id from public.tanker_deliveries where vendor = 'Edited')),
  'admin deletes a delivery');
select is((select count(*)::int from public.tanker_deliveries), 1, 'deleted row is gone');
select throws_ok($$ select public.delete_tanker_delivery(gen_random_uuid()) $$, 'P0001', 'NOT_FOUND',
  'deleting an unknown delivery reports not found');

-- ---------------------------------------------------------------- closed month: trigger, not only RPCs
select tests.clear_authentication();
create or replace function public.month_is_closed(p_block_id uuid, p_month date)
returns boolean language sql stable set search_path = '' as $$ select p_month = date '2027-03-01' $$;
select tests.authenticate_as('ba.a@test.local');

select throws_ok($$ select public.add_tanker_delivery((select a from ctx), date '2027-03-01', date '2027-03-07', 1, 1, 1, 'V') $$,
  'P0001', 'MONTH_CLOSED', 'add to a closed month refused');
select throws_ok(
  format($$ select public.update_tanker_delivery(%L, date '2027-03-01', date '2027-03-08', 1, 1, 1, 'V') $$,
         (select id from public.tanker_deliveries limit 1)),
  'P0001', 'MONTH_CLOSED', 'edit in a closed month refused');
select throws_ok(
  format($$ select public.delete_tanker_delivery(%L) $$, (select id from public.tanker_deliveries limit 1)),
  'P0001', 'MONTH_CLOSED', 'delete in a closed month refused');
select throws_ok($$ update public.tanker_deliveries set vendor = 'Direct' $$,
  'P0001', 'MONTH_CLOSED', 'direct table update refused (trigger)');
select throws_ok($$ delete from public.tanker_deliveries $$,
  'P0001', 'MONTH_CLOSED', 'direct table delete refused (trigger)');
select tests.clear_authentication();
create or replace function public.month_is_closed(p_block_id uuid, p_month date)
returns boolean language sql stable set search_path = '' as $$ select p_month = date '2027-04-01' $$;
select tests.authenticate_as('ba.a@test.local');
select throws_ok(
  format($$ update public.tanker_deliveries set delivery_date = date '2027-04-02' where id = %L $$,
         (select id from public.tanker_deliveries limit 1)),
  'P0001', 'MONTH_CLOSED', 'moving a row into a closed month refused');

select * from finish();
rollback;
