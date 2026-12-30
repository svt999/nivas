-- Accept, decline, cancel (0053): right person only, one step, notices, one action wins.
begin;
select * from no_plan();

select tests.setup_fixture();
create temp table ctx as
  select tests.apartment_id('Apartment X') as x, tests.block_id('Apartment X', 'A') as a;
grant select on ctx to authenticated;
select tests.make_flat('Apartment X', 'A', 'A-1', 'Asha Rao', p_owner_email => 'ba.a@test.local');
select tests.make_flat('Apartment X', 'A', 'A-2', 'Ravi K', p_owner_email => 'owner1@test.local');
select tests.make_flat('Apartment X', 'A', 'A-3', 'Mala', p_owner_email => 'owner2@test.local');
update auth.users set last_sign_in_at = now() where email like '%@test.local';

create function pg_temp.roles(p_email text) returns text language sql security definer as $$
  select coalesce(string_agg(m.role || coalesce(':' || f.flat_number, ''), ',' order by m.role, f.flat_number), '')
    from public.memberships m left join public.flats f on f.id = m.flat_id
   where m.user_id = tests.user_id(p_email) and m.ended_at is null and m.apartment_id = tests.apartment_id('Apartment X')
$$;
create function pg_temp.pending_id() returns uuid language sql security definer as $$
  select id from public.admin_transfer_requests where status = 'pending' limit 1
$$;
grant execute on function pg_temp.pending_id() to authenticated;

-- ------------------------------------------------------------ decline
select tests.authenticate_as('ba.a@test.local');
select public.request_admin_transfer('block', (select a from ctx), tests.user_id('owner1@test.local'));
select throws_ok($$ select public.decline_admin_transfer(pg_temp.pending_id()) $$, '42501', 'NOT_ALLOWED',
  'the admin cannot decline for the member');
select throws_ok($$ select public.accept_admin_transfer(pg_temp.pending_id()) $$, '42501', 'NOT_ALLOWED',
  'the admin cannot accept for the member');
select tests.authenticate_as('owner2@test.local');
select throws_ok($$ select public.accept_admin_transfer(pg_temp.pending_id()) $$, '42501', 'NOT_ALLOWED',
  'a bystander cannot accept');
select tests.authenticate_as('owner1@test.local');
select throws_ok($$ select public.cancel_admin_transfer(pg_temp.pending_id()) $$, '42501', 'NOT_ALLOWED',
  'the member cannot cancel');
create temp table first as select pg_temp.pending_id() as id;
grant select on first to authenticated;
select lives_ok($$ select public.decline_admin_transfer((select id from first)) $$, 'member declines');
select throws_ok($$ select public.accept_admin_transfer((select id from first)) $$, 'P0001', 'TRANSFER_NOT_PENDING',
  'a declined request cannot be accepted');
select is(pg_temp.roles('ba.a@test.local'), 'block_admin,owner:A-1', 'admin unchanged after decline');
select tests.clear_authentication();
select is((select count(*)::int from public.user_notices where kind = 'transfer_declined'), 2, 'both notified of decline');

-- ------------------------------------------------------------ cancel
select tests.authenticate_as('ba.a@test.local');
select public.request_admin_transfer('block', (select a from ctx), tests.user_id('owner1@test.local'));
select lives_ok($$ select public.cancel_admin_transfer(pg_temp.pending_id()) $$, 'admin cancels');
select tests.clear_authentication();
select is((select count(*)::int from public.user_notices where kind = 'transfer_cancelled'), 2, 'both notified of cancel');

-- ------------------------------------------------------------ suspended apartment
select tests.authenticate_as('ba.a@test.local');
select public.request_admin_transfer('block', (select a from ctx), tests.user_id('owner1@test.local'));
select tests.clear_authentication();
update public.apartments set status = 'suspended', suspended_at = now() where id = (select x from ctx);
select tests.authenticate_as('owner1@test.local');
select throws_ok($$ select public.accept_admin_transfer(pg_temp.pending_id()) $$, '42501', 'NOT_ALLOWED',
  'no actions while the apartment is suspended');
select tests.clear_authentication();
update public.apartments set status = 'active', suspended_at = null where id = (select x from ctx);

-- ------------------------------------------------------------ accept
select tests.authenticate_as('owner1@test.local');
select is(public.accept_admin_transfer(pg_temp.pending_id()), 'accepted', 'member accepts');
select tests.clear_authentication();
select is(pg_temp.roles('owner1@test.local'), 'block_admin,owner:A-2', 'new admin is admin and owner');
select is(pg_temp.roles('ba.a@test.local'), 'owner:A-1', 'previous admin keeps only the owner role');
select is((select count(*)::int from public.memberships where block_id = (select a from ctx)
             and role = 'block_admin' and ended_at is null), 1, 'exactly one block admin');
select is((select count(*)::int from public.user_notices where kind = 'new_admin'), 3, 'every owner of block A is told');
select is((select count(*)::int from public.user_notices where kind = 'transfer_accepted'
             and user_id = tests.user_id('ba.a@test.local')), 1, 'previous admin is told');
select throws_ok($$ update public.admin_transfer_requests set status = 'pending', ended_at = null
  where status = 'accepted' $$, 'P0001', 'TRANSFER_NOT_PENDING', 'an ended request never changes');

-- ------------------------------------------------------------ member no longer eligible
select tests.authenticate_as('owner1@test.local');
create temp table lastreq as
  select public.request_admin_transfer('block', (select a from ctx), tests.user_id('owner2@test.local')) as id;
select tests.clear_authentication();
update public.memberships set ended_at = now() where user_id = tests.user_id('owner2@test.local') and role = 'owner';
select tests.authenticate_as('owner2@test.local');
select is(public.accept_admin_transfer(pg_temp.pending_id()), 'NOT_ELIGIBLE', 'refused when no longer a member');
select tests.clear_authentication();
select is((select status from public.admin_transfer_requests where id = (select id from lastreq)), 'superseded',
  'and the request ends');
select is(pg_temp.roles('owner1@test.local'), 'block_admin,owner:A-2', 'admin unchanged');

select * from finish();
rollback;
