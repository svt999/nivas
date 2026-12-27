-- T057: block overrides (FR-021, FR-022, FR-023, FR-029).
begin;
select * from no_plan();

select tests.setup_fixture();
select tests.make_flat('Apartment X', 'A', 'A-101', 'Owner One', p_owner_email => 'owner1@test.local');

-- Shorthand: set Block p_block of Apartment X with text amounts (null = use the apartment value).
create function pg_temp.set_block(p_block text, p_fixed text, p_kl text, p_rate text, p_digits int, p_day int)
returns void language sql as $$
  select public.set_block_settings(tests.block_id('Apartment X', p_block),
    p_fixed::numeric, p_kl::numeric, p_rate::numeric, p_digits::smallint, p_day::smallint)
$$;

create function pg_temp.effective(p_block text)
returns table (fixed bigint, litres integer, rate bigint, digits int, day int, fixed_over boolean, day_over boolean)
language sql as $$
  select fixed_maintenance_paise, tanker_capacity_litres, tanker_rate_paise, meter_digits::int, billing_day::int,
         fixed_maintenance_overridden, billing_day_overridden
    from public.effective_block_settings where block_id = tests.block_id('Apartment X', p_block)
$$;

-- ------------------------------------------------------------------ who may write
select tests.authenticate_as('ba.a@test.local');
select lives_ok($$ select pg_temp.set_block('A', '1200', null, null, null, null) $$,
  'block admin A overrides fixed maintenance for block A');
select throws_ok($$ select pg_temp.set_block('B', '1200', null, null, null, null) $$, '42501', 'NOT_ALLOWED',
  'block admin A cannot change block B');
select is(tests.rows_affected(format($$ update public.block_settings set billing_day = 2 where block_id = %L $$,
                                     tests.block_id('Apartment X', 'B'))), 0,
  'block admin A cannot update block B directly');

select tests.authenticate_as('aa.x@test.local');
select lives_ok($$ select pg_temp.set_block('B', null, null, '1500', null, 10) $$,
  'apartment admin can override any block of the apartment');

select tests.authenticate_as('owner1@test.local');
select throws_ok($$ select pg_temp.set_block('A', '1', null, null, null, null) $$, '42501', 'NOT_ALLOWED',
  'an owner cannot change block settings');
select is(tests.rows_affected($$ update public.block_settings set billing_day = 2 $$), 0,
  'an owner cannot update block settings directly');
select results_eq($$ select fixed, fixed_over from pg_temp.effective('A') $$,
  $$ values (120000::bigint, true) $$, 'an owner can read their block''s effective settings');

select tests.authenticate_as('aa.y@test.local');
select throws_ok($$ select pg_temp.set_block('A', '1', null, null, null, null) $$, '42501', 'NOT_ALLOWED',
  'another apartment''s admin cannot change block settings');
select tests.authenticate_as('super@test.local');
select throws_ok($$ select pg_temp.set_block('A', '1', null, null, null, null) $$, '42501', 'NOT_ALLOWED',
  'the super admin cannot change block settings');

-- ------------------------------------------------------------------ inheritance
select tests.authenticate_as('aa.x@test.local');
select results_eq($$ select fixed, litres, rate, digits, day, fixed_over, day_over from pg_temp.effective('A') $$,
  $$ values (120000::bigint, 10000, null::bigint, 5, 1, true, false) $$,
  'block A: overridden maintenance, everything else from the apartment');
select results_eq($$ select fixed, rate, day, fixed_over, day_over from pg_temp.effective('B') $$,
  $$ values (100000::bigint, 150000::bigint, 10, false, true) $$,
  'block B: overridden rate and billing day only');

select lives_ok(
  format($$ select public.set_apartment_settings(%L, 2000, 20, 1000, 6::smallint, 3::smallint) $$,
         tests.apartment_id('Apartment X')),
  'apartment defaults change later');
select results_eq($$ select fixed, litres, rate, digits, day from pg_temp.effective('A') $$,
  $$ values (120000::bigint, 20000, 100000::bigint, 6, 3) $$,
  'an override still wins after the apartment value changes; the rest follows the apartment');

select lives_ok($$ select pg_temp.set_block('A', null, null, null, null, null) $$,
  'null removes the override');
select results_eq($$ select fixed, fixed_over from pg_temp.effective('A') $$,
  $$ values (200000::bigint, false) $$, 'block A follows the apartment value again');

-- ------------------------------------------------------------------ conversion and validation
select lives_ok($$ select pg_temp.set_block('A', '999.99', '7.5', '0.1', 4, 28) $$, 'override every setting');
select results_eq(
  format($$ select fixed_maintenance_paise, tanker_capacity_litres, tanker_rate_paise, meter_digits::int, billing_day::int
            from public.block_settings where block_id = %L $$, tests.block_id('Apartment X', 'A')),
  $$ values (99999::bigint, 7500, 10::bigint, 4, 28) $$,
  'exact conversion to paise and litres');
select throws_ok($$ select pg_temp.set_block('A', '10.005', null, null, null, null) $$, 'P0001', 'INVALID_SETTING',
  'three decimals in rupees refused');
select throws_ok($$ select pg_temp.set_block('A', null, null, '-1', null, null) $$, 'P0001', 'INVALID_SETTING',
  'negative rate refused');
select throws_ok($$ select pg_temp.set_block('A', null, '0', null, null, null) $$, 'P0001', 'INVALID_SETTING',
  'capacity 0 refused');
select throws_ok($$ select pg_temp.set_block('A', null, '50.001', null, null, null) $$, 'P0001', 'INVALID_SETTING',
  'capacity over 50 KL refused');
select throws_ok($$ select pg_temp.set_block('A', null, '1.0001', null, null, null) $$, 'P0001', 'INVALID_SETTING',
  'more than 3 decimals in KL refused');
select throws_ok($$ select pg_temp.set_block('A', null, null, null, 9, null) $$, 'P0001', 'INVALID_SETTING',
  '9 meter digits refused');
select throws_ok($$ select pg_temp.set_block('A', null, null, null, null, 29) $$, 'P0001', 'INVALID_SETTING',
  'billing day 29 refused');

select ok(exists (
  select 1 from public.audit_log
   where table_name = 'block_settings' and action = 'update'
     and row_id = tests.block_id('Apartment X', 'A')
     and new_values ->> 'fixed_maintenance_paise' = '99999'
     and actor_id = tests.user_id('aa.x@test.local')),
  'block override changes are audited');

select * from finish();
rollback;
