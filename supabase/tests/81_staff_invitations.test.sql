-- T011: staff invitations and claiming (US1, US5).
begin;
select * from no_plan();

select tests.setup_fixture();

-- ------------------------------------------------------------ assign (super admin only)
select tests.authenticate_as('aa.x@test.local');
select throws_ok(
  format($$ select public.assign_apartment_admin(%L, 'new.admin@test.local') $$, tests.apartment_id('Apartment X')),
  '42501', 'NOT_ALLOWED', 'apartment admin cannot assign an apartment admin');
select tests.authenticate_as('ba.a@test.local');
select throws_ok(
  format($$ select public.assign_apartment_admin(%L, 'new.admin@test.local') $$, tests.apartment_id('Apartment X')),
  '42501', 'NOT_ALLOWED', 'block admin cannot assign an apartment admin');
select tests.clear_authentication();

select tests.authenticate_as('super@test.local');
select throws_ok(
  format($$ select public.assign_apartment_admin(%L, 'not-an-email') $$, tests.apartment_id('Apartment Y')),
  'P0001', 'INVALID_EMAIL', 'invalid email refused');
select lives_ok(
  format($$ select public.assign_apartment_admin(%L, ' New.Admin@Test.Local ') $$, tests.apartment_id('Apartment Y')),
  'super admin invites an apartment admin');
select tests.clear_authentication();

select results_eq(
  $$ select email, role, status from public.staff_invitations $$,
  $$ values ('new.admin@test.local', 'apartment_admin', 'pending') $$,
  'invitation stored lowercased and pending');

-- ------------------------------------------------------------ visibility
select tests.authenticate_as('aa.x@test.local');
select is((select count(*)::int from public.staff_invitations), 0,
  'another apartment''s admin cannot read the invitation');
select tests.authenticate_as('aa.y@test.local');
select is((select count(*)::int from public.staff_invitations), 1,
  'the apartment''s own admin can read it');
select throws_ok($$ insert into public.staff_invitations (apartment_id, role, email)
  values (tests.apartment_id('Apartment Y'), 'apartment_admin', 'x@test.local') $$,
  '42501', null, 'invitations cannot be written directly');
select tests.clear_authentication();

-- ------------------------------------------------------------ claim
select tests.create_user('new.admin@test.local');
select tests.authenticate_as('outsider@test.local');
select is(public.claim_staff_invitations(), 0, 'non-matching email claims nothing');
select tests.authenticate_as('new.admin@test.local');
select is(public.claim_staff_invitations(), 1, 'matching confirmed email claims the invitation');
select is(public.claim_staff_invitations(), 0, 'claiming twice is idempotent');
select ok(public.is_apartment_admin(tests.apartment_id('Apartment Y')), 'new user is apartment admin of Y');
select tests.clear_authentication();

select is(
  (select count(*)::int from public.memberships
    where apartment_id = tests.apartment_id('Apartment Y') and role = 'apartment_admin' and ended_at is null),
  1, 'exactly one active apartment admin after replacement');
select isnt(
  (select ended_at from public.memberships where user_id = tests.user_id('aa.y@test.local')), null,
  'the previous apartment admin membership ended');

-- ------------------------------------------------------------ expiry
select tests.authenticate_as('super@test.local');
select public.assign_apartment_admin(tests.apartment_id('Apartment X'), 'late@test.local');
select tests.clear_authentication();
update public.staff_invitations set expires_at = now() - interval '1 minute' where email = 'late@test.local';
select tests.create_user('late@test.local');
select tests.authenticate_as('late@test.local');
select is(public.claim_staff_invitations(), 0, 'expired invitation is not claimed');
select tests.clear_authentication();
select is((select status from public.staff_invitations where email = 'late@test.local'), 'expired',
  'expired invitation is marked expired');

-- ------------------------------------------------------------ suspended apartment grants nothing
select tests.authenticate_as('super@test.local');
select public.set_apartment_status(tests.apartment_id('Apartment X'), 'suspended');
select tests.authenticate_as('aa.x@test.local');
select ok(not public.is_apartment_admin(tests.apartment_id('Apartment X')),
  'suspended apartment: admin helper is false');
select is((select count(*)::int from public.blocks), 0, 'suspended apartment: blocks not readable');
select tests.clear_authentication();

select * from finish();
rollback;
