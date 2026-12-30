-- 014 T034: secretary access ends when the flat changes hands, when the secretary becomes the block
-- admin, or when they are deactivated; it survives an admin transfer to someone else.
begin;
select * from no_plan();

select tests.setup_fixture();
create temp table ctx as select tests.block_id('Apartment X', 'A') as a;
grant select on ctx to authenticated;

select tests.make_flat('Apartment X', 'A', 'A-1', 'Ravi K', p_owner_email => 'owner1@test.local');
select tests.make_flat('Apartment X', 'A', 'A-2', 'Meena', p_owner_email => 'owner2@test.local');
select tests.make_flat('Apartment X', 'A', 'A-3', 'Tara', p_owner_email => 'owner3@test.local');
select tests.make_flat('Apartment X', 'A', 'A-4', 'Ba', p_owner_email => 'ba.a@test.local');
update auth.users set last_sign_in_at = now() where email like '%@test.local';

create or replace function pg_temp.reason(p_email text)
returns text language sql as $$
  select s.end_reason from public.secretary_permissions s join public.memberships m on m.id = s.membership_id
   where m.user_id = tests.user_id(p_email) order by m.created_at desc limit 1 $$;

-- ================================================================ ownership ends
select tests.make_secretary('owner1@test.local', 'Apartment X', 'A', array['readings']);
update public.memberships set ended_at = now()
 where role = 'owner' and user_id = tests.user_id('owner1@test.local');
select is(pg_temp.reason('owner1@test.local'), 'ownership_ended', 'flat handed over: secretary access ends');
select is((select count(*)::int from public.memberships where role = 'secretary' and ended_at is null), 0,
  'no active secretary');
select is((select count(*)::int from public.user_notices where user_id = tests.user_id('ba.a@test.local')
            and kind = 'secretary_ended'), 1, 'the admin is told');

-- ================================================================ admin transfer to someone else: secretary stays
select tests.make_secretary('owner2@test.local', 'Apartment X', 'A', array['readings', 'tankers'],
  public.today_ist() + 10);
select tests.authenticate_as('ba.a@test.local');
select lives_ok($$ select public.request_admin_transfer('block', (select a from ctx), tests.user_id('owner3@test.local')) $$,
  'the admin asks owner3 to take over');
select tests.authenticate_as('owner3@test.local');
select is(public.accept_admin_transfer((select id from public.admin_transfer_requests where status = 'pending')),
  'accepted', 'owner3 accepts');
select tests.clear_authentication();
select is((select count(*)::int from public.memberships where role = 'secretary' and ended_at is null
            and user_id = tests.user_id('owner2@test.local')), 1, 'the secretary stays after the transfer');
select results_eq($$ select can_readings, can_tankers, ends_on from public.secretary_permissions
                     where end_reason is null $$,
  $$ values (true, true, public.today_ist() + 10) $$, 'with the same permissions and end date');

select tests.authenticate_as('owner2@test.local');
select public.add_tanker_delivery((select a from ctx), date '2026-11-01', date '2026-11-05', 1, 1400, 10, 'V');
select tests.clear_authentication();
select is((select count(*)::int from public.user_notices where user_id = tests.user_id('owner3@test.local')
            and kind = 'secretary_change'), 1, 'the new admin now gets the secretary notices');

-- ================================================================ becomes the block admin
select tests.authenticate_as('owner3@test.local');
select lives_ok($$ select public.request_admin_transfer('block', (select a from ctx), tests.user_id('owner2@test.local')) $$,
  'the new admin asks the secretary to take over');
select tests.authenticate_as('owner2@test.local');
select is(public.accept_admin_transfer((select id from public.admin_transfer_requests where status = 'pending')),
  'accepted', 'the secretary accepts');
select tests.clear_authentication();
select is(pg_temp.reason('owner2@test.local'), 'became_admin', 'becoming admin ends the secretary role');

-- ================================================================ deactivated
create temp table sec_deact as select tests.make_secretary('owner1@test.local', 'Apartment X', 'A', array['readings']) as id;
select tests.authenticate_as('super@test.local');
select lives_ok($$ select public.platform_end_memberships(tests.user_id('owner1@test.local')) $$,
  'the platform admin deactivates owner1');
select tests.clear_authentication();
select is((select end_reason from public.secretary_permissions where membership_id = (select id from sec_deact)), 'deactivated', 'deactivation ends secretary access');

-- ================================================================ apartment admin
select tests.make_secretary('ba.a@test.local', 'Apartment X', 'A', array['readings']);
select tests.authenticate_as('aa.x@test.local');
select isnt(public.block_secretary((select a from ctx)), null, 'the apartment admin can see the secretary');
select throws_ok($$ select public.remove_secretary((select a from ctx)) $$, '42501', null,
  'but cannot remove them');

select * from finish();
rollback;
