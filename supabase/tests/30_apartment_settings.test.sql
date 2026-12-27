-- T049: apartment default settings (FR-018–FR-020, FR-023, FR-029; research R5, R6).
begin;
select * from no_plan();

select tests.setup_fixture();
select tests.make_flat('Apartment X', 'A', 'A-101', 'Owner One', p_owner_email => 'owner1@test.local');

-- Shorthand: call set_apartment_settings for Apartment X with text amounts (as the app sends them).
create function pg_temp.set_x(p_fixed text, p_kl text, p_rate text, p_digits int, p_day int)
returns void language sql as $$
  select public.set_apartment_settings(tests.apartment_id('Apartment X'),
    p_fixed::numeric, p_kl::numeric, p_rate::numeric, p_digits::smallint, p_day::smallint)
$$;

-- ------------------------------------------------------------------ defaults
select tests.authenticate_as('aa.x@test.local');
select results_eq(
  format($$ select fixed_maintenance_paise, tanker_capacity_litres, tanker_rate_paise, meter_digits::int, billing_day::int
            from public.apartment_settings where apartment_id = %L $$, tests.apartment_id('Apartment X')),
  $$ values (100000::bigint, 10000, null::bigint, 5, 1) $$,
  'new apartments start with ₹1,000, 10 KL, no tanker rate, 5 digits, day 1');

-- ------------------------------------------------------------------ who may write
select tests.authenticate_as('ba.a@test.local');
select throws_ok($$ select pg_temp.set_x('1200', '10', null, 5, 1) $$, '42501', 'NOT_ALLOWED',
  'a block admin cannot change apartment defaults');
select is(tests.rows_affected($$ update public.apartment_settings set billing_day = 2 $$), 0,
  'a block admin cannot update apartment settings directly');
select tests.authenticate_as('owner1@test.local');
select throws_ok($$ select pg_temp.set_x('1200', '10', null, 5, 1) $$, '42501', 'NOT_ALLOWED',
  'an owner cannot change apartment defaults');
select tests.authenticate_as('aa.y@test.local');
select throws_ok($$ select pg_temp.set_x('1200', '10', null, 5, 1) $$, '42501', 'NOT_ALLOWED',
  'another apartment''s admin cannot change them');
select is(tests.rows_affected($$ update public.apartment_settings set billing_day = 2 $$ ) , 1,
  'an apartment admin can only update their own apartment row (Apartment Y)');
select tests.authenticate_as('super@test.local');
select throws_ok($$ select pg_temp.set_x('1200', '10', null, 5, 1) $$, '42501', 'NOT_ALLOWED',
  'the super admin cannot change apartment defaults');

-- ------------------------------------------------------------------ exact conversion
select tests.authenticate_as('aa.x@test.local');
select lives_ok($$ select pg_temp.set_x('1000.50', '12.5', '1400', 6, 5) $$, 'apartment admin saves defaults');
select results_eq(
  format($$ select fixed_maintenance_paise, tanker_capacity_litres, tanker_rate_paise, meter_digits::int, billing_day::int
            from public.apartment_settings where apartment_id = %L $$, tests.apartment_id('Apartment X')),
  $$ values (100050::bigint, 12500, 140000::bigint, 6, 5) $$,
  '₹1000.50 → 100050 paise, 12.5 KL → 12500 litres, ₹1400 → 140000 paise');
select lives_ok($$ select pg_temp.set_x('0.1', '10', '0.1', 5, 1) $$, 'one-decimal amounts');
select results_eq(
  format($$ select fixed_maintenance_paise, tanker_rate_paise from public.apartment_settings where apartment_id = %L $$,
         tests.apartment_id('Apartment X')),
  $$ values (10::bigint, 10::bigint) $$,
  '₹0.1 → exactly 10 paise');
