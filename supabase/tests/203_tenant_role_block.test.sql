-- 017 T004, T039: a tenant is never admin or secretary where they rent, by any route.
begin;
select * from no_plan();

select tests.setup_fixture();
create temp table ctx as
  select tests.block_id('Apartment X', 'A') as a, tests.block_id('Apartment X', 'B') as b,
         tests.apartment_id('Apartment X') as apt;
grant select on ctx to authenticated;

select tests.create_user('tara@test.local');
select tests.make_flat('Apartment X', 'A', 'A-1', 'Ravi', 'owner1@test.local', p_owner_email => 'owner1@test.local');
-- Tara rents A-1 and also owns A-2 in the same block.
select tests.make_flat('Apartment X', 'A', 'A-2', 'Tara', 'tara@test.local', p_owner_email => 'tara@test.local');
select tests.make_flat('Apartment X', 'B', 'B-1', 'Tara', p_owner_email => 'tara@test.local');
select tests.make_flat('Apartment X', 'A', 'A-3', 'Asha', 'ba.a@test.local', p_owner_email => 'ba.a@test.local');
update auth.users set last_sign_in_at = now() where email like '%@test.local';
create temp table t as select tests.make_tenancy(tests.flat_id('Apartment X', 'A', 'A-1'), 'Tara', 'tara@test.local') as id;
grant select on t to authenticated;

-- ================================================================ direct inserts, either order
select tests.make_membership('outsider@test.local', 'block_admin', 'Apartment Y', 'Main');
select tests.join_tenant((select id from t), 'tara@test.local');
select throws_ok($$ select tests.make_membership('tara@test.local', 'secretary', 'Apartment X', 'A') $$, 'P0001', 'TENANT_NOT_ELIGIBLE', 'tenant then secretary');
select throws_ok($$ select tests.make_membership('tara@test.local', 'apartment_admin', 'Apartment X') $$, 'P0001', 'TENANT_NOT_ELIGIBLE', 'tenant then apartment admin');
update public.memberships set ended_at = now() where role = 'block_admin' and block_id = (select a from ctx);
select throws_ok($$ select tests.make_membership('tara@test.local', 'block_admin', 'Apartment X', 'A') $$, 'P0001', 'TENANT_NOT_ELIGIBLE', 'tenant then block admin');
select tests.make_membership('ba.a@test.local', 'block_admin', 'Apartment X', 'A');
select lives_ok($$ select tests.make_membership('tara@test.local', 'secretary', 'Apartment X', 'B') $$, 'allowed in another block');
select lives_ok($$ select tests.make_membership('tara@test.local', 'apartment_admin', 'Apartment Y') $$, 'allowed in another apartment');
select throws_ok($$ update public.memberships set block_id = (select a from ctx) where role = 'secretary' $$, 'P0001', 'TENANT_NOT_ELIGIBLE', 'an update is checked too');
update public.memberships set ended_at = now() where role = 'secretary' or (role = 'apartment_admin' and apartment_id <> (select apt from ctx));

select tests.make_flat('Apartment X', 'A', 'A-9', 'Nina');
create temp table t9 as select tests.make_tenancy(tests.flat_id('Apartment X', 'A', 'A-9'), 'X') as id;
select throws_ok($$ select tests.join_tenant((select id from t9), 'ba.a@test.local') $$, 'P0001', 'TENANT_HAS_ROLE', 'block admin then tenant');
select throws_ok($$ select tests.join_tenant((select id from t9), 'aa.x@test.local') $$, 'P0001', 'TENANT_HAS_ROLE', 'apartment admin then tenant');
select lives_ok($$ select tests.join_tenant((select id from t9), 'ba.b@test.local') $$, 'another block''s admin may rent');

-- ================================================================ every route in the app
select tests.authenticate_as('ba.a@test.local');
select is((select count(*)::int from public.transfer_candidates('block', (select a from ctx)) where email = 'tara@test.local'), 0, 'not in the transfer list');
select throws_ok(format($$ select public.request_admin_transfer('block', (select a from ctx), %L, null) $$, (select u.id from (select user_id as id from public.memberships where role = 'tenant' and flat_id = (select id from public.flats where flat_number = 'A-1')) u)),
  'P0001', 'NOT_ELIGIBLE', 'no transfer request');
select is((select count(*)::int from public.secretary_candidates((select a from ctx)) where 'A-2' = any (flat_numbers)), 0, 'not in the secretary list');
select throws_ok(format($$ select public.appoint_secretary((select a from ctx), %L, true, false, false, false, false, null) $$,
  (select user_id from public.memberships where role = 'tenant' and flat_id = (select id from public.flats where flat_number = 'A-1'))),
  'P0001', 'NOT_ELIGIBLE', 'no secretary appointment');
