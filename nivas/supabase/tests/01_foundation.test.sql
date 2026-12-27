-- T014: foundation tables, RLS helpers, settings defaults and audit (FR-018, Principles IV, V, VIII).
begin;
select * from no_plan();

select tests.setup_fixture();

-- ---------------------------------------------------------------- helper functions
select tests.authenticate_as('ba.a@test.local');
select ok(public.is_block_admin(tests.block_id('Apartment X', 'A')), 'block admin A is admin of A');
select ok(not public.is_block_admin(tests.block_id('Apartment X', 'B')), 'block admin A is not admin of B');
select ok(public.is_block_member(tests.block_id('Apartment X', 'A')), 'block admin A is member of A');
select ok(not public.is_apartment_admin(tests.apartment_id('Apartment X')), 'block admin A is not apartment admin');
select ok(public.is_apartment_member(tests.apartment_id('Apartment X')), 'block admin A is apartment member');

select tests.authenticate_as('aa.x@test.local');
select ok(public.is_apartment_admin(tests.apartment_id('Apartment X')), 'aa.x is apartment admin of X');
select ok(public.is_block_admin(tests.block_id('Apartment X', 'B')), 'apartment admin counts as block admin of B');
select ok(not public.is_block_admin(tests.block_id('Apartment Y', 'Main')), 'aa.x is not admin in Y');

select tests.clear_authentication();
update public.memberships set ended_at = now()
  where user_id = tests.user_id('ba.b@test.local');
select tests.authenticate_as('ba.b@test.local');
select ok(not public.is_block_admin(tests.block_id('Apartment X', 'B')), 'ended membership grants nothing');
select is((select count(*)::int from public.blocks), 0, 'ended block admin sees no blocks');
select tests.clear_authentication();
update public.memberships set ended_at = null
  where user_id = tests.user_id('ba.b@test.local');

-- ---------------------------------------------------------------- isolation
select tests.authenticate_as('ba.a@test.local');
select is((select count(*)::int from public.apartments), 1, 'block admin A sees only apartment X');
select is((select array_agg(name order by name) from public.blocks), array['A'], 'block admin A sees only block A');
select is((select count(*)::int from public.effective_block_settings), 1, 'block admin A sees settings of A only');
select is((select count(*)::int from public.memberships
           where user_id <> tests.user_id('ba.a@test.local') and block_id <> tests.block_id('Apartment X', 'A')),
          0, 'block admin A sees no memberships of other blocks');

select tests.authenticate_as('aa.y@test.local');
select is((select array_agg(name) from public.apartments), array['Apartment Y'], 'apartment admin Y sees only Y');
select is((select count(*)::int from public.apartment_settings), 1, 'apartment admin Y reads only Y settings');
select is((select count(*)::int from public.block_settings), 1, 'apartment admin Y reads only Y block settings');

select tests.authenticate_as('outsider@test.local');
select is((select count(*)::int from public.apartments), 0, 'outsider sees no apartments');
select is((select count(*)::int from public.blocks), 0, 'outsider sees no blocks');
select is((select count(*)::int from public.memberships), 0, 'outsider sees no memberships');

-- Super admin: no access to anything in this feature (research R17).
select tests.authenticate_as('super@test.local');
select is((select count(*)::int from public.apartments), 0, 'super admin reads 0 apartments');
select is((select count(*)::int from public.blocks), 0, 'super admin reads 0 blocks');
select is((select count(*)::int from public.apartment_settings), 0, 'super admin reads 0 apartment settings');
select is((select count(*)::int from public.block_settings), 0, 'super admin reads 0 block settings');
select is((select count(*)::int from public.effective_block_settings), 0, 'super admin reads 0 effective settings');
select is((select count(*)::int from public.audit_log), 0, 'super admin reads 0 audit rows');

-- No app role can write foundation tables directly.
select tests.authenticate_as('aa.x@test.local');
select throws_ok($$ insert into public.apartments (name) values ('Sneaky') $$, '42501',
  null, 'apartment admin cannot insert apartments directly');
select throws_ok(
  format($$ insert into public.memberships (user_id, apartment_id, role) values (%L, %L, 'apartment_admin') $$,
         tests.user_id('outsider@test.local'), tests.apartment_id('Apartment X')),
  '42501', null, 'apartment admin cannot insert memberships directly');

-- ---------------------------------------------------------------- settings defaults (FR-018)
select tests.clear_authentication();
select results_eq(
  format($$ select fixed_maintenance_paise, tanker_capacity_litres, tanker_rate_paise, meter_digits::int, billing_day::int
            from public.apartment_settings where apartment_id = %L $$, tests.apartment_id('Apartment X')),
  $$ values (100000::bigint, 10000, null::bigint, 5, 1) $$,
  'new apartment gets default settings');
select is((select count(*)::int from public.block_settings where fixed_maintenance_paise is null
             and tanker_capacity_litres is null and tanker_rate_paise is null and meter_digits is null
             and billing_day is null),
          3, 'every new block gets an empty override row');

update public.apartment_settings set fixed_maintenance_paise = 120000
  where apartment_id = tests.apartment_id('Apartment X');
update public.block_settings set fixed_maintenance_paise = 150000
  where block_id = tests.block_id('Apartment X', 'A');
select results_eq(
  format($$ select fixed_maintenance_paise, fixed_maintenance_overridden from public.effective_block_settings
            where block_id in (%L, %L) order by block_id = %L desc $$,
         tests.block_id('Apartment X', 'A'), tests.block_id('Apartment X', 'B'), tests.block_id('Apartment X', 'A')),
  $$ values (150000::bigint, true), (120000::bigint, false) $$,
  'effective settings: override wins, otherwise apartment value');

-- ---------------------------------------------------------------- audit trail
select ok(exists (select 1 from public.audit_log where table_name = 'apartments' and action = 'insert'),
          'apartment inserts are audited');
select ok(exists (select 1 from public.audit_log where table_name = 'blocks' and action = 'insert'),
          'block inserts are audited');
select ok(exists (select 1 from public.audit_log where table_name = 'memberships' and action = 'update'
                   and new_values ? 'ended_at'),
          'membership updates are audited with changed columns');
select is((select old_values ->> 'fixed_maintenance_paise' from public.audit_log
           where table_name = 'apartment_settings' and action = 'update' order by id desc limit 1),
          '100000', 'settings update audit keeps the old value');

select tests.authenticate_as('aa.x@test.local');
select ok((select count(*) from public.audit_log) > 0, 'apartment admin reads own audit trail');
select throws_ok($$ delete from public.audit_log $$, '42501', null, 'admin cannot delete audit rows');
select throws_ok($$ update public.audit_log set action = 'insert' $$, '42501', null, 'admin cannot update audit rows');
select throws_ok($$ insert into public.audit_log (table_name, row_id, action) values ('x', gen_random_uuid(), 'insert') $$,
  '42501', null, 'admin cannot insert audit rows');
select tests.authenticate_as('aa.y@test.local');
select is((select count(*)::int from public.audit_log where apartment_id = tests.apartment_id('Apartment X')),
          0, 'apartment admin Y cannot read X audit trail');

select * from finish();
rollback;
