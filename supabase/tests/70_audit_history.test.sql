-- T078: audit history for admins (FR-029, quickstart #17).
begin;
select * from no_plan();

select tests.setup_fixture();
select tests.set_name('ba.a@test.local', 'Asha Admin');
select tests.set_name('aa.x@test.local', 'Xavier Admin');
select tests.authenticate_as('ba.a@test.local');
select public.create_flat(tests.block_id('Apartment X', 'A'), 'A-101', 'Ravi', 'ravi@test.local');
select public.update_flat(tests.flat_id('Apartment X', 'A', 'A-101'), 'A-101', 'Ravi Kumar', 'ravi@test.local', null);
select tests.clear_authentication();
select tests.make_membership('owner1@test.local', 'owner', 'Apartment X', 'A', tests.flat_id('Apartment X', 'A', 'A-101'));

create function pg_temp.history(p_tables text[], p_row uuid)
returns table (table_name text, action text, actor_email text, old_values jsonb, new_values jsonb)
language sql as $$
  select h.table_name, h.action, h.actor_email, h.old_values, h.new_values
    from public.audit_history(p_tables, p_row) h
$$;

select tests.authenticate_as('ba.a@test.local');
select results_eq(
  format($$ select table_name, action, actor_email from pg_temp.history(array['flats', 'flat_owner_contacts'], %L)
            order by action, table_name $$, tests.flat_id('Apartment X', 'A', 'A-101')),
  $$ values ('flat_owner_contacts', 'insert', 'Asha Admin'),
            ('flats', 'insert', 'Asha Admin'),
            ('flats', 'update', 'Asha Admin') $$,
  'the block admin sees who created and changed the flat');
select results_eq(
  format($$ select old_values ->> 'owner_name', new_values ->> 'owner_name'
            from pg_temp.history(array['flats'], %L) where action = 'update' $$,
         tests.flat_id('Apartment X', 'A', 'A-101')),
  $$ values ('Ravi', 'Ravi Kumar') $$,
  'an update shows the old and new value');

select tests.authenticate_as('aa.x@test.local');
select is((select count(*)::int from pg_temp.history(array['flats'], tests.flat_id('Apartment X', 'A', 'A-101'))), 2,
  'the apartment admin sees it too');

select tests.authenticate_as('owner1@test.local');
select is((select count(*)::int from pg_temp.history(array['flats', 'flat_owner_contacts'], tests.flat_id('Apartment X', 'A', 'A-101'))), 0,
  'an owner sees no history');
select tests.authenticate_as('ba.b@test.local');
select is((select count(*)::int from pg_temp.history(array['flats'], tests.flat_id('Apartment X', 'A', 'A-101'))), 0,
  'another block''s admin sees no history');
select tests.authenticate_as('aa.y@test.local');
select is((select count(*)::int from pg_temp.history(array['flats'], tests.flat_id('Apartment X', 'A', 'A-101'))), 0,
  'another apartment''s admin sees no history');
select tests.authenticate_as('super@test.local');
select is((select count(*)::int from pg_temp.history(array['flats'], tests.flat_id('Apartment X', 'A', 'A-101'))), 0,
  'the super admin sees no history');

select tests.authenticate_as('aa.x@test.local');
select lives_ok(
  format($$ select public.set_apartment_settings(%L, 1200, 10, null, 5::smallint, 1::smallint) $$,
         tests.apartment_id('Apartment X')),
  'apartment settings change');
select results_eq(
  format($$ select action, actor_email, new_values ->> 'fixed_maintenance_paise'
            from pg_temp.history(array['apartment_settings'], %L) where action = 'update' $$,
         tests.apartment_id('Apartment X')),
  $$ values ('update', 'Xavier Admin', '120000') $$,
  'settings history shows who changed what');

select * from finish();
rollback;
