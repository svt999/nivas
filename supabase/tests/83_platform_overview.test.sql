-- Super admin dashboard functions: counts and apartment list are platform-admin only.
begin;
select * from no_plan();

select tests.setup_fixture();
insert into public.flats (apartment_id, block_id, flat_number, owner_name)
values (tests.apartment_id('Apartment X'), tests.block_id('Apartment X', 'A'), 'A-1', 'One');

-- ------------------------------------------------------------ denied callers
select tests.authenticate_as('aa.x@test.local');
select throws_ok($$ select * from public.platform_overview() $$, '42501', 'NOT_ALLOWED',
  'apartment admin cannot read the platform counts');
select throws_ok($$ select * from public.list_apartments() $$, '42501', 'NOT_ALLOWED',
  'apartment admin cannot list all apartments');
select tests.authenticate_as('outsider@test.local');
select throws_ok($$ select * from public.platform_overview() $$, '42501', 'NOT_ALLOWED',
  'a user without memberships cannot read the platform counts');
select tests.clear_authentication();

-- ------------------------------------------------------------ counts
select tests.authenticate_as('super@test.local');
select results_eq(
  $$ select apartments, blocks, flats from public.platform_overview() $$,
  $$ values (2::bigint, 3::bigint, 1::bigint) $$,
  'super admin sees counts of apartments, blocks and flats');
select is((select active_users from public.platform_overview()), 0::bigint,
  'nobody has signed in recently in the fixture');
select tests.clear_authentication();

update auth.users set last_sign_in_at = now() where email in ('aa.x@test.local', 'ba.a@test.local');
select tests.authenticate_as('super@test.local');
select is((select active_users from public.platform_overview()), 2::bigint,
  'active users: members of active apartments who signed in within 30 days');
select tests.clear_authentication();
update public.apartments set status = 'suspended', suspended_at = now() where name = 'Apartment X';
select tests.authenticate_as('super@test.local');
select is((select active_users from public.platform_overview()), 0::bigint,
  'members of a suspended apartment are not counted as active');

-- ------------------------------------------------------------ list
select results_eq(
  $$ select name, status, admin_email from public.list_apartments() order by name $$,
  $$ values ('Apartment X', 'suspended', 'aa.x@test.local'), ('Apartment Y', 'active', 'aa.y@test.local') $$,
  'list shows name, status and the apartment admin email only');
select tests.clear_authentication();

select * from finish();
rollback;
