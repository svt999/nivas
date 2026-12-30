-- Expiry, reminder, resend and logging (0053).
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

select tests.authenticate_as('ba.a@test.local');
create temp table req as
  select public.request_admin_transfer('block', (select a from ctx), tests.user_id('owner1@test.local')) as id;
grant select on req to authenticated;

-- ------------------------------------------------------------ reminder (23 hours left)
select tests.clear_authentication();
update public.admin_transfer_requests
   set created_at = now() - interval '6 days 1 hour', expires_at = now() + interval '23 hours';
select tests.authenticate_as('owner1@test.local');
select is((select count(*)::int from public.my_admin_transfers()), 1, 'still pending');
select is((select count(*)::int from public.my_admin_transfers()), 1, 'second open');
select tests.clear_authentication();
select is((select count(*)::int from public.user_notices where kind = 'transfer_reminder'), 2,
  'one reminder for each person, once');

-- ------------------------------------------------------------ expiry
update public.admin_transfer_requests
   set created_at = now() - interval '7 days 1 minute', expires_at = now() - interval '1 minute';
select tests.authenticate_as('owner1@test.local');
select throws_ok($$ select public.accept_admin_transfer((select id from req)) $$, 'P0001', 'TRANSFER_NOT_PENDING',
  'accept is refused after 7 days, even before anyone settles it');
select is((select count(*)::int from public.my_admin_transfers()), 0, 'no longer pending for the member');
select tests.clear_authentication();
select is((select status from public.admin_transfer_requests where id = (select id from req)), 'expired', 'marked expired');
select ok((select ended_at = expires_at from public.admin_transfer_requests where id = (select id from req)),
  'ended at the real expiry time');
select is((select count(*)::int from public.user_notices where kind = 'transfer_expired'), 2, 'both notified');
select is((select count(*)::int from public.memberships where user_id = tests.user_id('ba.a@test.local')
             and role = 'block_admin' and ended_at is null), 1, 'admin unchanged');

-- ------------------------------------------------------------ resend
select tests.authenticate_as('ba.a@test.local');
select is((select direction from public.my_admin_transfers()), 'resend', 'admin is offered Resend');
select lives_ok($$ select public.request_admin_transfer('block', (select a from ctx), tests.user_id('owner2@test.local'),
  (select id from req)) $$, 'resend to another member');
select tests.clear_authentication();
select is((select resent_from from public.admin_transfer_requests where status = 'pending'), (select id from req),
  'linked to the earlier request');
select is((select expires_at - created_at from public.admin_transfer_requests where status = 'pending'),
  interval '7 days', 'fresh 7 days');

-- ------------------------------------------------------------ logging
select is((select count(*)::int from public.audit_log where table_name = 'admin_transfer_requests' and action = 'insert'),
  2, 'request and resend logged');
select ok(exists (select 1 from public.audit_log where table_name = 'admin_transfer_requests'
                   and new_values ->> 'reminded_to' = 'true'), 'reminder logged');
select ok(exists (select 1 from public.audit_log where table_name = 'admin_transfer_requests'
                   and new_values ->> 'status' = 'expired' and new_values ? 'ended_at'), 'expiry logged with its time');
select tests.authenticate_as('ba.a@test.local');
select throws_ok($$ delete from public.audit_log where table_name = 'admin_transfer_requests' $$, '42501', null,
  'log rows cannot be removed');
select tests.clear_authentication();

-- ------------------------------------------------------------ history access
select tests.authenticate_as('aa.x@test.local');
select is((select count(*)::int from public.admin_transfer_history('block', (select a from ctx))), 2,
  'apartment admin sees block history');
select tests.authenticate_as('owner2@test.local');
select throws_ok($$ select * from public.admin_transfer_history('block', (select a from ctx)) $$,
  '42501', 'NOT_ALLOWED', 'owners cannot see the full history');

-- ------------------------------------------------------------ resend refused when no longer admin
select tests.authenticate_as('owner2@test.local');
select public.decline_admin_transfer((select id from public.admin_transfer_requests where status = 'pending'));
select tests.authenticate_as('super@test.local');
select public.platform_reassign_admin('block', (select a from ctx), tests.user_id('owner1@test.local'));
select tests.authenticate_as('ba.a@test.local');
select is((select count(*)::int from public.my_admin_transfers()), 0, 'no Resend once no longer admin');
select throws_ok($$ select public.request_admin_transfer('block', (select a from ctx), tests.user_id('owner2@test.local')) $$,
  '42501', 'NOT_ALLOWED', 'resend refused');

select * from finish();
rollback;
