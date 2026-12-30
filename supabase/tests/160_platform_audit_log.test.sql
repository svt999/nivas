-- platform_audit_log (0047): append-only, platform-admin-only reads, format rules, auto entries.
begin;
select * from no_plan();

select tests.setup_fixture();

-- ------------------------------------------------------------ constraints (as superuser)
select lives_ok($$ insert into public.platform_audit_log (action) values ('user.role_added') $$,
  'a well-formed action is accepted');
select throws_ok($$ insert into public.platform_audit_log (action) values ('') $$,
  '23514', null, 'an empty action is refused');
select throws_ok(format($$ insert into public.platform_audit_log (action) values (%L) $$, repeat('a', 65)),
  '23514', null, 'an action over 64 characters is refused');
select throws_ok($$ insert into public.platform_audit_log (action) values ('User Added') $$,
  '23514', null, 'an action with capitals or spaces is refused');
select throws_ok(format($$ insert into public.platform_audit_log (action, entity) values ('a', %L) $$, repeat('e', 65)),
  '23514', null, 'an entity over 64 characters is refused');

-- ------------------------------------------------------------ immutable, even for superuser
select throws_ok($$ update public.platform_audit_log set action = 'changed' $$,
  'P0001', 'AUDIT_IMMUTABLE', 'entries cannot be updated');
select throws_ok($$ delete from public.platform_audit_log $$,
  'P0001', 'AUDIT_IMMUTABLE', 'entries cannot be deleted');

-- ------------------------------------------------------------ reads
select tests.authenticate_as('super@test.local');
select ok((select count(*) from public.platform_audit_log) >= 1, 'a platform admin reads the log');
select throws_ok($$ insert into public.platform_audit_log (action) values ('x') $$,
  '42501', null, 'a platform admin cannot insert directly');
select throws_ok($$ delete from public.platform_audit_log $$,
  '42501', null, 'a platform admin cannot delete directly');

select tests.authenticate_as('aa.x@test.local');
select is((select count(*)::int from public.platform_audit_log), 0, 'an apartment admin reads nothing');
select tests.authenticate_as('ba.a@test.local');
select is((select count(*)::int from public.platform_audit_log), 0, 'a block admin reads nothing');
select tests.authenticate_as('outsider@test.local');
select is((select count(*)::int from public.platform_audit_log), 0, 'an outsider reads nothing');

-- ------------------------------------------------------------ automatic entries
select tests.clear_authentication();
select tests.authenticate_as('super@test.local');
select lives_ok($$ select public.set_apartment_status(tests.apartment_id('Apartment Y'), 'suspended') $$,
  'super admin suspends an apartment');
select tests.clear_authentication();
select is((select count(*)::int from public.platform_audit_log
            where action = 'apartments.update' and apartment_id = tests.apartment_id('Apartment Y')
              and actor_id = tests.user_id('super@test.local')
              and old_values ->> 'status' = 'active' and new_values ->> 'status' = 'suspended'),
  1, 'a super admin change is logged with old and new values');

select tests.authenticate_as('aa.x@test.local');
select lives_ok($$ select 1 $$, 'normal user session');
select tests.clear_authentication();
select is((select count(*)::int from public.platform_audit_log where actor_id = tests.user_id('aa.x@test.local')),
  0, 'changes by normal users are not in the platform log');

select * from finish();
rollback;
