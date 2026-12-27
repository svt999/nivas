-- T037: owner invitations, claiming, and owner replacement (FR-012–FR-017; research R9, R11).
begin;
select * from no_plan();

select tests.setup_fixture();
select tests.create_user('newowner@test.local');
select tests.create_user('twohomes@test.local');
-- An account whose email was never confirmed must not be able to claim.
insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
        'unconfirmed@test.local', null, '{}', '{}', now(), now());

select tests.make_flat('Apartment X', 'A', 'A-101', 'Ravi', 'owner1@test.local');
select tests.make_flat('Apartment X', 'A', 'A-102', 'Sita', 'owner2@test.local', '+919876543210',
                       p_owner_email => 'owner2@test.local');
select tests.make_flat('Apartment X', 'A', 'A-103', 'No Email');
select tests.make_flat('Apartment X', 'A', 'A-104', 'Mohan', 'owner4@test.local',
                       p_owner_email => 'owner4@test.local');
select tests.make_flat('Apartment X', 'A', 'A-105', 'Leela', 'outsider@test.local',
                       p_owner_email => 'outsider@test.local');
select tests.make_flat('Apartment X', 'B', 'B-201', 'Two Homes', 'twohomes@test.local');
select tests.make_flat('Apartment Y', 'Main', 'M-1', 'Two Homes', 'twohomes@test.local');
select tests.make_flat('Apartment X', 'A', 'A-106', 'Unconfirmed', 'unconfirmed@test.local');

-- ------------------------------------------------------ prepare_owner_invitation
select tests.authenticate_as('ba.a@test.local');
select results_eq(
  format($$ select email, expires_at = now() + interval '7 days', flat_number, apartment_name, block_name
            from public.prepare_owner_invitation(%L) $$, tests.flat_id('Apartment X', 'A', 'A-101')),
  $$ values ('owner1@test.local', true, 'A-101', 'Apartment X', 'A') $$,
  'block admin prepares an invitation that expires in 7 days');
select results_eq(
  $$ select status, email from public.owner_invitations $$,
  $$ values ('pending', 'owner1@test.local') $$,
  'one pending invitation row is stored');
select throws_ok(
  format($$ select * from public.prepare_owner_invitation(%L) $$, tests.flat_id('Apartment X', 'A', 'A-101')),
  'P0001', 'TOO_SOON', 'a resend within 60 seconds is refused');
select throws_ok(
  format($$ select * from public.prepare_owner_invitation(%L) $$, tests.flat_id('Apartment X', 'A', 'A-103')),
  'P0001', 'NO_EMAIL', 'a flat without an email cannot be invited');

select tests.authenticate_as('aa.x@test.local');
select lives_ok(
  format($$ select * from public.prepare_owner_invitation(%L) $$, tests.flat_id('Apartment X', 'B', 'B-201')),
  'apartment admin can invite in any block of the apartment');

select tests.authenticate_as('ba.b@test.local');
select throws_ok(
  format($$ select * from public.prepare_owner_invitation(%L) $$, tests.flat_id('Apartment X', 'A', 'A-101')),
  '42501', 'NOT_ALLOWED', 'block admin of another block cannot invite');
select tests.authenticate_as('aa.y@test.local');
select throws_ok(
  format($$ select * from public.prepare_owner_invitation(%L) $$, tests.flat_id('Apartment X', 'A', 'A-101')),
  '42501', 'NOT_ALLOWED', 'admin of another apartment cannot invite');
select tests.authenticate_as('owner2@test.local');
select throws_ok(
  format($$ select * from public.prepare_owner_invitation(%L) $$, tests.flat_id('Apartment X', 'A', 'A-101')),
  '42501', 'NOT_ALLOWED', 'an owner cannot invite');

-- ------------------------------------------------------------------ RLS
select tests.authenticate_as('ba.a@test.local');
select is((select count(*)::int from public.owner_invitations), 1, 'block admin A sees only block A invitations');
select tests.authenticate_as('aa.x@test.local');
select is((select count(*)::int from public.owner_invitations), 2, 'apartment admin sees invitations in every block');
select tests.authenticate_as('ba.b@test.local');
select is((select count(*)::int from public.owner_invitations
           where block_id = tests.block_id('Apartment X', 'A')), 0, 'block admin B reads 0 block A invitations');
select tests.authenticate_as('aa.y@test.local');
select is((select count(*)::int from public.owner_invitations), 0, 'other apartment reads 0 invitations');
select tests.authenticate_as('owner2@test.local');
select is((select count(*)::int from public.owner_invitations), 0, 'owners read 0 invitations');
select tests.authenticate_as('super@test.local');
select is((select count(*)::int from public.owner_invitations), 0, 'super admin reads 0 invitations');

