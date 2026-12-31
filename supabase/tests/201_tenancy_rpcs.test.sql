-- 017 T015: starting, changing and reading a tenancy.
begin;
select * from no_plan();

select tests.setup_fixture();
create temp table ctx as
  select tests.block_id('Apartment X', 'A') as a, tests.block_id('Apartment X', 'B') as b,
         tests.apartment_id('Apartment X') as apt;
grant select on ctx to authenticated;

select tests.create_user('tara@test.local');
select tests.make_flat('Apartment X', 'A', 'A-1', 'Ravi', 'owner1@test.local', p_owner_email => 'owner1@test.local');
select tests.make_flat('Apartment X', 'A', 'A-2', 'Sita', 'owner2@test.local', p_owner_email => 'owner2@test.local');
select tests.make_flat('Apartment X', 'A', 'A-3', 'Mohan', 'owner3@test.local', p_owner_email => 'owner3@test.local');
select tests.make_flat('Apartment X', 'A', 'A-4', 'Leela');
select tests.make_secretary('owner3@test.local', 'Apartment X', 'A', array['payments']);
create temp table f as select tests.flat_id('Apartment X', 'A', 'A-1') as f1, tests.flat_id('Apartment X', 'A', 'A-2') as f2,
  tests.flat_id('Apartment X', 'A', 'A-3') as f3, tests.flat_id('Apartment X', 'A', 'A-4') as f4;
grant select on f to authenticated;

-- ================================================================ who may start one
select tests.authenticate_as('owner2@test.local');
select throws_ok($$ select public.start_tenancy((select f1 from f), 'Tara') $$, '42501', 'NOT_ALLOWED', 'another owner cannot');
select tests.authenticate_as('owner3@test.local');
select throws_ok($$ select public.start_tenancy((select f1 from f), 'Tara') $$, '42501', 'NOT_ALLOWED', 'a secretary cannot');
select tests.authenticate_as('ba.b@test.local');
select throws_ok($$ select public.start_tenancy((select f1 from f), 'Tara') $$, '42501', 'NOT_ALLOWED', 'another block''s admin cannot');
select tests.authenticate_as('super@test.local');
select throws_ok($$ select public.start_tenancy((select f1 from f), 'Tara') $$, '42501', 'NOT_ALLOWED', 'a super admin cannot without acting');
select tests.authenticate_as('owner1@test.local');
select throws_ok($$ select public.start_tenancy(null, 'Tara') $$, '42501', 'NOT_ALLOWED', 'a flat is needed');

-- ================================================================ fields
select throws_ok($$ select public.start_tenancy((select f1 from f), '  ') $$, 'P0001', 'INVALID_NAME', 'name required');
select throws_ok($$ select public.start_tenancy((select f1 from f), repeat('x', 101)) $$, 'P0001', 'INVALID_NAME', 'name too long');
select throws_ok($$ select public.start_tenancy((select f1 from f), 'Tara', 'nope') $$, 'P0001', 'INVALID_EMAIL', 'bad email');
select throws_ok($$ select public.start_tenancy((select f1 from f), 'Tara', null, '123') $$, 'P0001', 'INVALID_MOBILE', 'bad mobile');
select throws_ok($$ select public.start_tenancy((select f1 from f), 'Tara', null, null, 'nobody') $$, 'P0001', 'INVALID_PAYER', 'bad payer');
select throws_ok($$ select public.start_tenancy((select f1 from f), 'Tara', 'OWNER1@test.local') $$, 'P0001', 'TENANT_IS_OWNER', 'the owner cannot be the tenant');
select throws_ok($$ select public.start_tenancy((select f1 from f), 'Tara', 'ba.a@test.local') $$, 'P0001', 'TENANT_HAS_ROLE', 'this block''s admin refused');
select throws_ok($$ select public.start_tenancy((select f1 from f), 'Tara', 'owner3@test.local') $$, 'P0001', 'TENANT_HAS_ROLE', 'this block''s secretary refused');
select throws_ok($$ select public.start_tenancy((select f1 from f), 'Tara', 'aa.x@test.local') $$, 'P0001', 'TENANT_HAS_ROLE', 'this apartment''s admin refused');

-- ================================================================ owner starts, admin starts
select lives_ok($$ select public.start_tenancy((select f1 from f), ' Tara ', ' Tara@Test.local ', '98765 43210') $$, 'the owner records a tenant');
select results_eq($$ select tenant_name, email, mobile, payer_setting, invitation_status, unpaid_paise from public.flat_tenancy((select f1 from f)) $$,
  $$ values ('Tara', 'tara@test.local', '+919876543210', 'tenant', 'not_invited', 0::bigint) $$, 'values are cleaned and the tenant pays by default');
