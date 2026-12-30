-- Super admin user management (0050): add, edit, roles, move, reassign admin, deactivate.
begin;
select * from no_plan();

select tests.setup_fixture();
create temp table ctx as
  select tests.apartment_id('Apartment X') as x, tests.apartment_id('Apartment Y') as y,
         tests.block_id('Apartment X', 'A') as a, tests.block_id('Apartment X', 'B') as b,
         tests.block_id('Apartment Y', 'Main') as ymain,
         tests.make_flat('Apartment X', 'A', 'A-1', p_owner_email => 'ba.a@test.local') as a1,
         tests.make_flat('Apartment X', 'A', 'A-2', p_owner_email => 'owner1@test.local') as a2,
         tests.make_flat('Apartment X', 'A', 'A-3') as a3,
         tests.make_flat('Apartment X', 'B', 'B-1', p_owner_email => 'owner2@test.local') as b1,
         tests.make_flat('Apartment Y', 'Main', 'M-1') as m1;
grant select on ctx to authenticated;

-- ------------------------------------------------------------ refused for non-platform users
select tests.authenticate_as('aa.x@test.local');
select throws_ok($$ select public.platform_add_user((select x from ctx), 'owner', null, (select a3 from ctx), 'new@test.local') $$,
  '42501', 'NOT_ALLOWED', 'apartment admin cannot use platform add user');
select throws_ok($$ select public.platform_reassign_admin('block', (select a from ctx), tests.user_id('owner1@test.local')) $$,
  '42501', 'NOT_ALLOWED', 'apartment admin cannot reassign directly');
select throws_ok($$ select public.platform_end_memberships(tests.user_id('owner1@test.local')) $$,
  '42501', 'NOT_ALLOWED', 'apartment admin cannot deactivate users');
select tests.authenticate_as('owner1@test.local');
select throws_ok($$ select public.platform_add_role(auth.uid(), (select x from ctx), 'block_admin', (select b from ctx), null) $$,
  '42501', 'NOT_ALLOWED', 'owner cannot give themselves a role');

select tests.authenticate_as('super@test.local');

-- ------------------------------------------------------------ add user
select ok((select public.platform_add_user((select x from ctx), 'owner', null, (select a3 from ctx), ' New@Test.local ')
             ->> 'kind') = 'owner', 'owner invitation created');
select tests.clear_authentication();
select is((select email from public.owner_invitations where flat_id = (select a3 from ctx) and status = 'pending'),
  'new@test.local', 'email normalised');
select tests.authenticate_as('super@test.local');
select throws_ok($$ select public.platform_add_user((select x from ctx), 'owner', null, (select m1 from ctx), 'n@test.local') $$,
  'P0001', 'CROSS_APARTMENT', 'flat from another apartment refused');
select throws_ok($$ select public.platform_add_user((select x from ctx), 'owner', null, (select a3 from ctx), 'not-an-email') $$,
  'P0001', 'INVALID_EMAIL', 'bad email refused');
select throws_ok($$ select public.platform_add_user((select x from ctx), 'secretary', null, null, 'n@test.local') $$,
  'P0001', 'INVALID_ROLE', 'unknown role refused');
select ok((select public.platform_add_user((select x from ctx), 'block_admin', (select b from ctx), null, 'staff@test.local')
             ->> 'kind') = 'staff', 'staff invitation created');

-- ------------------------------------------------------------ edit
select lives_ok($$ select public.platform_update_user(tests.user_id('owner1@test.local'), (select x from ctx), ' Ravi K ', '9876543210') $$,
  'name and mobile updated');
select tests.clear_authentication();
select is((select owner_name from public.flats where id = (select a2 from ctx)), 'Ravi K', 'name saved trimmed');
select is((select mobile from public.flat_owner_contacts where flat_id = (select a2 from ctx)), '+919876543210', 'mobile saved');
select tests.authenticate_as('super@test.local');
select throws_ok($$ select public.platform_update_user(tests.user_id('owner1@test.local'), (select x from ctx), 'Ravi', '5876543210') $$,
  'P0001', 'INVALID_MOBILE', 'mobile not starting 6-9 refused');
select throws_ok($$ select public.platform_update_user(tests.user_id('owner1@test.local'), (select x from ctx), '  ', null) $$,
  'P0001', 'INVALID_NAME', 'blank name refused');
select throws_ok(format($$ select public.platform_update_user(tests.user_id('owner1@test.local'), (select x from ctx), %L, null) $$, repeat('n', 101)),
  'P0001', 'INVALID_NAME', 'name over 100 characters refused');

-- ------------------------------------------------------------ roles
select throws_ok($$ select public.platform_add_role(tests.user_id('owner1@test.local'), (select x from ctx), 'block_admin', (select a from ctx), null) $$,
  'P0001', 'ADMIN_EXISTS', 'second block admin refused');
select throws_ok($$ select public.platform_add_role(tests.user_id('owner1@test.local'), (select x from ctx), 'owner', (select ymain from ctx), (select m1 from ctx)) $$,
  'P0001', 'CROSS_APARTMENT', 'role in another apartment refused');
select lives_ok($$ select public.platform_add_role(tests.user_id('owner1@test.local'), (select x from ctx), 'owner', null, (select b1 from ctx)) $$,
  'second owner role added (multiple roles)');
select throws_ok($$ select public.platform_add_role(tests.user_id('owner1@test.local'), (select x from ctx), 'owner', null, (select b1 from ctx)) $$,
  'P0001', 'ALREADY_MEMBER', 'duplicate owner role refused');