select tests.authenticate_as('aa.x@test.local');
select is((select count(*)::int from public.transfer_candidates('apartment', (select apt from ctx)) where email = 'tara@test.local'), 0, 'not in the apartment transfer list');

select tests.clear_authentication();
create temp table u as select tests.user_id('tara@test.local') as tara;
grant select on u to authenticated;
select tests.authenticate_as('super@test.local');
select throws_ok($$ select public.platform_reassign_admin('block', (select a from ctx), (select tara from u)) $$, 'P0001', 'TENANT_NOT_ELIGIBLE', 'no platform reassignment of the block');
select throws_ok($$ select public.platform_reassign_admin('apartment', (select apt from ctx), (select tara from u)) $$, 'P0001', 'TENANT_NOT_ELIGIBLE', 'or of the apartment');
select tests.clear_authentication();
select is((select user_id from public.memberships where role = 'block_admin' and block_id = (select a from ctx) and ended_at is null),
  tests.user_id('ba.a@test.local'), 'a refused reassignment leaves the admin in place');
update public.memberships set ended_at = now() where role = 'block_admin' and block_id = (select a from ctx);
select tests.authenticate_as('super@test.local');
select throws_ok($$ select public.platform_add_role((select tara from u), (select apt from ctx), 'block_admin', (select a from ctx), null) $$, 'P0001', 'TENANT_NOT_ELIGIBLE', 'no platform add role');
select tests.clear_authentication();
select tests.make_membership('ba.a@test.local', 'block_admin', 'Apartment X', 'A');

-- A staff invitation stays pending and the current admin keeps the role.
insert into public.staff_invitations (apartment_id, block_id, role, email, sent_at, expires_at)
select apt, a, 'block_admin', 'tara@test.local', now(), now() + interval '7 days' from ctx;
select tests.authenticate_as('tara@test.local');
select is(public.claim_staff_invitations(), 0, 'a staff invitation is not accepted');
select tests.clear_authentication();
select is((select status from public.staff_invitations where email = 'tara@test.local'), 'pending', 'it stays pending');
select is((select user_id from public.memberships where role = 'block_admin' and block_id = (select a from ctx) and ended_at is null),
  tests.user_id('ba.a@test.local'), 'the current admin keeps the role');

-- A transfer request made before the tenancy started cannot be accepted.
select tests.create_user('late@test.local');
update auth.users set last_sign_in_at = now() where email = 'late@test.local';
select tests.make_flat('Apartment X', 'A', 'A-4', 'Late', p_owner_email => 'late@test.local');
select tests.make_flat('Apartment X', 'A', 'A-5', 'Omar');
create temp table late as select tests.user_id('late@test.local') as id;
grant select on late to authenticated;
select tests.authenticate_as('ba.a@test.local');
select lives_ok($$ select public.request_admin_transfer('block', (select a from ctx), (select id from late), null) $$, 'request sent to an owner');
select tests.clear_authentication();
select tests.join_tenant(tests.make_tenancy(tests.flat_id('Apartment X', 'A', 'A-5'), 'Late'), 'late@test.local');
create temp table req as select id from public.admin_transfer_requests where status = 'pending';
grant select on req to authenticated;
select tests.authenticate_as('late@test.local');
select ok(tests.raises($$ select public.accept_admin_transfer((select id from req)) $$)
  or not exists (select 1 from public.memberships where user_id = auth.uid() and role = 'block_admin' and ended_at is null), 'acceptance does not make a tenant admin');

-- A tenant buys the block admin's flat: they join as an ordinary owner.
select tests.authenticate_as('ba.a@test.local');
select public.update_flat((select id from public.flats where flat_number = 'A-3'), 'A-3', 'Tara', 'tara@test.local', null);
select tests.authenticate_as('aa.x@test.local');
select public.prepare_owner_invitation((select id from public.flats where flat_number = 'A-3'));
select tests.authenticate_as('tara@test.local');
select is(public.claim_owner_invitations(), 1, 'the tenant joins as the new owner');
select is((select count(*)::int from public.memberships where user_id = auth.uid() and role = 'block_admin' and ended_at is null), 0, 'without becoming block admin');
select is(public.is_flat_owner((select id from public.flats where flat_number = 'A-3')), true, 'and owns the flat');
select tests.authenticate_as('aa.x@test.local');
select ok(tests.raises($$ select public.transfer_block_admin((select id from public.flats where flat_number = 'A-3')) $$), 'the open handover cannot make them admin either');

select * from finish();
rollback;
