-- Acting mode (0048) and financial data while acting (US4).
begin;
select * from no_plan();

select tests.setup_fixture();
create temp table ctx as
  select tests.apartment_id('Apartment X') as x, tests.apartment_id('Apartment Y') as y,
         tests.block_id('Apartment X', 'A') as a, tests.block_id('Apartment Y', 'Main') as ymain;
grant select on ctx to authenticated;
select tests.make_flat('Apartment X', 'A', 'A-1', p_owner_email => 'owner1@test.local');
select tests.make_flat('Apartment Y', 'Main', 'M-1', p_owner_email => 'owner2@test.local');
insert into public.expenses (apartment_id, block_id, category, amount_paise, expense_date)
values ((select x from ctx), (select a from ctx), 'mops', 1000, date '2026-12-07'),
       ((select y from ctx), (select ymain from ctx), 'mops', 2000, date '2026-12-07');

-- ------------------------------------------------------------ not acting
select tests.authenticate_as('super@test.local');
select ok(not public.is_block_admin((select a from ctx)), 'not acting: not a block admin');
select ok(not public.is_apartment_admin((select x from ctx)), 'not acting: not an apartment admin');
select is((select count(*)::int from public.expenses), 0, 'not acting: reads no expenses');
select is((select count(*)::int from public.my_acting_session()), 0, 'no session');

-- ------------------------------------------------------------ refused for others
select tests.authenticate_as('aa.x@test.local');
select throws_ok($$ select public.start_acting((select y from ctx)) $$, '42501', 'NOT_ALLOWED',
  'an apartment admin cannot act');
select throws_ok($$ select public.stop_acting() $$, '42501', 'NOT_ALLOWED', 'an apartment admin cannot stop acting');
select tests.authenticate_as('owner1@test.local');
select throws_ok($$ select public.start_acting((select x from ctx)) $$, '42501', 'NOT_ALLOWED',
  'an owner cannot act');

-- ------------------------------------------------------------ acting in X
select tests.authenticate_as('super@test.local');
select throws_ok($$ select public.start_acting(gen_random_uuid()) $$, 'P0001', 'NOT_FOUND',
  'unknown apartment refused');
select lives_ok($$ select public.start_acting((select x from ctx)) $$, 'start acting in X');
select is((select apartment_name from public.my_acting_session()), 'Apartment X', 'session shows X');
select ok(public.is_block_admin((select a from ctx)), 'acting: admin of block A in X');
select ok(public.is_apartment_admin((select x from ctx)), 'acting: apartment admin of X');
select ok(not public.is_block_admin((select ymain from ctx)), 'acting: not admin of Y');
select ok(not public.is_apartment_member((select y from ctx)), 'acting: not a member of Y');
select is((select sum(amount_paise)::int from public.expenses), 1000, 'acting: reads X expenses only');
select is((select count(*)::int from public.flats), 1, 'acting: reads X flats only');
select lives_ok($$ select public.add_expense((select a from ctx), date '2026-12-01', 'mops', 500, date '2026-12-08') $$,
  'acting: can add an expense through the normal function');
select lives_ok($$ select public.platform_log_view((select x from ctx), (select a from ctx), 'expenses') $$,
  'acting: screen view logged');
select throws_ok($$ select public.platform_log_view((select y from ctx), null, 'expenses') $$, 'P0001', 'NOT_ACTING',
  'cannot log a view for an apartment not being acted in');
select throws_ok($$ select public.platform_log_view((select x from ctx), (select ymain from ctx), 'expenses') $$,
  'P0001', 'CROSS_APARTMENT', 'block from another apartment refused');
select throws_ok($$ select public.platform_log_view((select x from ctx), null, 'Bad Screen') $$,
  'P0001', 'INVALID_SCREEN', 'bad screen name refused');

select tests.clear_authentication();
select is((select count(*)::int from public.platform_audit_log where action = 'acting.start'), 1, 'start logged');
select is((select count(*)::int from public.platform_audit_log
            where action = 'expenses.insert' and acting and apartment_id = (select x from ctx)),
  1, 'the write made while acting is logged with acting = true');
select is((select count(*)::int from public.platform_audit_log where action = 'view.expenses'), 1, 'view logged');

-- ------------------------------------------------------------ suspended apartment: read-only
update public.apartments set status = 'suspended', suspended_at = now() where id = (select x from ctx);
select tests.authenticate_as('super@test.local');
select ok(not public.is_block_admin((select a from ctx)), 'suspended: not an admin');
select ok(public.is_block_member((select a from ctx)), 'suspended: still a reader');
select throws_ok($$ select public.add_expense((select a from ctx), date '2026-12-01', 'mops', 1, date '2026-12-09') $$,
  '42501', 'NOT_ALLOWED', 'suspended: no writes');
select tests.clear_authentication();
update public.apartments set status = 'active', suspended_at = null where id = (select x from ctx);

-- ------------------------------------------------------------ expiry and stop
update public.platform_acting_sessions
   set started_at = now() - interval '9 hours', expires_at = now() - interval '1 hour';
select tests.authenticate_as('super@test.local');
select ok(not public.is_block_admin((select a from ctx)), 'expired session gives no access');
select tests.clear_authentication();
update public.platform_acting_sessions set started_at = now(), expires_at = now() + interval '8 hours';
select throws_ok($$ update public.platform_acting_sessions set expires_at = now() $$, '23514', null,
  'expiry must be 8 hours after start');
select tests.authenticate_as('super@test.local');
select throws_ok($$ insert into public.platform_acting_sessions (user_id, apartment_id, expires_at)
  values (auth.uid(), (select y from ctx), now() + interval '8 hours') $$, '42501', null,
  'sessions cannot be written directly');
select lives_ok($$ select public.stop_acting() $$, 'stop acting');
select ok(not public.is_block_admin((select a from ctx)), 'after stop: no access');
select tests.clear_authentication();
select is((select count(*)::int from public.platform_audit_log where action = 'acting.stop'), 1, 'stop logged');

select * from finish();
rollback;