select tests.authenticate_as('ba.b@test.local');
select throws_ok(
  format($$ insert into public.owner_invitations (flat_id, apartment_id, block_id, email, invited_by)
            values (%L, %L, %L, 'x@test.local', %L) $$,
         tests.flat_id('Apartment X', 'A', 'A-103'), tests.apartment_id('Apartment X'),
         tests.block_id('Apartment X', 'A'), tests.user_id('ba.b@test.local')),
  '42501', null, 'block admin B cannot insert an invitation into block A');
select is(tests.rows_affected(format($$ update public.owner_invitations set status = 'cancelled' where block_id = %L $$,
                                     tests.block_id('Apartment X', 'A'))), 0,
  'block admin B cannot change block A invitations');

-- One pending invitation per flat.
select tests.clear_authentication();
select throws_ok(
  format($$ insert into public.owner_invitations (flat_id, apartment_id, block_id, email, invited_by)
            values (%L, %L, %L, 'again@test.local', %L) $$,
         tests.flat_id('Apartment X', 'A', 'A-101'), tests.apartment_id('Apartment X'),
         tests.block_id('Apartment X', 'A'), tests.user_id('ba.a@test.local')),
  '23505', null, 'a second pending invitation for the same flat is refused');

-- Resend after 60 s refreshes the same row; a pending invite to an old email is cancelled.
update public.owner_invitations set sent_at = now() - interval '2 minutes', email = 'old@test.local'
 where flat_id = tests.flat_id('Apartment X', 'A', 'A-101');
select tests.authenticate_as('ba.a@test.local');
select lives_ok(
  format($$ select * from public.prepare_owner_invitation(%L) $$, tests.flat_id('Apartment X', 'A', 'A-101')),
  'resend after 60 seconds is allowed');
select results_eq(
  format($$ select status, email from public.owner_invitations where flat_id = %L order by status $$,
         tests.flat_id('Apartment X', 'A', 'A-101')),
  $$ values ('cancelled', 'old@test.local'), ('pending', 'owner1@test.local') $$,
  'the invitation to the old email is cancelled and a new one is pending');
update public.owner_invitations set sent_at = now() - interval '2 minutes'
 where flat_id = tests.flat_id('Apartment X', 'A', 'A-101') and status = 'pending';
select lives_ok(
  format($$ select * from public.prepare_owner_invitation(%L) $$, tests.flat_id('Apartment X', 'A', 'A-101')),
  'resend to the same email');
select is((select count(*)::int from public.owner_invitations
           where flat_id = tests.flat_id('Apartment X', 'A', 'A-101') and status = 'pending'), 1,
  'resend to the same email refreshes the existing row');

select ok(exists (select 1 from public.audit_log where table_name = 'owner_invitations' and action = 'insert'),
  'invitation changes are audited');

-- ------------------------------------------------------------ flat_admin_list status
select results_eq(
  $$ select flat_number, invitation_status from public.flat_admin_list
     where flat_number in ('A-101', 'A-102', 'A-103') order by flat_number $$,
  $$ values ('A-101', 'invited'), ('A-102', 'joined'), ('A-103', 'not_invited') $$,
  'invitation status: invited, joined, not invited');
select tests.clear_authentication();
update public.owner_invitations set expires_at = now() - interval '1 second'
 where flat_id = tests.flat_id('Apartment X', 'A', 'A-101') and status = 'pending';
select tests.authenticate_as('ba.a@test.local');
select is((select invitation_status from public.flat_admin_list where flat_number = 'A-101'), 'invite_expired',
  'a pending invitation past its expiry shows as expired');

-- ---------------------------------------------------------------- claim
select tests.authenticate_as('owner1@test.local');
select is(public.claim_owner_invitations(), 0, 'an expired invitation cannot be claimed');
select is((select count(*)::int from public.flats), 0, 'owner has no access after an expired invitation');
select tests.clear_authentication();
select is((select status from public.owner_invitations
           where flat_id = tests.flat_id('Apartment X', 'A', 'A-101') and email = 'owner1@test.local'),
  'expired', 'claiming marks the stale invitation expired');
update public.owner_invitations set status = 'pending', expires_at = now() + interval '7 days'
 where flat_id = tests.flat_id('Apartment X', 'A', 'A-101') and email = 'owner1@test.local';

select tests.authenticate_as('owner1@test.local');
select is(public.claim_owner_invitations(), 1, 'owner claims the pending invitation');
select results_eq(
  $$ select role, flat_id from public.memberships where user_id = auth.uid() and ended_at is null $$,
  format($$ values ('owner', %L::uuid) $$, tests.flat_id('Apartment X', 'A', 'A-101')),
  'an owner membership is created for the flat');
