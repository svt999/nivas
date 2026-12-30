-- Platform reassignment and deactivation end pending requests (0054); isolation.
begin;
select * from no_plan();

select tests.setup_fixture();
create temp table ctx as
  select tests.apartment_id('Apartment X') as x, tests.block_id('Apartment X', 'A') as a;
grant select on ctx to authenticated;
select tests.make_flat('Apartment X', 'A', 'A-1', 'Asha Rao', p_owner_email => 'ba.a@test.local');
select tests.make_flat('Apartment X', 'A', 'A-2', 'Ravi K', p_owner_email => 'owner1@test.local');
select tests.make_flat('Apartment X', 'A', 'A-3', 'Mala', p_owner_email => 'owner2@test.local');
select tests.make_flat('Apartment Y', 'Main', 'M-1', p_owner_email => 'owner3@test.local');
update auth.users set last_sign_in_at = now() where email like '%@test.local';

-- ------------------------------------------------------------ reassignment supersedes
select tests.authenticate_as('ba.a@test.local');
select public.request_admin_transfer('block', (select a from ctx), tests.user_id('owner1@test.local'));
select tests.authenticate_as('super@test.local');
select lives_ok($$ select public.platform_reassign_admin('block', (select a from ctx), tests.user_id('owner2@test.local')) $$,
  'platform admin reassigns block A');
select tests.clear_authentication();
select is((select status from public.admin_transfer_requests), 'superseded', 'pending request superseded');
select is((select count(*)::int from public.user_notices where kind = 'transfer_superseded'), 2, 'both people told');
select is((select count(*)::int from public.user_notices where kind = 'new_admin'), 3, 'every owner told of the new admin');
select is((select string_agg(role, ',' order by role) from public.memberships
            where user_id = tests.user_id('ba.a@test.local') and ended_at is null), 'owner',
  'previous admin keeps only the owner role');

-- ------------------------------------------------------------ deactivation supersedes
select tests.authenticate_as('owner2@test.local');
select public.request_admin_transfer('block', (select a from ctx), tests.user_id('owner1@test.local'));
select tests.authenticate_as('super@test.local');
select public.platform_end_memberships(tests.user_id('owner1@test.local'));
select tests.clear_authentication();
select is((select count(*)::int from public.admin_transfer_requests where status = 'pending'), 0,
  'a member being deactivated ends the request');

-- ------------------------------------------------------------ direct handover on a vacant block
select tests.clear_authentication();
update public.memberships set ended_at = now() where role = 'block_admin' and block_id = (select a from ctx);
select tests.authenticate_as('aa.x@test.local');
select lives_ok(format($$ select public.transfer_block_admin(%L) $$, tests.flat_id('Apartment X', 'A', 'A-1')),
  'a vacant block is filled directly');
select tests.clear_authentication();
select is((select count(*)::int from public.memberships where role = 'block_admin' and block_id = (select a from ctx)
             and ended_at is null), 1, 'one admin');

-- ------------------------------------------------------------ isolation
select tests.authenticate_as('owner3@test.local');
select is((select count(*)::int from public.admin_transfer_requests), 0, 'no requests from another apartment');
select is((select count(*)::int from public.user_notices), 0, 'no notices from another apartment');
select tests.authenticate_as('aa.y@test.local');
select throws_ok($$ select * from public.admin_transfer_history('block', (select a from ctx)) $$,
  '42501', 'NOT_ALLOWED', 'another apartment''s admin cannot see the history');

select * from finish();
rollback;
