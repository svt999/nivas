-- 014 T005: secretary role and secretary_permissions constraints, RLS and the permission check.
begin;
select * from no_plan();

select tests.setup_fixture();
create temp table ctx as
  select tests.block_id('Apartment X', 'A') as a, tests.block_id('Apartment X', 'B') as b,
         tests.apartment_id('Apartment X') as x;
grant select on ctx to authenticated;

select tests.make_flat('Apartment X', 'A', 'A-1', p_owner_email => 'owner1@test.local');
select tests.make_flat('Apartment X', 'A', 'A-2', p_owner_email => 'owner2@test.local');

-- ------------------------------------------------------------ memberships
select lives_ok($$ select tests.make_secretary('owner1@test.local', 'Apartment X', 'A', array['readings']) $$,
  'a secretary membership with permissions is created');
select throws_ok($$ select tests.make_membership('owner2@test.local', 'secretary', 'Apartment X', 'A') $$,
  '23505', null, 'only one active secretary per block');
select throws_ok($$ insert into public.memberships (user_id, apartment_id, block_id, flat_id, role)
    values (tests.user_id('owner2@test.local'), (select x from ctx), (select a from ctx),
            tests.flat_id('Apartment X', 'A', 'A-2'), 'secretary') $$,
  '23514', null, 'a secretary membership cannot carry a flat');
select throws_ok($$ insert into public.memberships (user_id, apartment_id, block_id, role)
    values (tests.user_id('owner2@test.local'), (select x from ctx), null, 'secretary') $$,
  '23514', null, 'a secretary membership needs a block');
select throws_ok($$ select tests.make_membership('owner2@test.local', 'treasurer', 'Apartment X', 'A') $$,
  '23514', null, 'unknown roles are still refused');

-- ------------------------------------------------------------ secretary_permissions
create temp table m2 as
  select tests.make_membership('owner2@test.local', 'secretary', 'Apartment X', 'B') as id;
select throws_ok($$ insert into public.secretary_permissions
    (membership_id, block_id, apartment_id, appointed_by, can_readings)
    values ((select id from m2), (select b from ctx), (select x from ctx), tests.user_id('ba.b@test.local'), false) $$,
  '23514', null, 'at least one permission is required');
select throws_ok($$ insert into public.secretary_permissions
    (membership_id, block_id, apartment_id, appointed_by, end_reason)
    values ((select id from m2), (select b from ctx), (select x from ctx), tests.user_id('ba.b@test.local'), 'other') $$,
  '23514', null, 'unknown end reason refused');
select throws_ok(format($$ insert into public.secretary_permissions
    (membership_id, block_id, apartment_id, appointed_by, end_reason)
    values ((select id from m2), (select b from ctx), (select x from ctx), tests.user_id('ba.b@test.local'), %L) $$,
    repeat('r', 21)),
  '23514', null, 'end reason over 20 characters refused');
select throws_ok($$ insert into public.secretary_permissions
    (membership_id, block_id, apartment_id, appointed_by)
    values ((select id from public.memberships where role = 'owner' limit 1), (select a from ctx),
            (select x from ctx), tests.user_id('ba.a@test.local')) $$,
  'P0001', 'INVALID_ROLE', 'permissions must point at a secretary membership');
select throws_ok($$ insert into public.secretary_permissions
    (membership_id, block_id, apartment_id, appointed_by)
    values ((select id from m2), (select a from ctx), (select x from ctx), tests.user_id('ba.b@test.local')) $$,
  'P0001', 'INVALID_ROLE', 'permissions must match the membership block');

-- ------------------------------------------------------------ RLS and direct writes
select tests.authenticate_as('owner1@test.local');
select is((select count(*)::int from public.secretary_permissions), 1, 'the secretary reads their own row');
select throws_ok($$ update public.secretary_permissions set can_bills = true $$, '42501', null,
  'no direct update');
select throws_ok($$ delete from public.secretary_permissions $$, '42501', null, 'no direct delete');

select tests.authenticate_as('owner2@test.local');
select is((select count(*)::int from public.secretary_permissions
            where block_id = (select a from ctx)), 0, 'other owners cannot read it');

select tests.authenticate_as('ba.a@test.local');
select is((select count(*)::int from public.secretary_permissions
            where block_id = (select a from ctx)), 1, 'the block admin reads it');

-- ------------------------------------------------------------ permission check
select tests.authenticate_as('owner1@test.local');
select ok(public.secretary_can((select a from ctx), 'readings'), 'secretary has readings');
select ok(not public.secretary_can((select a from ctx), 'tankers'), 'secretary lacks tankers');
select ok(not public.secretary_can((select b from ctx), 'readings'), 'not in another block');
select ok(not public.secretary_can((select a from ctx), 'close_month'), 'unknown permission is false');
select ok(not public.is_block_admin((select a from ctx)), 'a secretary is not a block admin');

select tests.authenticate_as('owner3@test.local');
select ok(not public.secretary_can((select a from ctx), 'readings'), 'false for non-secretaries');

select tests.authenticate_as('ba.a@test.local');
select ok(public.can_block_task((select a from ctx), 'bills'), 'the admin can do every task');
select ok(not public.secretary_can((select a from ctx), 'readings'), 'the admin is not the secretary');

select * from finish();
rollback;
