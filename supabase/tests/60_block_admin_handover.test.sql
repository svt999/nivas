-- T069: block admin handover (US6, FR-030–FR-033; research R21).
begin;
select * from no_plan();

select tests.setup_fixture();
select tests.create_user('newadmin@test.local');
select tests.create_user('nextb@test.local');

-- Block A: ba.a is block admin and owns A-101. owner1 owns A-102. A-103 has no owner.
-- A-104 has two joined owners. Block B: ba.b is block admin and owns B-201; owner4 owns B-202.
select tests.make_flat('Apartment X', 'A', 'A-101', 'Admin A', 'ba.a@test.local', p_owner_email => 'ba.a@test.local');
select tests.make_flat('Apartment X', 'A', 'A-102', 'Owner One', 'owner1@test.local', p_owner_email => 'owner1@test.local');
select tests.make_flat('Apartment X', 'A', 'A-103', 'Nobody');
select tests.make_flat('Apartment X', 'A', 'A-104', 'Two Owners', 'owner2@test.local', p_owner_email => 'owner2@test.local');
select tests.make_membership('owner3@test.local', 'owner', 'Apartment X', 'A', tests.flat_id('Apartment X', 'A', 'A-104'));
select tests.make_flat('Apartment X', 'B', 'B-201', 'Admin B', 'ba.b@test.local', p_owner_email => 'ba.b@test.local');
select tests.make_flat('Apartment X', 'B', 'B-202', 'Owner Four', 'owner4@test.local', p_owner_email => 'owner4@test.local');
-- Feature 013: only members who have signed in can be offered the admin role.
update auth.users set last_sign_in_at = now() where email like '%@test.local';

create function pg_temp.active_roles(p_email text)
returns text language sql security definer as $$
  select coalesce(string_agg(m.role || coalesce(':' || f.flat_number, ''), ',' order by m.role, f.flat_number), '')
    from public.memberships m left join public.flats f on f.id = m.flat_id
   where m.user_id = tests.user_id(p_email) and m.ended_at is null
$$;
create function pg_temp.block_admin(p_block text)
returns text language sql security definer as $$
  select string_agg(u.email, ',') from public.memberships m join auth.users u on u.id = m.user_id
   where m.block_id = tests.block_id('Apartment X', p_block) and m.role = 'block_admin' and m.ended_at is null
$$;
create function pg_temp.pending(p_block text)
returns text language sql security definer as $$
  select coalesce(string_agg(flat_number, ',' order by flat_number), '') from public.flats
   where block_id = tests.block_id('Apartment X', p_block) and admin_transfer_pending
$$;

-- ------------------------------------------------------------------ one admin per block
select throws_ok(
  $$ select tests.make_membership('owner1@test.local', 'block_admin', 'Apartment X', 'A') $$,
  '23505', null, 'a second active block admin in the same block is refused');

-- ------------------------------------------------------------------ who may hand over
select tests.authenticate_as('owner1@test.local');
select throws_ok(format($$ select public.transfer_block_admin(%L) $$, tests.flat_id('Apartment X', 'A', 'A-102')),
  '42501', 'NOT_ALLOWED', 'an owner cannot hand over the admin role');
select tests.authenticate_as('ba.b@test.local');
select throws_ok(format($$ select public.transfer_block_admin(%L) $$, tests.flat_id('Apartment X', 'A', 'A-102')),
  '42501', 'NOT_ALLOWED', 'another block''s admin cannot hand over block A');
select tests.authenticate_as('aa.y@test.local');
select throws_ok(format($$ select public.transfer_block_admin(%L) $$, tests.flat_id('Apartment X', 'A', 'A-102')),
  '42501', 'NOT_ALLOWED', 'another apartment''s admin cannot hand over block A');
select tests.authenticate_as('super@test.local');
select throws_ok(format($$ select public.transfer_block_admin(%L) $$, tests.flat_id('Apartment X', 'A', 'A-102')),
  '42501', 'NOT_ALLOWED', 'the super admin cannot hand over block A');

select tests.authenticate_as('ba.a@test.local');
select throws_ok(format($$ select public.transfer_block_admin(%L) $$, tests.flat_id('Apartment X', 'A', 'A-103')),
  'P0001', 'NOT_A_JOINED_OWNER', 'a flat with no joined owner cannot become admin');
select throws_ok(format($$ select public.transfer_block_admin(%L) $$, tests.flat_id('Apartment X', 'A', 'A-104')),
  'P0001', 'NOT_A_JOINED_OWNER', 'a flat with two joined owners is ambiguous');

-- ------------------------------------------------------------------ handover is a request (feature 013)
select tests.authenticate_as('aa.x@test.local');
select throws_ok(format($$ select public.transfer_block_admin(%L) $$, tests.flat_id('Apartment X', 'A', 'A-102')),
  '42501', 'NOT_ALLOWED', 'the apartment admin cannot take an occupied block admin role away');
select tests.authenticate_as('ba.a@test.local');
select lives_ok(format($$ select public.transfer_block_admin(%L) $$, tests.flat_id('Apartment X', 'A', 'A-102')),
  'the block admin asks A-102''s owner to take over');
select is(pg_temp.block_admin('A'), 'ba.a@test.local', 'nothing changes until the request is accepted');
select tests.authenticate_as('owner1@test.local');
select is(public.accept_admin_transfer((select id from public.admin_transfer_requests where status = 'pending')),
  'accepted', 'owner1 accepts');
