-- 014 T006, T013: appoint, change and remove the secretary. Only the block's own admin; eligibility;
-- choices; replacing; notices; the owner role is kept.
begin;
select * from no_plan();

select tests.setup_fixture();
create temp table ctx as
  select tests.block_id('Apartment X', 'A') as a, tests.block_id('Apartment X', 'B') as b;
grant select on ctx to authenticated;

select tests.make_flat('Apartment X', 'A', 'A-1', 'Ravi K', p_owner_email => 'owner1@test.local');
select tests.make_flat('Apartment X', 'A', 'A-2', 'Meena', p_owner_email => 'owner2@test.local');
select tests.make_flat('Apartment X', 'A', 'A-3', 'Never', p_owner_email => 'owner3@test.local');
select tests.make_flat('Apartment X', 'B', 'B-1', 'Bee', p_owner_email => 'owner4@test.local');
-- owner3 has never signed in; everyone else has.
update auth.users set last_sign_in_at = now()
 where email like '%@test.local' and email <> 'owner3@test.local';

-- ================================================================ who may appoint
select tests.authenticate_as('aa.x@test.local');
select throws_ok($$ select public.appoint_secretary((select a from ctx), tests.user_id('owner1@test.local'),
    true, false, false, false, false) $$, '42501', null, 'the apartment admin cannot appoint');
select throws_ok($$ select * from public.secretary_candidates((select a from ctx)) $$, '42501', null,
  'the apartment admin gets no candidate list');
select tests.authenticate_as('ba.b@test.local');
select throws_ok($$ select public.appoint_secretary((select a from ctx), tests.user_id('owner1@test.local'),
    true, false, false, false, false) $$, '42501', null, 'another block''s admin cannot appoint');
select tests.authenticate_as('owner2@test.local');
select throws_ok($$ select public.appoint_secretary((select a from ctx), tests.user_id('owner1@test.local'),
    true, false, false, false, false) $$, '42501', null, 'an owner cannot appoint');

-- ================================================================ candidates and eligibility
select tests.authenticate_as('ba.a@test.local');
select results_eq($$ select name from public.secretary_candidates((select a from ctx)) order by name $$,
  $$ values ('Meena'), ('Ravi K') $$, 'candidates: signed-in owners of the block only');
select throws_ok($$ select public.appoint_secretary((select a from ctx), tests.user_id('owner3@test.local'),
    true, false, false, false, false) $$, 'P0001', 'NOT_ELIGIBLE', 'never signed in: not eligible');
select throws_ok($$ select public.appoint_secretary((select a from ctx), tests.user_id('owner4@test.local'),
    true, false, false, false, false) $$, 'P0001', 'NOT_ELIGIBLE', 'owner of another block: not eligible');
select throws_ok($$ select public.appoint_secretary((select a from ctx), tests.user_id('ba.a@test.local'),
    true, false, false, false, false) $$, 'P0001', 'NOT_ELIGIBLE', 'the admin cannot appoint themselves');

-- ================================================================ choices
select throws_ok($$ select public.appoint_secretary((select a from ctx), tests.user_id('owner1@test.local'),
    false, false, false, false, false) $$, 'P0001', 'NO_PERMISSION_CHOSEN', 'at least one permission');
select throws_ok($$ select public.appoint_secretary((select a from ctx), tests.user_id('owner1@test.local'),
    true, false, false, false, false, public.today_ist() - 1) $$, 'P0001', 'INVALID_END_DATE',
  'a past end date is refused');

-- ================================================================ appoint
select lives_ok($$ select public.appoint_secretary((select a from ctx), tests.user_id('owner1@test.local'),
    true, true, false, false, false, public.today_ist() + 30) $$, 'the block admin appoints owner1');
select results_eq(
  $$ select (s->>'name'), (s->'permissions'->>'readings')::boolean, (s->'permissions'->>'tankers')::boolean,
            (s->'permissions'->>'bills')::boolean, (s->>'ends_on')::date
       from (select public.block_secretary((select a from ctx)) as s) q $$,
  $$ values ('Ravi K', true, true, false, public.today_ist() + 30) $$, 'block_secretary shows the appointment');
select throws_ok($$ select public.appoint_secretary((select a from ctx), tests.user_id('owner1@test.local'),
    true, false, false, false, false) $$, 'P0001', 'ALREADY_MEMBER', 'appointing the same person again is refused');