select lives_ok($$ select pg_temp.set_x('0', '0.001', null, 5, 1) $$, 'zero maintenance and 1 litre capacity');
select is((select tanker_rate_paise from public.apartment_settings where apartment_id = tests.apartment_id('Apartment X')),
  null, 'a null tanker rate means "not set"');

-- ------------------------------------------------------------------ validation
select throws_ok($$ select pg_temp.set_x('10.005', '10', null, 5, 1) $$, 'P0001', 'INVALID_SETTING',
  'three decimals in rupees refused');
select throws_ok($$ select pg_temp.set_x('-1', '10', null, 5, 1) $$, 'P0001', 'INVALID_SETTING',
  'negative maintenance refused');
select throws_ok($$ select pg_temp.set_x('1000', '10', '-5', 5, 1) $$, 'P0001', 'INVALID_SETTING',
  'negative tanker rate refused');
select throws_ok($$ select pg_temp.set_x(null, '10', null, 5, 1) $$, 'P0001', 'INVALID_SETTING',
  'fixed maintenance is required');
select throws_ok($$ select pg_temp.set_x('1000', '10.0005', null, 5, 1) $$, 'P0001', 'INVALID_SETTING',
  'more than 3 decimals in KL refused');
select throws_ok($$ select pg_temp.set_x('1000', '0', null, 5, 1) $$, 'P0001', 'INVALID_SETTING',
  'capacity 0 KL refused');
select throws_ok($$ select pg_temp.set_x('1000', '51', null, 5, 1) $$, 'P0001', 'INVALID_SETTING',
  'capacity 51 KL refused');
select throws_ok($$ select pg_temp.set_x('1000', '10', null, 3, 1) $$, 'P0001', 'INVALID_SETTING',
  '3 meter digits refused');
select throws_ok($$ select pg_temp.set_x('1000', '10', null, 9, 1) $$, 'P0001', 'INVALID_SETTING',
  '9 meter digits refused');
select throws_ok($$ select pg_temp.set_x('1000', '10', null, 5, 0) $$, 'P0001', 'INVALID_SETTING',
  'billing day 0 refused');
select throws_ok($$ select pg_temp.set_x('1000', '10', null, 5, 29) $$, 'P0001', 'INVALID_SETTING',
  'billing day 29 refused');
select throws_ok($$ select pg_temp.set_x('99999999999999999', '10', null, 5, 1) $$, 'P0001', 'INVALID_SETTING',
  'an absurdly large amount is refused, not overflowed');

-- The error says which setting is wrong.
create function pg_temp.error_detail(p_sql text) returns text language plpgsql as $$
declare v text;
begin
  execute p_sql;
  return null;
exception when others then
  get stacked diagnostics v = pg_exception_detail;
  return v;
end $$;
select is(pg_temp.error_detail($$ select pg_temp.set_x('1000', '10', null, 5, 29) $$)::jsonb ->> 'setting',
  'billing_day', 'INVALID_SETTING names the setting');

-- ------------------------------------------------------------------ effect and audit
select lives_ok($$ select pg_temp.set_x('1500', '10', '1400', 5, 1) $$, 'final save');
select results_eq(
  format($$ select fixed_maintenance_paise, tanker_rate_paise, fixed_maintenance_overridden
            from public.effective_block_settings where block_id = %L $$, tests.block_id('Apartment X', 'A')),
  $$ values (150000::bigint, 140000::bigint, false) $$,
  'a block without overrides shows the new apartment values');
select ok(exists (
  select 1 from public.audit_log
   where table_name = 'apartment_settings' and action = 'update'
     and old_values ? 'fixed_maintenance_paise' and new_values ->> 'fixed_maintenance_paise' = '150000'
     and actor_id = tests.user_id('aa.x@test.local')),
  'each change is audited with old and new values and who made it');
select results_eq(
  format($$ select digits::int from public.meters where flat_id = %L $$, tests.flat_id('Apartment X', 'A', 'A-101')),
  $$ values (5) $$,
  'changing the default meter digits does not touch existing meters');

select * from finish();
rollback;
