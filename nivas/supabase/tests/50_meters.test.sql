-- T063: per-flat meter settings and the meter lock (FR-024–FR-028; research R14).
begin;
select * from no_plan();

select tests.setup_fixture();
select tests.make_flat('Apartment X', 'A', 'A-101', 'Owner One', p_owner_email => 'owner1@test.local');
select tests.make_flat('Apartment X', 'A', 'A-102', 'Owner Two', p_digits => 5, p_reading => 1234);

create function pg_temp.meter(p_number text)
returns table (digits int, reading int, locked boolean)
language sql security definer as $$
  select m.digits::int, m.starting_reading, m.locked_at is not null
    from public.meters m
   where m.flat_id = tests.flat_id('Apartment X', 'A', p_number) and m.replaced_at is null
$$;

-- ------------------------------------------------------------------ update_flat_meter
select tests.authenticate_as('ba.a@test.local');
select throws_ok(
  format($$ select public.update_flat_meter(%L, 5::smallint, 123456) $$, tests.flat_id('Apartment X', 'A', 'A-102')),
  'P0001', 'READING_TOO_LARGE', '123456 refused for a 5-digit meter');
select lives_ok(
  format($$ select public.update_flat_meter(%L, 6::smallint, 123456) $$, tests.flat_id('Apartment X', 'A', 'A-102')),
  '123456 accepted for a 6-digit meter');
select results_eq($$ select digits, reading, locked from pg_temp.meter('A-102') $$,
  $$ values (6, 123456, false) $$, 'meter digits and starting reading are updated');
select throws_ok(
  format($$ select public.update_flat_meter(%L, 9::smallint, 0) $$, tests.flat_id('Apartment X', 'A', 'A-102')),
  'P0001', 'INVALID_METER_DIGITS', '9 digits refused');
select throws_ok(
  format($$ select public.update_flat_meter(%L, 5::smallint, -1) $$, tests.flat_id('Apartment X', 'A', 'A-102')),
  'P0001', 'INVALID_READING', 'negative reading refused');
select ok(exists (select 1 from public.audit_log where table_name = 'meters' and action = 'update'
                   and new_values ->> 'starting_reading' = '123456'),
  'meter changes are audited');

select tests.authenticate_as('aa.x@test.local');
select lives_ok(
  format($$ select public.update_flat_meter(%L, 5::smallint, 99) $$, tests.flat_id('Apartment X', 'A', 'A-102')),
  'the apartment admin can correct a meter');

-- ------------------------------------------------------------------ who may not
select tests.authenticate_as('owner1@test.local');
select throws_ok(
  format($$ select public.update_flat_meter(%L, 5::smallint, 1) $$, tests.flat_id('Apartment X', 'A', 'A-101')),
  '42501', 'NOT_ALLOWED', 'an owner cannot change their meter');
select tests.authenticate_as('ba.b@test.local');
select throws_ok(
  format($$ select public.update_flat_meter(%L, 5::smallint, 1) $$, tests.flat_id('Apartment X', 'A', 'A-101')),
  '42501', 'NOT_ALLOWED', 'another block''s admin cannot change the meter');
select tests.authenticate_as('aa.y@test.local');
select throws_ok(
  format($$ select public.update_flat_meter(%L, 5::smallint, 1) $$, tests.flat_id('Apartment X', 'A', 'A-101')),
  '42501', 'NOT_ALLOWED', 'another apartment''s admin cannot change the meter');

-- ------------------------------------------------------------------ the lock
select tests.clear_authentication();
update public.meters set locked_at = now()
 where flat_id = tests.flat_id('Apartment X', 'A', 'A-102');

select tests.authenticate_as('ba.a@test.local');
select throws_ok(
  format($$ select public.update_flat_meter(%L, 6::smallint, 5) $$, tests.flat_id('Apartment X', 'A', 'A-102')),
  'P0001', 'METER_LOCKED', 'a locked meter cannot be edited through the RPC');
select throws_ok(
  format($$ update public.meters set digits = 6 where flat_id = %L $$, tests.flat_id('Apartment X', 'A', 'A-102')),
  'P0001', 'METER_LOCKED', 'a direct update of digits on a locked meter is refused, even for an admin');
select throws_ok(
  format($$ update public.meters set starting_reading = 1 where flat_id = %L $$, tests.flat_id('Apartment X', 'A', 'A-102')),
  'P0001', 'METER_LOCKED', 'a direct update of the starting reading on a locked meter is refused');
select throws_ok(
  format($$ update public.meters set locked_at = null where flat_id = %L $$, tests.flat_id('Apartment X', 'A', 'A-102')),
  'P0001', 'METER_LOCKED', 'a locked meter cannot be unlocked');
select results_eq($$ select digits, reading, locked from pg_temp.meter('A-102') $$,
  $$ values (5, 99, true) $$, 'the locked meter is unchanged');

select tests.clear_authentication();
select throws_ok(
  format($$ update public.meters set digits = 7 where flat_id = %L $$, tests.flat_id('Apartment X', 'A', 'A-102')),
  'P0001', 'METER_LOCKED', 'the lock holds even without row-level security');

-- ------------------------------------------------------------------ FR-028
select tests.authenticate_as('ba.a@test.local');
select lives_ok(
  format($$ select public.set_block_settings(%L, null, null, null, 7::smallint, null) $$,
         tests.block_id('Apartment X', 'A')),
  'block A switches its default to 7-digit meters');
select results_eq($$ select digits from pg_temp.meter('A-101') $$, $$ values (5) $$,
  'existing meters keep their own digit count');

select * from finish();
rollback;