select is(pg_temp.block_admin('A'), 'owner1@test.local', 'owner1 is now the only block admin of A');
select is(pg_temp.active_roles('ba.a@test.local'), 'owner:A-101', 'the old admin keeps only their owner role');
select is(pg_temp.active_roles('owner1@test.local'), 'block_admin,owner:A-102', 'the new admin is admin and owner');
select is(pg_temp.active_roles('aa.x@test.local'), 'apartment_admin', 'the apartment admin role is untouched');

select tests.authenticate_as('ba.a@test.local');
select ok((select count(*) from public.flats) > 0, 'the old admin can still read their block as an owner');
select is((select count(*)::int from public.flat_owner_contacts), 0, 'the old admin can no longer read contacts');
select throws_ok(format($$ select public.transfer_block_admin(%L) $$, tests.flat_id('Apartment X', 'A', 'A-101')),
  '42501', 'NOT_ALLOWED', 'the old admin can no longer hand over');

-- ------------------------------------------------------------------ handover by the current block admin
select tests.authenticate_as('owner1@test.local');
select lives_ok(format($$ select public.transfer_block_admin(%L) $$, tests.flat_id('Apartment X', 'A', 'A-101')),
  'the current block admin asks A-101''s owner to take the role back');
select tests.authenticate_as('ba.a@test.local');
select is(public.accept_admin_transfer((select id from public.admin_transfer_requests where status = 'pending')),
  'accepted', 'ba.a accepts');
select is(pg_temp.block_admin('A'), 'ba.a@test.local', 'ba.a is block admin again');
select is(pg_temp.active_roles('owner1@test.local'), 'owner:A-102', 'owner1 is a plain owner again');

select tests.authenticate_as('aa.x@test.local');
select results_eq(
  $$ select flat_number, owner_is_block_admin from public.flat_admin_list
     where block_id = tests.block_id('Apartment X', 'A') and flat_number in ('A-101', 'A-102') order by 1 $$,
  $$ values ('A-101', true), ('A-102', false) $$,
  'the admin list marks the flat whose owner is block admin');

-- ------------------------------------------------------------------ the admin's own flat changes hands
select lives_ok(
  format($$ select public.update_flat(%L, 'A-101', 'New Admin', 'newadmin@test.local', null) $$,
         tests.flat_id('Apartment X', 'A', 'A-101')),
  'the apartment admin records a new owner for the block admin''s flat');
select is(pg_temp.active_roles('ba.a@test.local'), '', 'the replaced admin loses both owner and admin roles');
select is(pg_temp.block_admin('A'), null, 'block A has no block admin for now');
select is(pg_temp.pending('A'), 'A-101', 'A-101 is marked to pass the admin role on');
select is(pg_temp.active_roles('aa.x@test.local'), 'apartment_admin', 'the apartment admin role is untouched');

select tests.clear_authentication();
insert into public.owner_invitations (flat_id, apartment_id, block_id, email, invited_by)
values (tests.flat_id('Apartment X', 'A', 'A-101'), tests.apartment_id('Apartment X'),
        tests.block_id('Apartment X', 'A'), 'newadmin@test.local', tests.user_id('aa.x@test.local'));
select tests.authenticate_as('newadmin@test.local');
select is(public.claim_owner_invitations(), 1, 'the new owner joins');
select is(pg_temp.active_roles('newadmin@test.local'), 'block_admin,owner:A-101',
  'the new owner of the admin''s flat becomes block admin on joining');
select is(pg_temp.pending('A'), '', 'the flag is cleared');

-- ------------------------------------------------------------------ someone else appointed first
select tests.authenticate_as('aa.x@test.local');
select lives_ok(
  format($$ select public.update_flat(%L, 'B-201', 'Next B', 'nextb@test.local', null) $$,
         tests.flat_id('Apartment X', 'B', 'B-201')),
  'block B''s admin flat gets a new owner');
select is(pg_temp.pending('B'), 'B-201', 'B-201 is marked');
select lives_ok(format($$ select public.transfer_block_admin(%L) $$, tests.flat_id('Apartment X', 'B', 'B-202')),
  'the apartment admin appoints owner4 before the new owner joins');
select is(pg_temp.pending('B'), '', 'a handover clears every flag in the block');

select tests.clear_authentication();
update public.flats set admin_transfer_pending = true where id = tests.flat_id('Apartment X', 'B', 'B-201');
insert into public.owner_invitations (flat_id, apartment_id, block_id, email, invited_by)
values (tests.flat_id('Apartment X', 'B', 'B-201'), tests.apartment_id('Apartment X'),
        tests.block_id('Apartment X', 'B'), 'nextb@test.local', tests.user_id('aa.x@test.local'));
select tests.authenticate_as('nextb@test.local');
select is(public.claim_owner_invitations(), 1, 'the new owner of B-201 joins');
select is(pg_temp.active_roles('nextb@test.local'), 'owner:B-201',
  'they do not become admin while the block already has one');
select is(pg_temp.block_admin('B'), 'owner4@test.local', 'owner4 stays block admin');

-- ------------------------------------------------------------------ audit
select tests.clear_authentication();
select ok(exists (select 1 from public.audit_log
                   where table_name = 'memberships' and action = 'insert'
                     and new_values ->> 'role' = 'block_admin' and actor_id = tests.user_id('owner1@test.local')),
  'taking over the block admin role is audited');
select ok(exists (select 1 from public.audit_log
                   where table_name = 'memberships' and action = 'update'
                     and new_values ? 'ended_at' and actor_id = tests.user_id('aa.x@test.local')),
  'ending a role is audited');

select * from finish();
rollback;