-- Membership ids are looked up as the test superuser: RLS hides them from the signed-in super admin.
select tests.clear_authentication();
create temp table mids as
select (select id from public.memberships where role = 'block_admin' and block_id = (select a from ctx) and ended_at is null) as admin_m,
       (select id from public.memberships where flat_id = (select b1 from ctx) and user_id = tests.user_id('owner1@test.local') and ended_at is null) as b1_m;
grant select on mids to authenticated;
select tests.authenticate_as('super@test.local');
select throws_ok(format($$ select public.platform_end_role(%L) $$, (select admin_m from mids)),
  'P0001', 'LAST_ADMIN', 'an admin role cannot be removed on its own');
select lives_ok(format($$ select public.platform_end_role(%L) $$, (select b1_m from mids)),
  'owner role ended');

-- ------------------------------------------------------------ move
select throws_ok($$ select public.platform_move_user(tests.user_id('owner1@test.local'), (select a2 from ctx), (select m1 from ctx)) $$,
  'P0001', 'CROSS_APARTMENT', 'move to another apartment refused');
select throws_ok($$ select public.platform_move_user(tests.user_id('ba.a@test.local'), (select a1 from ctx), (select b1 from ctx)) $$,
  'P0001', 'LAST_ADMIN', 'block admin cannot be moved out of their block');
select lives_ok($$ select public.platform_move_user(tests.user_id('owner1@test.local'), (select a2 from ctx), (select a3 from ctx)) $$,
  'owner moved within the apartment');
select tests.clear_authentication();
select is((select flat_id from public.memberships where user_id = tests.user_id('owner1@test.local') and ended_at is null and role = 'owner'),
  (select a3 from ctx), 'owner now on A-3 only');

-- ------------------------------------------------------------ reassign admin
select tests.authenticate_as('super@test.local');
select throws_ok($$ select public.platform_reassign_admin('block', (select a from ctx), tests.user_id('owner2@test.local')) $$,
  'P0001', 'NOT_OWNER_IN_SCOPE', 'new block admin must own a flat in the block');
select lives_ok($$ select public.platform_reassign_admin('block', (select a from ctx), tests.user_id('owner1@test.local')) $$,
  'block admin reassigned');
select tests.clear_authentication();
select is((select array_agg(role order by role) from public.memberships where user_id = tests.user_id('ba.a@test.local') and ended_at is null),
  array['owner'], 'previous admin keeps only the owner role');
select is((select array_agg(role order by role) from public.memberships where user_id = tests.user_id('owner1@test.local') and ended_at is null),
  array['block_admin', 'owner'], 'new admin holds owner and admin');
select is((select old_values ->> 'user_id' from public.platform_audit_log where action = 'admin.reassigned' and block_id = (select a from ctx)),
  tests.user_id('ba.a@test.local')::text, 'reassignment logged with the old admin');
select is((select new_values ->> 'user_id' from public.platform_audit_log where action = 'admin.reassigned' and block_id = (select a from ctx)),
  tests.user_id('owner1@test.local')::text, 'and the new admin');

select tests.authenticate_as('super@test.local');
select throws_ok($$ select public.platform_reassign_admin('apartment', (select x from ctx), tests.user_id('outsider@test.local')) $$,
  'P0001', 'NOT_OWNER_IN_SCOPE', 'apartment admin must own a flat in the apartment');
select lives_ok($$ select public.platform_reassign_admin('apartment', (select x from ctx), tests.user_id('owner2@test.local')) $$,
  'apartment admin reassigned');
select tests.clear_authentication();
select is((select count(*)::int from public.memberships where apartment_id = (select x from ctx)
             and role = 'apartment_admin' and ended_at is null), 1, 'exactly one apartment admin');

-- ------------------------------------------------------------ deactivate
select tests.authenticate_as('super@test.local');
select throws_ok($$ select public.platform_end_memberships(tests.user_id('owner1@test.local')) $$,
  'P0001', 'LAST_ADMIN', 'an active admin cannot be deactivated before reassignment');
select is(public.platform_end_memberships(tests.user_id('ba.a@test.local')), 1, 'deactivation ends memberships');
select tests.clear_authentication();
select is((select count(*)::int from public.memberships where user_id = tests.user_id('ba.a@test.local')), 2,
  'history is kept (rows ended, not deleted)');
select ok((select count(*) from public.platform_audit_log where action = 'user.deactivated') = 1, 'deactivation logged');

-- ------------------------------------------------------------ edge-function helpers
select tests.authenticate_as('super@test.local');
select is((select email from public.platform_user_auth_info(tests.user_id('owner2@test.local'))), 'owner2@test.local', 'auth info');
select throws_ok($$ select public.platform_log_event('apartments.drop', null, null, null, null, null) $$,
  'P0001', 'INVALID_ACTION', 'only user.* events can be logged by the function');
select lives_ok($$ select public.platform_log_event('user.email_changed', 'users', tests.user_id('owner2@test.local'), null,
  '{"email":"a"}', '{"email":"b"}') $$, 'user event logged');
select tests.authenticate_as('owner2@test.local');
select throws_ok($$ select * from public.platform_user_auth_info(auth.uid()) $$, '42501', 'NOT_ALLOWED', 'auth info refused for others');
select throws_ok($$ select public.platform_log_event('user.x', null, null, null, null, null) $$, '42501', 'NOT_ALLOWED',
  'event log refused for others');

select * from finish();
rollback;