select throws_ok($$ select public.start_tenancy((select f1 from f), 'Second') $$, 'P0001', 'TENANT_EXISTS', 'second active tenant refused');
select tests.authenticate_as('ba.a@test.local');
select throws_ok($$ select public.start_tenancy((select f1 from f), 'Second') $$, 'P0001', 'TENANT_EXISTS', 'refused for the admin too');
select lives_ok($$ select public.start_tenancy((select f2 from f), 'Uma', null, null, 'split') $$, 'the block admin records one without an email');
select lives_ok($$ select public.start_tenancy((select f3 from f), 'Other', 'ba.b@test.local') $$, 'another block''s admin may rent here');
select tests.authenticate_as('aa.x@test.local');
select lives_ok($$ select public.start_tenancy((select f4 from f), 'Vik', null, null, 'owner') $$, 'the apartment admin can too');

-- ================================================================ reading
select tests.authenticate_as('owner2@test.local');
select throws_ok($$ select * from public.flat_tenancy((select f1 from f)) $$, '42501', 'NOT_ALLOWED', 'another owner cannot read contacts');
select tests.authenticate_as('owner3@test.local');
select throws_ok($$ select * from public.flat_tenancy((select f1 from f)) $$, '42501', 'NOT_ALLOWED', 'a secretary cannot read contacts');

-- ================================================================ changing
create temp table t as select id, flat_id from public.tenancies where false;
select tests.clear_authentication();
insert into t select id, flat_id from public.tenancies;
grant select on t to authenticated;
select tests.authenticate_as('owner1@test.local');
select lives_ok($$ select public.update_tenancy((select t.id from t, f where flat_id = f1), 'Tara S', 'tara@test.local', null, 'split') $$, 'the owner changes the payer setting');
select is((select payer_setting from public.flat_tenancy((select f1 from f))), 'split', 'setting saved');
select throws_ok($$ select public.update_tenancy((select t.id from t, f where flat_id = f2), 'X', null, null, 'owner') $$, '42501', 'NOT_ALLOWED', 'not for another flat');
select throws_ok($$ select public.update_tenancy(gen_random_uuid(), 'X', null, null, 'owner') $$, '42501', 'NOT_ALLOWED', 'an unknown tenancy looks the same');
select throws_ok($$ select public.update_tenancy((select t.id from t, f where flat_id = f1), 'Tara', 'ba.a@test.local', null, 'split') $$, 'P0001', 'TENANT_HAS_ROLE', 'an email change is checked too');

select tests.clear_authentication();
select tests.join_tenant((select t.id from t, f where flat_id = f1), 'tara@test.local');
select tests.authenticate_as('tara@test.local');
select is((select tenant_name from public.flat_tenancy((select f1 from f))), 'Tara S', 'the tenant reads their own tenancy');
select throws_ok($$ select public.update_tenancy((select t.id from t, f where flat_id = f1), 'X', 'tara@test.local', null, 'owner') $$, '42501', 'NOT_ALLOWED', 'the tenant cannot change it');
select throws_ok($$ select public.end_tenancy((select t.id from t, f where flat_id = f1)) $$, '42501', 'NOT_ALLOWED', 'or end it');
select throws_ok($$ select * from public.flat_tenancy((select f2 from f)) $$, '42501', 'NOT_ALLOWED', 'or read another flat''s');
select tests.authenticate_as('ba.a@test.local');
select throws_ok($$ select public.update_tenancy((select t.id from t, f where flat_id = f1), 'Tara', 'new@test.local', null, 'split') $$, 'P0001', 'TENANT_JOINED', 'no email change after joining');
select lives_ok($$ select public.update_tenancy((select t.id from t, f where flat_id = f1), 'Tara T', 'TARA@test.local', '9876543210', 'split') $$, 'other changes still work');
select throws_ok($$ select public.update_flat((select f1 from f), 'A-1', 'Ravi', 'tara@test.local', null) $$, 'P0001', 'TENANT_IS_OWNER', 'the owner''s email cannot become the tenant''s');

-- A super admin acting for the apartment works as an admin.
select tests.authenticate_as('super@test.local');
select public.start_acting((select apt from ctx));
select lives_ok($$ select public.end_tenancy((select t.id from t, f where flat_id = f4)) $$, 'an acting super admin can manage tenancies');
select throws_ok($$ select public.end_tenancy((select t.id from t, f where flat_id = f4)) $$, 'P0001', 'TENANCY_ENDED', 'only once');

select * from finish();
rollback;
