-- 017 T069: history shows real names, "Platform Admin" for the platform admin, and never an email.
begin;
select * from no_plan();

select tests.setup_fixture();
create temp table ctx as
  select tests.block_id('Apartment X', 'A') as a, tests.block_id('Apartment X', 'B') as b,
         tests.apartment_id('Apartment X') as apt;
grant select on ctx to authenticated;

select tests.create_user('tara@test.local');
select tests.set_name('ba.a@test.local', 'Asha Admin');
select tests.set_name('super@test.local', 'Secret Person');
select tests.make_flat('Apartment X', 'A', 'A-1', 'Olga', p_owner_email => 'owner1@test.local');
select tests.make_flat('Apartment X', 'A', 'A-2', 'Sven', p_owner_email => 'owner2@test.local');
select tests.make_secretary('owner2@test.local', 'Apartment X', 'A', array['tankers']);
select tests.join_tenant(tests.make_tenancy(tests.flat_id('Apartment X', 'A', 'A-1'), 'Tara Tenant', 'tara@test.local'), 'tara@test.local');
create temp table u as select tests.user_id('ba.a@test.local') as admin, tests.user_id('owner1@test.local') as owner,
  tests.user_id('owner2@test.local') as sec, tests.user_id('tara@test.local') as tenant,
  tests.user_id('super@test.local') as super, tests.user_id('aa.x@test.local') as unnamed;
grant select on u to authenticated;

select is(public.person_label((select admin from u)), 'Asha Admin', 'admin: profile name');
select is(public.person_label((select sec from u)), 'Sven', 'secretary: owner name');
select is(public.person_label((select owner from u)), 'Olga', 'owner: owner name');
select is(public.person_label((select tenant from u)), 'Tara Tenant', 'tenant: tenancy name');
select is(public.person_label((select unnamed from u)), 'Name not available', 'no name: said plainly, never an email');
select is(public.person_label((select super from u)), 'Platform Admin', 'platform admin');
select is(public.person_label(null), null, 'no person, no label');
select is(has_function_privilege('authenticated', 'public.person_label(uuid)', 'execute'), false, 'the lookup itself stays internal');

-- Changes by an admin, the secretary and an acting platform admin.
select tests.authenticate_as('ba.a@test.local');
select public.add_tanker_delivery((select a from ctx), date '2026-11-01', date '2026-11-05', 2, 1400, 10, 'ByAdmin');
select tests.authenticate_as('owner2@test.local');
select public.add_tanker_delivery((select a from ctx), date '2026-11-01', date '2026-11-06', 2, 1400, 10, 'BySecretary');
select tests.authenticate_as('super@test.local');
select public.start_acting((select apt from ctx));
select public.add_tanker_delivery((select a from ctx), date '2026-11-01', date '2026-11-07', 2, 1400, 10, 'ByPlatform');
select is((select count(*)::int from public.platform_audit() where actor_email <> 'Platform Admin'), 0, 'the platform audit log shows Platform Admin');
select public.stop_acting();

select tests.authenticate_as('ba.a@test.local');
select results_eq($$ select new_values ->> 'vendor', actor_email from public.tanker_history((select a from ctx)) where action = 'insert' order by 1 $$,
  $$ values ('ByAdmin', 'Asha Admin'), ('ByPlatform', 'Platform Admin'), ('BySecretary', 'Sven') $$, 'change history names each person');
select results_eq($$ select name from public.entry_author_names((select a from ctx), (select array[admin, sec, super, tenant, unnamed] from u)) order by name $$,
  $$ values ('Asha Admin'), ('Name not available'), ('Platform Admin'), ('Sven'), ('Tara Tenant') $$, '"Entered by" follows the same rules');
select tests.authenticate_as('owner1@test.local');
select is((select count(*)::int from public.entry_author_names((select a from ctx), (select array[super] from u)) where name ~* 'secret|@'), 0, 'members never receive the platform admin''s name');
select throws_ok($$ select * from public.tanker_history((select a from ctx)) $$, '42501', 'NOT_ALLOWED', 'owners still cannot read change history');

-- The label stays after someone leaves the platform admin role. The stored account is unchanged.
select tests.clear_authentication();
delete from public.platform_admins where user_id = (select super from u);
select tests.authenticate_as('ba.a@test.local');
select is((select actor_email from public.tanker_history((select a from ctx)) where new_values ->> 'vendor' = 'ByPlatform' limit 1), 'Platform Admin', 'old entries keep the label');
select tests.clear_authentication();
select is((select actor_id from public.audit_log where table_name = 'tanker_deliveries' and new_values ->> 'vendor' = 'ByPlatform'), (select super from u), 'the record still identifies the account');

-- Transfer history
insert into public.admin_transfer_requests (scope, apartment_id, block_id, from_user, to_user, status, expires_at, ended_at, created_at)
select 'block', apt, a, (select super from u), (select unnamed from u), 'cancelled', now() + interval '7 days', now(), now() from ctx;
select tests.authenticate_as('ba.a@test.local');
select results_eq($$ select from_name, to_name from public.admin_transfer_history('block', (select a from ctx)) $$,
  $$ values ('Platform Admin', 'Name not available') $$, 'transfer history shows no email and no platform admin name');

select * from finish();
rollback;
