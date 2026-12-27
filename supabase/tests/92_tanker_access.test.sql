-- T031, T035, T036: tanker access isolation, audit and support read (US4, US5).
begin;
select * from no_plan();

select tests.setup_fixture();

-- Owner of a flat in block A.
insert into public.flats (apartment_id, block_id, flat_number, owner_name)
values (tests.apartment_id('Apartment X'), tests.block_id('Apartment X', 'A'), 'A-1', 'Owner One');
select tests.make_membership('owner1@test.local', 'owner', 'Apartment X', 'A',
  (select id from public.flats where flat_number = 'A-1'));

create temp table ctx as
  select tests.block_id('Apartment X', 'A') as a, tests.block_id('Apartment X', 'B') as b,
         tests.block_id('Apartment Y', 'Main') as y;
grant select on ctx to authenticated;

select tests.authenticate_as('ba.a@test.local');
select public.add_tanker_delivery((select a from ctx), date '2027-03-01', date '2027-03-05', 5, 1400, 10, 'Vendor');
select tests.clear_authentication();
create temp table d as select id from public.tanker_deliveries limit 1;
grant select on d to authenticated;

-- ---------------------------------------------------------------- readers
select tests.authenticate_as('ba.a@test.local');
select is((select count(*)::int from public.tanker_deliveries), 1, 'block admin reads own block');
select tests.authenticate_as('aa.x@test.local');
select is((select count(*)::int from public.tanker_deliveries), 1, 'apartment admin reads the block');
select lives_ok($$ select public.add_tanker_delivery((select a from ctx), date '2027-03-01', date '2027-03-06', 1, 1, 1, 'AptAdmin') $$,
  'apartment admin can write in the block');
select tests.authenticate_as('owner1@test.local');
select is((select count(*)::int from public.tanker_deliveries), 2, 'owner reads the block''s deliveries');
select is((select total_tankers from public.tanker_month_summary((select a from ctx), date '2027-03-01')), 6::bigint,
  'owner reads the summary');

-- ---------------------------------------------------------------- owner cannot write
select throws_ok($$ select public.add_tanker_delivery((select a from ctx), date '2027-03-01', date '2027-03-07', 1, 1, 1, 'V') $$,
  '42501', 'NOT_ALLOWED', 'owner cannot add');
select throws_ok(format($$ select public.update_tanker_delivery(%L, date '2027-03-01', date '2027-03-07', 1, 1, 1, 'V') $$,
  (select id from d)), '42501', 'NOT_ALLOWED', 'owner cannot edit');
select throws_ok(format($$ select public.delete_tanker_delivery(%L) $$, (select id from d)),
  '42501', 'NOT_ALLOWED', 'owner cannot delete');
select throws_ok(format($$ insert into public.tanker_deliveries (apartment_id, block_id, delivery_date, tanker_count, rate_paise, capacity_litres, vendor)
  values (%L, %L, date '2027-03-07', 1, 1, 1000, 'V') $$, tests.apartment_id('Apartment X'), (select a from ctx)),
  '42501', null, 'owner direct insert refused by RLS');
select is((with u as (update public.tanker_deliveries set vendor = 'Hacked' returning 1) select count(*)::int from u), 0,
  'owner direct update changes nothing');
select throws_ok($$ select * from public.tanker_history((select a from ctx)) $$, '42501', 'NOT_ALLOWED',
  'owner cannot read history');
select throws_ok($$ select * from public.tanker_prefill((select a from ctx)) $$, '42501', 'NOT_ALLOWED',
  'owner cannot call pre-fill');

-- ---------------------------------------------------------------- cross-block, same apartment
select tests.authenticate_as('ba.b@test.local');
select is((select count(*)::int from public.tanker_deliveries), 0, 'admin of block B reads nothing of block A');
select throws_ok($$ select public.add_tanker_delivery((select a from ctx), date '2027-03-01', date '2027-03-07', 1, 1, 1, 'V') $$,
  '42501', 'NOT_ALLOWED', 'admin of block B cannot add to block A');
select throws_ok(format($$ select public.update_tanker_delivery(%L, date '2027-03-01', date '2027-03-07', 1, 1, 1, 'V') $$,
  (select id from d)), 'P0001', 'NOT_FOUND', 'admin of block B cannot see or edit a block A delivery');
select throws_ok(format($$ select public.delete_tanker_delivery(%L) $$, (select id from d)),
  'P0001', 'NOT_FOUND', 'admin of block B cannot delete a block A delivery');
select throws_ok($$ select * from public.tanker_history((select a from ctx)) $$, '42501', 'NOT_ALLOWED',
  'admin of block B cannot read block A history');

-- ---------------------------------------------------------------- cross-apartment
select tests.authenticate_as('aa.y@test.local');
select is((select count(*)::int from public.tanker_deliveries), 0, 'another apartment''s admin reads nothing');
select throws_ok($$ select public.add_tanker_delivery((select a from ctx), date '2027-03-01', date '2027-03-07', 1, 1, 1, 'V') $$,
  '42501', 'NOT_ALLOWED', 'another apartment''s admin cannot add');
