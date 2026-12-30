-- 014 T032: access stops at the end of the end date (India time) without any job; the next read
-- records the end once and notifies both people once; the admin can appoint again.
begin;
select * from no_plan();

select tests.setup_fixture();
create temp table ctx as select tests.block_id('Apartment X', 'A') as a;
grant select on ctx to authenticated;

select tests.make_flat('Apartment X', 'A', 'A-1', 'Ravi K', p_owner_email => 'owner1@test.local');
update auth.users set last_sign_in_at = now() where email like '%@test.local';

-- ------------------------------------------------------------ end date today: still allowed
select tests.make_secretary('owner1@test.local', 'Apartment X', 'A', array['readings'], public.today_ist());
select tests.authenticate_as('owner1@test.local');
select ok(public.secretary_can((select a from ctx), 'readings'), 'end date today: allowed until midnight IST');
select is((select count(*)::int from public.my_secretary()), 1, 'still listed today');

-- ------------------------------------------------------------ end date yesterday: refused at once
select tests.clear_authentication();
update public.secretary_permissions set ends_on = public.today_ist() - 1;
update public.memberships set created_at = now() - interval '5 days' where role = 'secretary';
select tests.authenticate_as('owner1@test.local');
select ok(not public.secretary_can((select a from ctx), 'readings'),
  'end date yesterday: refused before anyone opens the app');
select throws_ok($$ select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-1'), date '2026-11-01',
    100, 'none', null, null, true) $$, '42501', null, 'end date passed: reading refused');

-- ------------------------------------------------------------ settle on read
select tests.clear_authentication();
select is((select count(*)::int from public.memberships where role = 'secretary' and ended_at is null), 1,
  'not yet recorded as ended');
select tests.authenticate_as('owner1@test.local');
select is((select count(*)::int from public.my_notices() where kind = 'secretary_ended'), 1,
  'the secretary gets one "access ended" notice on the next open');
select is((select count(*)::int from public.my_secretary()), 0, 'no longer a secretary');
select is((select count(*)::int from public.my_notices() where kind = 'secretary_ended'), 1,
  'reading again sends no duplicate');

select tests.clear_authentication();
select results_eq(
  $$ select s.end_reason, s.end_noticed,
            m.ended_at = ((public.today_ist())::timestamp at time zone 'Asia/Kolkata')
       from public.secretary_permissions s join public.memberships m on m.id = s.membership_id $$,
  $$ values ('end_date', true, true) $$, 'ended at midnight IST after the end date, reason end_date');

select tests.authenticate_as('ba.a@test.local');
select is((select count(*)::int from public.my_notices() where kind = 'secretary_ended'), 1,
  'the admin gets one "access ended" notice');

-- ------------------------------------------------------------ appoint again
select lives_ok($$ select public.appoint_secretary((select a from ctx), tests.user_id('owner1@test.local'),
    true, false, false, false, false) $$, 'the admin can appoint the same person again');
select tests.authenticate_as('owner1@test.local');
select ok(public.secretary_can((select a from ctx), 'readings'), 'new appointment works');

select * from finish();
rollback;
