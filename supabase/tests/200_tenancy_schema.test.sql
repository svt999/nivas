-- 017 T003: tenancy tables: field rules, one active tenancy per flat, history, access and audit.
begin;
select * from no_plan();

select tests.setup_fixture();
create temp table ctx as
  select tests.block_id('Apartment X', 'A') as a, tests.block_id('Apartment X', 'B') as b,
         tests.apartment_id('Apartment X') as apt;
grant select on ctx to authenticated;

select tests.make_flat('Apartment X', 'A', 'A-1', 'Ravi', p_owner_email => 'owner1@test.local');
create temp table f as select tests.flat_id('Apartment X', 'A', 'A-1') as id;
grant select on f to authenticated;
create temp table t as select tests.make_tenancy((select id from f), 'Tara', 'tara@test.local') as id;
grant select on t to authenticated;

select is((select payer_setting from public.tenancies), 'tenant', 'the tenant pays all by default');
select throws_ok($$ select tests.make_tenancy((select id from f), 'Second') $$, '23505', null, 'one active tenancy per flat');
select throws_ok($$ update public.tenancies set tenant_name = '' $$, '23514', null, 'name required');
select throws_ok($$ update public.tenancies set tenant_name = repeat('x', 101) $$, '23514', null, 'name up to 100 characters');
select lives_ok($$ update public.tenancies set tenant_name = repeat('x', 100) $$, '100 characters allowed');
select throws_ok($$ update public.tenancies set email = 'Not An Email' $$, '23514', null, 'email format');
select throws_ok($$ update public.tenancies set email = repeat('x', 250) || '@a.in' $$, '23514', null, 'email up to 254 characters');
select throws_ok($$ update public.tenancies set mobile = '12345' $$, '23514', null, 'mobile format');
select throws_ok($$ update public.tenancies set payer_setting = 'nobody' $$, '23514', null, 'known payer settings only');
select throws_ok($$ update public.tenancies set ended_at = started_at - interval '1 day' $$, '23514', null, 'cannot end before it starts');
select throws_ok($$ update public.tenancies set flat_id = gen_random_uuid() $$, 'P0001', 'INVALID_STATE', 'the flat is fixed');
select throws_ok($$ insert into public.tenant_invitations (tenancy_id, flat_id, apartment_id, block_id, email)
  select id, gen_random_uuid(), apartment_id, block_id, 'a@b.in' from public.tenancies $$, '23503', null, 'an invitation must match the tenancy''s flat');
select lives_ok($$ insert into public.tenant_invitations (tenancy_id, flat_id, apartment_id, block_id, email)
  select id, flat_id, apartment_id, block_id, 'a@b.in' from public.tenancies $$, 'pending invitation stored');
select throws_ok($$ insert into public.tenant_invitations (tenancy_id, flat_id, apartment_id, block_id, email)
  select id, flat_id, apartment_id, block_id, 'a@b.in' from public.tenancies $$, '23505', null, 'one pending invitation per tenancy');
select throws_ok($$ update public.tenant_invitations set status = 'accepted' $$, '23514', null, 'accepted needs a time');
select throws_ok($$ insert into public.memberships (user_id, apartment_id, block_id, role)
  select tests.user_id('outsider@test.local'), apt, a, 'tenant' from ctx $$, '23514', null, 'a tenant role needs a flat');

-- Read access: block admins only. No direct writes for anyone.
select tests.authenticate_as('ba.a@test.local');
select is((select count(*)::int from public.tenancies), 1, 'block admin reads tenancies');
select is((select count(*)::int from public.tenant_invitations), 1, 'block admin reads invitations');
select throws_ok($$ update public.tenancies set tenant_name = 'X' $$, '42501', null, 'no direct update');
select throws_ok($$ delete from public.tenancies $$, '42501', null, 'no direct delete');
select throws_ok($$ insert into public.tenancies (apartment_id, block_id, flat_id, tenant_name)
  select apt, a, (select id from f), 'X' from ctx $$, '42501', null, 'no direct insert');
select throws_ok($$ update public.tenant_invitations set status = 'cancelled' $$, '42501', null, 'no direct invitation update');
select tests.authenticate_as('aa.x@test.local');
select is((select count(*)::int from public.tenancies), 1, 'apartment admin reads tenancies');
select tests.authenticate_as('ba.b@test.local');
select is((select count(*)::int from public.tenancies), 0, 'another block''s admin reads nothing');
select tests.authenticate_as('aa.y@test.local');
select is((select count(*)::int from public.tenancies), 0, 'another apartment''s admin reads nothing');
select tests.authenticate_as('owner1@test.local');
select is((select count(*)::int from public.tenancies), 0, 'owners use the function, not the table');
select tests.clear_authentication();
select is(has_table_privilege('anon', 'public.tenancies', 'select'), false, 'anon cannot read tenancies');
select is(has_table_privilege('anon', 'public.tenant_invitations', 'select'), false, 'anon cannot read invitations');
select is(has_function_privilege('anon', 'public.start_tenancy(uuid,text,text,text,text)', 'execute'), false, 'anon cannot start a tenancy');
select is(has_function_privilege('anon', 'public.claim_tenant_invitations()', 'execute'), false, 'anon cannot claim');
select is(has_function_privilege('authenticated', 'public.managed_tenancy(uuid)', 'execute'), false, 'internal helpers are not exposed');
select is(has_function_privilege('authenticated', 'public.has_role_banned_for_tenant(uuid,uuid,uuid)', 'execute'), false, 'role lookups are not exposed');

select ok(exists (select 1 from public.audit_log where table_name = 'tenancies' and action = 'insert'), 'creation audited');
select ok(exists (select 1 from public.audit_log where table_name = 'tenancies' and action = 'update'
  and new_values ? 'tenant_name' and old_values ->> 'tenant_name' = 'Tara'), 'old and new values audited');
select ok(exists (select 1 from public.audit_log where table_name = 'tenant_invitations'), 'invitations audited');

-- Ended tenancies are history.
update public.tenancies set ended_at = now();
select throws_ok($$ update public.tenancies set tenant_name = 'Changed' $$, 'P0001', 'TENANCY_ENDED', 'an ended tenancy cannot change');
select throws_ok($$ update public.tenancies set ended_at = null $$, 'P0001', 'TENANCY_ENDED', 'an ended tenancy cannot be reopened');
select lives_ok($$ select tests.make_tenancy((select id from f), 'Next') $$, 'a new tenancy can start after the old one ended');
delete from public.memberships;
select ok(tests.raises($$ delete from public.flats where id = (select id from f) $$), 'a flat with a tenancy cannot be deleted');

select * from finish();
rollback;
