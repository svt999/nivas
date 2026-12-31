-- 017 T016: inviting a tenant and joining.
begin;
select * from no_plan();

select tests.setup_fixture();
create temp table ctx as
  select tests.block_id('Apartment X', 'A') as a, tests.block_id('Apartment X', 'B') as b,
         tests.apartment_id('Apartment X') as apt;
grant select on ctx to authenticated;

select tests.create_user('tara@test.local');
select tests.make_flat('Apartment X', 'A', 'A-1', 'Ravi', 'owner1@test.local', p_owner_email => 'owner1@test.local');
select tests.make_flat('Apartment X', 'A', 'A-2', 'Sita', 'owner2@test.local', p_owner_email => 'owner2@test.local');
create temp table t as select tests.make_tenancy(tests.flat_id('Apartment X', 'A', 'A-1'), 'Tara', 'tara@test.local') as t1,
  tests.make_tenancy(tests.flat_id('Apartment X', 'A', 'A-2'), 'Uma') as t2,
  tests.flat_id('Apartment X', 'A', 'A-1') as f1;
grant select on t to authenticated;

select tests.authenticate_as('owner2@test.local');
select throws_ok($$ select * from public.prepare_tenant_invitation((select t1 from t)) $$, '42501', 'NOT_ALLOWED', 'another owner cannot invite');
select throws_ok($$ select * from public.prepare_tenant_invitation((select t2 from t)) $$, 'P0001', 'NO_EMAIL', 'no email, no invitation');
select tests.authenticate_as('owner1@test.local');
select results_eq($$ select email, expires_at = now() + interval '7 days', flat_number, apartment_name, block_name
  from public.prepare_tenant_invitation((select t1 from t)) $$,
  $$ values ('tara@test.local', true, 'A-1', 'Apartment X', 'A') $$, 'the owner invites for 7 days');
select throws_ok($$ select * from public.prepare_tenant_invitation((select t1 from t)) $$, 'P0001', 'TOO_SOON', 'no resend within 60 seconds');
select is((select invitation_status from public.flat_tenancy((select f1 from t))), 'invited', 'status is invited');

-- Resend after a minute keeps one pending row.
select tests.clear_authentication();
update public.tenant_invitations set sent_at = now() - interval '2 minutes';
select tests.authenticate_as('ba.a@test.local');
select lives_ok($$ select * from public.prepare_tenant_invitation((select t1 from t)) $$, 'the admin resends');
select is((select count(*)::int from public.tenant_invitations), 1, 'the same invitation is reused');

-- Expiry
select tests.clear_authentication();
update public.tenant_invitations set sent_at = now() - interval '8 days', expires_at = now() - interval '1 day';
select tests.authenticate_as('owner1@test.local');
select is((select invitation_status from public.flat_tenancy((select f1 from t))), 'invite_expired', 'shown as expired after 7 days');
select tests.authenticate_as('tara@test.local');
select is((select joined from public.claim_tenant_invitations()), 0, 'an expired invitation cannot be claimed');
select tests.clear_authentication();
select is((select status from public.tenant_invitations), 'expired', 'and is marked expired');

-- A changed email cancels the open invitation.
select tests.authenticate_as('owner1@test.local');
select lives_ok($$ select * from public.prepare_tenant_invitation((select t1 from t)) $$, 'invited again');
select public.update_tenancy((select t1 from t), 'Tara', 'other@test.local', null, 'tenant');
select tests.authenticate_as('tara@test.local');
select is((select joined from public.claim_tenant_invitations()), 0, 'the old email can no longer join');
select tests.authenticate_as('owner1@test.local');
select is((select invitation_status from public.flat_tenancy((select f1 from t))), 'not_invited', 'the new email is not invited yet');
select public.update_tenancy((select t1 from t), 'Tara', 'tara@test.local', null, 'tenant');
select public.prepare_tenant_invitation((select t1 from t));

-- Joining
select tests.authenticate_as('outsider@test.local');
select results_eq($$ select joined, blocked from public.claim_tenant_invitations() $$, $$ values (0, '[]'::jsonb) $$, 'someone else joins nothing');
select tests.authenticate_as('tara@test.local');
select results_eq($$ select joined, blocked from public.claim_tenant_invitations() $$, $$ values (1, '[]'::jsonb) $$, 'the invited person joins');
select results_eq($$ select role, flat_id from public.memberships where user_id = auth.uid() and ended_at is null $$,
  $$ select 'tenant'::text, f1 from t $$, 'linked to the right flat');
select is((select invitation_status from public.flat_tenancy((select f1 from t))), 'joined', 'status is joined');
select is((select joined from public.claim_tenant_invitations()), 0, 'claiming twice does nothing');
select tests.authenticate_as('owner1@test.local');
select throws_ok($$ select * from public.prepare_tenant_invitation((select t1 from t)) $$, 'P0001', 'INVALID_STATE', 'a joined tenant is not invited again');

-- Someone who became an admin after being invited is refused, and the invitation is kept.
select public.end_tenancy((select t1 from t));
select tests.clear_authentication();
create temp table t3 as select tests.make_tenancy((select f1 from t), 'Zed', 'zed@test.local') as id;
grant select on t3 to authenticated;
select tests.create_user('zed@test.local');
select tests.authenticate_as('owner1@test.local');
select public.prepare_tenant_invitation((select id from t3));
select tests.clear_authentication();
select tests.make_membership('zed@test.local', 'secretary', 'Apartment X', 'A');
select tests.authenticate_as('zed@test.local');
select results_eq($$ select joined, blocked from public.claim_tenant_invitations() $$,
  $$ values (0, '[{"block_name": "A", "flat_number": "A-1"}]'::jsonb) $$, 'refused with the flat named');
select tests.clear_authentication();
select is((select status from public.tenant_invitations where tenancy_id = (select id from t3)), 'pending', 'the invitation stays open');
update public.tenant_invitations set sent_at = now() - interval '2 minutes' where status = 'pending';
select tests.authenticate_as('owner1@test.local');
select throws_ok($$ select * from public.prepare_tenant_invitation((select id from t3)) $$, 'P0001', 'TENANT_HAS_ROLE', 'a resend explains the reason');
select tests.clear_authentication();
update public.memberships set ended_at = now() where user_id = tests.user_id('zed@test.local');
select tests.authenticate_as('zed@test.local');
select is((select joined from public.claim_tenant_invitations()), 1, 'joins once the role is gone');

-- A secretary whose end date has passed no longer blocks a tenancy.
select tests.clear_authentication();
select tests.create_user('past@test.local');
select tests.make_secretary('past@test.local', 'Apartment X', 'B', array['bills'], public.today_ist() - 1);
select tests.make_flat('Apartment X', 'B', 'B-1', 'Bina');
create temp table fb as select tests.flat_id('Apartment X', 'B', 'B-1') as id;
grant select on fb to authenticated;
select tests.authenticate_as('ba.b@test.local');
select lives_ok($$ select public.start_tenancy((select id from fb), 'Past', 'past@test.local') $$, 'an expired secretary may rent');

select * from finish();
rollback;
