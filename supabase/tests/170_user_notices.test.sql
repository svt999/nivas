-- user_notices (0052): limits, own rows only, no direct writes, dismiss.
begin;
select * from no_plan();

select tests.setup_fixture();
create temp table ctx as select tests.apartment_id('Apartment X') as x;
grant select on ctx to authenticated;

select lives_ok($$ select public.add_notice(tests.user_id('owner1@test.local'), (select x from ctx), null,
  'new_admin', 'New admin', 'Asha is now the admin of block A.') $$, 'internal add works');
select throws_ok($$ insert into public.user_notices (user_id, apartment_id, kind, title, body)
  values (tests.user_id('owner1@test.local'), (select x from ctx), 'other', 't', 'b') $$,
  '23514', null, 'unknown kind refused');
select throws_ok($$ insert into public.user_notices (user_id, apartment_id, kind, title, body)
  values (tests.user_id('owner1@test.local'), (select x from ctx), 'new_admin', '', 'b') $$,
  '23514', null, 'empty title refused');
select throws_ok(format($$ insert into public.user_notices (user_id, apartment_id, kind, title, body)
  values (tests.user_id('owner1@test.local'), (select x from ctx), 'new_admin', 't', %L) $$, repeat('b', 501)),
  '23514', null, 'body over 500 characters refused');
select lives_ok($$ select public.add_notice(tests.user_id('owner1@test.local'), (select x from ctx), null,
  'new_admin', repeat('t', 200), repeat('b', 900)) $$, 'add_notice trims long text to fit');

select tests.authenticate_as('owner1@test.local');
select is((select count(*)::int from public.my_notices()), 2, 'owner sees their notices');
select throws_ok($$ insert into public.user_notices (user_id, apartment_id, kind, title, body)
  values (auth.uid(), (select x from ctx), 'new_admin', 't', 'b') $$, '42501', null, 'no direct insert');
select throws_ok($$ select public.add_notice(auth.uid(), (select x from ctx), null, 'new_admin', 't', 'b') $$,
  '42501', null, 'add_notice is internal');

select tests.authenticate_as('owner2@test.local');
select is((select count(*)::int from public.user_notices), 0, 'others cannot read them');
select throws_ok(format($$ select public.dismiss_notice(%L) $$,
    (select id from public.user_notices limit 1)), 'P0001', 'NOT_FOUND', 'cannot dismiss another person''s notice');

select tests.clear_authentication();
create temp table n as select id from public.user_notices limit 1;
grant select on n to authenticated;
select tests.authenticate_as('owner1@test.local');
select lives_ok($$ select public.dismiss_notice((select id from n)) $$, 'own notice dismissed');
select is((select count(*)::int from public.my_notices()), 1, 'dismissed notice no longer listed');

select * from finish();
rollback;