select tests.authenticate_as('outsider@test.local');
select is((select count(*)::int from public.tanker_deliveries), 0, 'user without memberships reads nothing');

-- ---------------------------------------------------------------- mismatched ids refused
select tests.authenticate_as('ba.a@test.local');
select throws_ok(format($$ insert into public.tanker_deliveries (apartment_id, block_id, delivery_date, tanker_count, rate_paise, capacity_litres, vendor)
  values (%L, %L, date '2027-03-07', 1, 1, 1000, 'V') $$, tests.apartment_id('Apartment Y'), (select a from ctx)),
  '23503', null, 'apartment id that does not match the block is refused');

-- ---------------------------------------------------------------- audit and history
select public.update_tanker_delivery((select id from d), date '2027-03-01', date '2027-03-05', 7, 1500, 10, 'Vendor');
select public.delete_tanker_delivery((select id from d));
select results_eq(
  $$ select action from public.tanker_history((select a from ctx)) where row_id = (select id from d) order by id $$,
  $$ values ('insert'), ('update'), ('delete') $$,
  'history shows insert, update and the deleted row');
select results_eq(
  $$ select old_values->>'tanker_count', new_values->>'tanker_count'
       from public.tanker_history((select a from ctx)) where action = 'update' and row_id = (select id from d) $$,
  $$ values ('5', '7') $$, 'update history keeps old and new values');
select is((select old_values->>'vendor' from public.tanker_history((select a from ctx))
            where action = 'delete' and row_id = (select id from d)), 'Vendor', 'delete history keeps the old values');
select is((select actor_email from public.tanker_history((select a from ctx)) where action = 'update' limit 1),
  'ba.a@test.local', 'history shows who made the change');
select throws_ok($$ update public.audit_log set action = 'insert' $$, '42501', null, 'audit rows cannot be updated');
select throws_ok($$ delete from public.audit_log $$, '42501', null, 'audit rows cannot be deleted');

-- ---------------------------------------------------------------- super admin
select tests.authenticate_as('super@test.local');
select is((select count(*)::int from public.tanker_deliveries), 0, 'super admin reads no deliveries directly');
select throws_ok($$ select * from public.support_read_tanker_summary((select a from ctx), date '2027-03-01') $$,
  '42501', 'NOT_ALLOWED', 'no grant: support summary refused');

select tests.clear_authentication();
insert into public.support_access (apartment_id, hours, starts_at, expires_at, granted_by)
values (tests.apartment_id('Apartment X'), 2, now(), now() + interval '2 hours', tests.user_id('aa.x@test.local'));

select tests.authenticate_as('aa.y@test.local');
select throws_ok($$ select * from public.support_read_tanker_summary((select a from ctx), date '2027-03-01') $$,
  '42501', 'NOT_ALLOWED', 'non-super-admin cannot use the support function');
select tests.authenticate_as('super@test.local');
select lives_ok($$ select * from public.support_read_tanker_summary((select a from ctx), date '2027-03-01') $$,
  'active grant: support summary works');
select is((select count(*)::int from public.tanker_deliveries), 0, 'a grant still gives no direct table read');
select tests.clear_authentication();
select is((select count(*)::int from public.support_access_log where event = 'used' and detail->>'read' = 'tanker_month_summary'),
  1, 'the support read was logged');

update public.support_access set expires_at = now() - interval '1 minute', starts_at = now() - interval '2 hours'
 where apartment_id = tests.apartment_id('Apartment X');
select tests.authenticate_as('super@test.local');
select throws_ok($$ select * from public.support_read_tanker_summary((select a from ctx), date '2027-03-01') $$,
  '42501', 'NOT_ALLOWED', 'expired grant: support summary refused');
select tests.clear_authentication();
update public.support_access set expires_at = now() + interval '1 hour', starts_at = now() - interval '1 hour',
  revoked_at = now() where apartment_id = tests.apartment_id('Apartment X');
select tests.authenticate_as('super@test.local');
select throws_ok($$ select * from public.support_read_tanker_summary((select a from ctx), date '2027-03-01') $$,
  '42501', 'NOT_ALLOWED', 'revoked grant: support summary refused');
-- ---------------------------------------------------------------- suspended apartment
select tests.clear_authentication();
update public.apartments set status = 'suspended', suspended_at = now() where id = tests.apartment_id('Apartment X');
select tests.authenticate_as('ba.a@test.local');
select is((select count(*)::int from public.tanker_deliveries), 0, 'suspended apartment: deliveries not readable');
select throws_ok($$ select public.add_tanker_delivery((select a from ctx), date '2027-03-01', date '2027-03-08', 1, 1, 1, 'V') $$,
  '42501', 'NOT_ALLOWED', 'suspended apartment: no writes');

select * from finish();
rollback;
