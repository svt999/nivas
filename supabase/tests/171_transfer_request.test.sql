-- Admin transfer requests (0053): who may send, who is eligible, one pending per scope, RLS.
begin;
select * from no_plan();

select tests.setup_fixture();
select tests.create_user('newbie@test.local');
select tests.create_user('gone@test.local');
create temp table ctx as
  select tests.apartment_id('Apartment X') as x, tests.block_id('Apartment X', 'A') as a,
         tests.block_id('Apartment X', 'B') as b;
grant select on ctx to authenticated;
select tests.make_flat('Apartment X', 'A', 'A-1', 'Asha Rao', p_owner_email => 'ba.a@test.local');
select tests.make_flat('Apartment X', 'A', 'A-2', 'Ravi K', p_owner_email => 'owner1@test.local');
select tests.make_flat('Apartment X', 'A', 'A-3', p_owner_email => 'newbie@test.local');
select tests.make_flat('Apartment X', 'A', 'A-4', p_owner_email => 'gone@test.local');
select tests.make_flat('Apartment X', 'B', 'B-1', p_owner_email => 'owner2@test.local');
select tests.make_flat('Apartment Y', 'Main', 'M-1', p_owner_email => 'owner3@test.local');
update auth.users set last_sign_in_at = now() where email like '%@test.local' and email <> 'newbie@test.local';
update auth.users set banned_until = now() + interval '100 years' where email = 'gone@test.local';

-- ------------------------------------------------------------ candidates
select tests.authenticate_as('ba.a@test.local');
select is((select array_agg(email order by email) from public.transfer_candidates('block', (select a from ctx))),
  array['owner1@test.local'], 'only signed-in, active owners of the block other than the admin');

-- ------------------------------------------------------------ who may send
select tests.authenticate_as('owner1@test.local');
select throws_ok($$ select public.request_admin_transfer('block', (select a from ctx), tests.user_id('ba.a@test.local')) $$,
  '42501', 'NOT_ALLOWED', 'an owner cannot send');
select throws_ok($$ select * from public.transfer_candidates('block', (select a from ctx)) $$,
  '42501', 'NOT_ALLOWED', 'an owner cannot list candidates');
select tests.authenticate_as('ba.b@test.local');
select throws_ok($$ select public.request_admin_transfer('block', (select a from ctx), tests.user_id('owner1@test.local')) $$,
  '42501', 'NOT_ALLOWED', 'another block''s admin cannot send');
select tests.authenticate_as('aa.x@test.local');
select throws_ok($$ select public.request_admin_transfer('block', (select a from ctx), tests.user_id('owner1@test.local')) $$,
  '42501', 'NOT_ALLOWED', 'the apartment admin cannot transfer a block''s admin role');
select tests.authenticate_as('super@test.local');
select throws_ok($$ select public.request_admin_transfer('block', (select a from ctx), tests.user_id('owner1@test.local')) $$,
  '42501', 'NOT_ALLOWED', 'the platform admin uses reassignment, not requests');

-- ------------------------------------------------------------ eligibility
select tests.authenticate_as('ba.a@test.local');
select throws_ok($$ select public.request_admin_transfer('block', (select a from ctx), auth.uid()) $$,
  'P0001', 'NOT_ELIGIBLE', 'not to themselves');
select throws_ok($$ select public.request_admin_transfer('block', (select a from ctx), tests.user_id('owner2@test.local')) $$,
  'P0001', 'NOT_ELIGIBLE', 'not to someone in another block');
select throws_ok($$ select public.request_admin_transfer('block', (select a from ctx), tests.user_id('newbie@test.local')) $$,
  'P0001', 'NOT_ELIGIBLE', 'not to someone who never signed in');
select throws_ok($$ select public.request_admin_transfer('block', (select a from ctx), tests.user_id('gone@test.local')) $$,
  'P0001', 'NOT_ELIGIBLE', 'not to someone deactivated');
select throws_ok($$ select public.request_admin_transfer('block', (select a from ctx), tests.user_id('owner3@test.local')) $$,
  'P0001', 'NOT_ELIGIBLE', 'not to someone in another apartment');

-- ------------------------------------------------------------ send, one pending
select lives_ok($$ select public.request_admin_transfer('block', (select a from ctx), tests.user_id('owner1@test.local')) $$,
  'block admin sends a request');
select is((select expires_at - created_at from public.admin_transfer_requests), interval '7 days', 'expires in 7 days');
select throws_ok($$ select public.request_admin_transfer('block', (select a from ctx), tests.user_id('owner1@test.local')) $$,
  'P0001', 'TRANSFER_PENDING', 'a second pending request is refused');
select is((select count(*)::int from public.my_admin_transfers() where direction = 'from'), 1, 'admin sees it as sent');

select tests.authenticate_as('owner1@test.local');
select is((select direction || ':' || other_name || ':' || scope_name from public.my_admin_transfers()),
  'to:Asha Rao:block A', 'member sees who it is from');
select is((select count(*)::int from public.my_notices() where kind = 'transfer_request'), 1, 'member is notified');

-- ------------------------------------------------------------ apartment scope
select tests.authenticate_as('aa.x@test.local');
select lives_ok($$ select public.request_admin_transfer('apartment', (select x from ctx), tests.user_id('owner2@test.local')) $$,
  'apartment admin can offer the apartment role to any owner in the apartment');

-- ------------------------------------------------------------ constraints (superuser)
select tests.clear_authentication();
select throws_ok($$ insert into public.admin_transfer_requests (scope, apartment_id, from_user, to_user, expires_at)
  values ('block', (select x from ctx), tests.user_id('ba.b@test.local'), tests.user_id('owner2@test.local'), now() + interval '7 days') $$,
  '23514', null, 'a block request needs a block');
select throws_ok($$ insert into public.admin_transfer_requests (scope, apartment_id, block_id, from_user, to_user, created_at, expires_at)
  values ('block', (select x from ctx), (select b from ctx), tests.user_id('ba.b@test.local'), tests.user_id('owner2@test.local'), now(), now() + interval '8 days') $$,
  '23514', null, 'expiry must be exactly 7 days');
select throws_ok($$ insert into public.admin_transfer_requests (scope, apartment_id, from_user, to_user, created_at, expires_at)
  values ('floor', (select x from ctx), tests.user_id('ba.b@test.local'), tests.user_id('owner2@test.local'), now(), now() + interval '7 days') $$,
  '23514', null, 'unknown scope refused');

-- ------------------------------------------------------------ RLS
select tests.authenticate_as('owner2@test.local');
select is((select count(*)::int from public.admin_transfer_requests), 1, 'a member sees only requests they are part of');
select tests.authenticate_as('owner3@test.local');
select is((select count(*)::int from public.admin_transfer_requests), 0, 'other apartments see nothing');
select tests.authenticate_as('ba.a@test.local');
select throws_ok($$ update public.admin_transfer_requests set status = 'accepted' $$, '42501', null, 'no direct writes');

select * from finish();
rollback;