select tests.authenticate_as('aa.x@test.local');
select isnt(public.block_secretary((select a from ctx)), null, 'the apartment admin can see who the secretary is');

select tests.authenticate_as('owner1@test.local');
select results_eq($$ select kind from public.my_notices() $$, $$ values ('secretary_appointed') $$,
  'the new secretary is notified');
select results_eq($$ select ends_on from public.my_secretary() $$, $$ values (public.today_ist() + 30) $$,
  'my_secretary returns the appointment');
select is((select count(*)::int from public.memberships where role = 'owner' and ended_at is null
            and user_id = auth.uid()), 1, 'the owner role is kept');

-- ================================================================ update
select tests.authenticate_as('owner2@test.local');
select throws_ok($$ select public.update_secretary((select a from ctx), true, false, false, false, false) $$,
  '42501', null, 'an owner cannot change the secretary');
select tests.authenticate_as('owner1@test.local');
select throws_ok($$ select public.update_secretary((select a from ctx), true, true, true, true, true) $$,
  '42501', null, 'the secretary cannot widen their own access');

select tests.authenticate_as('ba.a@test.local');
select lives_ok($$ select public.update_secretary((select a from ctx), true, false, false, false, false, null) $$,
  'tankers removed and end date cleared');
select tests.authenticate_as('owner1@test.local');
select ok(not public.secretary_can((select a from ctx), 'tankers'), 'tankers stop at once');
select ok(public.secretary_can((select a from ctx), 'readings'), 'readings still allowed');
select results_eq($$ select ends_on from public.my_secretary() $$, $$ values (null::date) $$, 'no end date now');
select is((select count(*)::int from public.my_notices() where kind = 'secretary_changed'), 1,
  'one change notice');

select tests.authenticate_as('ba.a@test.local');
select lives_ok($$ select public.update_secretary((select a from ctx), true, false, false, false, false, null) $$,
  'saving with no changes is allowed');
select tests.authenticate_as('owner1@test.local');
select is((select count(*)::int from public.my_notices() where kind = 'secretary_changed'), 1,
  'no notice when nothing changed');

-- ================================================================ replace
select tests.authenticate_as('ba.a@test.local');
select lives_ok($$ select public.appoint_secretary((select a from ctx), tests.user_id('owner2@test.local'),
    false, false, false, true, false) $$, 'appointing owner2 replaces owner1');
select tests.clear_authentication();
select results_eq(
  $$ select s.end_reason from public.secretary_permissions s join public.memberships m on m.id = s.membership_id
      where m.user_id = tests.user_id('owner1@test.local') $$,
  $$ values ('replaced') $$, 'the old appointment ended as replaced');
select is((select count(*)::int from public.memberships where role = 'secretary' and ended_at is null
            and block_id = (select a from ctx)), 1, 'still one active secretary');
select tests.authenticate_as('owner1@test.local');
select ok(not public.secretary_can((select a from ctx), 'readings'), 'the replaced secretary has no access');
select is((select count(*)::int from public.my_notices() where kind = 'secretary_removed'), 1,
  'the replaced secretary is told');

-- ================================================================ remove
select tests.authenticate_as('owner2@test.local');
select throws_ok($$ select public.remove_secretary((select a from ctx)) $$, '42501', null,
  'the secretary cannot remove themselves through the admin function');
select tests.authenticate_as('ba.a@test.local');
select lives_ok($$ select public.remove_secretary((select a from ctx)) $$, 'the admin removes the secretary');
select is(public.block_secretary((select a from ctx)), null, 'no secretary now');
select throws_ok($$ select public.remove_secretary((select a from ctx)) $$, 'P0001', 'NOT_FOUND',
  'removing again: nothing to remove');
select throws_ok($$ select public.update_secretary((select a from ctx), true, false, false, false, false) $$,
  'P0001', 'NOT_FOUND', 'changing with no secretary: nothing to change');
select tests.authenticate_as('owner2@test.local');
select ok(not public.secretary_can((select a from ctx), 'payments'), 'access ended at once');
select is((select count(*)::int from public.memberships where role = 'owner' and ended_at is null
            and user_id = auth.uid()), 1, 'the removed secretary is still an owner');

-- ================================================================ audit
select tests.clear_authentication();
select ok((select count(*) from public.audit_log where table_name = 'secretary_permissions'
            and actor_id = tests.user_id('ba.a@test.local')) >= 3,
  'appointments, changes and removals are audited with the admin as actor');

select * from finish();
rollback;