select ok((select count(*) from public.flats) > 0, 'the joined owner can read flats in their block');
select is((select count(*)::int from public.flat_owner_contacts), 0, 'the joined owner cannot read contacts');
select is(public.claim_owner_invitations(), 0, 'claiming again does nothing');
select is((select count(*)::int from public.memberships where user_id = auth.uid()), 1, 'still one membership');
select tests.clear_authentication();
select results_eq(
  format($$ select status, accepted_by, accepted_at is not null from public.owner_invitations
            where flat_id = %L and status <> 'cancelled' $$, tests.flat_id('Apartment X', 'A', 'A-101')),
  format($$ values ('accepted', %L::uuid, true) $$, tests.user_id('owner1@test.local')),
  'the invitation is marked accepted');

-- Same email in two apartments joins both.
insert into public.owner_invitations (flat_id, apartment_id, block_id, email, invited_by)
values (tests.flat_id('Apartment Y', 'Main', 'M-1'), tests.apartment_id('Apartment Y'),
        tests.block_id('Apartment Y', 'Main'), 'twohomes@test.local', tests.user_id('aa.y@test.local'));
select tests.authenticate_as('twohomes@test.local');
select is(public.claim_owner_invitations(), 2, 'one email joins flats in two apartments');
select is((select count(distinct apartment_id)::int from public.flats), 2, 'the owner can read both apartments');

-- Unconfirmed email cannot claim.
select tests.clear_authentication();
insert into public.owner_invitations (flat_id, apartment_id, block_id, email, invited_by)
values (tests.flat_id('Apartment X', 'A', 'A-106'), tests.apartment_id('Apartment X'),
        tests.block_id('Apartment X', 'A'), 'unconfirmed@test.local', tests.user_id('ba.a@test.local'));
select tests.authenticate_as('unconfirmed@test.local');
select is(public.claim_owner_invitations(), 0, 'an unconfirmed email cannot claim');

-- ------------------------------------------------------- owner replacement (R11)
select tests.authenticate_as('ba.a@test.local');
select lives_ok(
  format($$ select public.update_flat(%L, 'A-102', 'Sita Devi', 'owner2@test.local', '9876543210') $$,
         tests.flat_id('Apartment X', 'A', 'A-102')),
  'name-only edit (mobile written in another format)');
select tests.authenticate_as('owner2@test.local');
select ok((select count(*) from public.flats) > 0, 'a name-only edit keeps the owner''s access');

select tests.authenticate_as('ba.a@test.local');
select lives_ok(
  format($$ select public.update_flat(%L, 'A-102', 'Sita Devi', 'owner2@test.local', '9123456789') $$,
         tests.flat_id('Apartment X', 'A', 'A-102')),
  'changing the mobile number');
select tests.authenticate_as('owner2@test.local');
select is((select count(*)::int from public.flats), 0, 'a new mobile number ends the old owner''s access');
select tests.clear_authentication();
select ok((select ended_at is not null from public.memberships
           where user_id = tests.user_id('owner2@test.local') and role = 'owner'),
  'the owner membership is ended, not deleted');

-- Empty -> value is not a replacement; changing the email is.
select tests.authenticate_as('ba.a@test.local');
select lives_ok(
  format($$ select public.update_flat(%L, 'A-104', 'Mohan', 'owner4@test.local', '9988776655') $$,
         tests.flat_id('Apartment X', 'A', 'A-104')),
  'adding a mobile where none existed');
select tests.authenticate_as('owner4@test.local');
select ok((select count(*) from public.flats) > 0, 'adding a missing mobile keeps access');

select tests.clear_authentication();
insert into public.owner_invitations (flat_id, apartment_id, block_id, email, invited_by)
values (tests.flat_id('Apartment X', 'A', 'A-104'), tests.apartment_id('Apartment X'),
        tests.block_id('Apartment X', 'A'), 'owner4@test.local', tests.user_id('ba.a@test.local'));
select tests.authenticate_as('ba.a@test.local');
select lives_ok(
  format($$ select public.update_flat(%L, 'A-104', 'New Owner', 'newowner@test.local', '9988776655') $$,
         tests.flat_id('Apartment X', 'A', 'A-104')),
  'changing the email');
select tests.authenticate_as('owner4@test.local');
select is((select count(*)::int from public.flats), 0, 'a new email ends the old owner''s access');
select tests.authenticate_as('ba.a@test.local');
select is((select count(*)::int from public.owner_invitations
           where flat_id = tests.flat_id('Apartment X', 'A', 'A-104') and status = 'pending'), 0,
  'pending invitations are cancelled when the email changes');

select lives_ok(
  format($$ select public.update_flat(%L, 'A-105', 'Leela', null, null) $$,
         tests.flat_id('Apartment X', 'A', 'A-105')),
  'clearing the email');
select tests.authenticate_as('outsider@test.local');
select is((select count(*)::int from public.flats), 0, 'clearing the email ends the owner''s access');

select * from finish();
rollback;
