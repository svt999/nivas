-- 017 T027: who pays each bill.
begin;
select * from no_plan();

select tests.setup_fixture();
create temp table ctx as
  select tests.block_id('Apartment X', 'A') as a, tests.block_id('Apartment X', 'B') as b,
         tests.apartment_id('Apartment X') as apt;
grant select on ctx to authenticated;
create function pg_temp.bill(p_flat text, p_month date default '2026-11-01') returns uuid language sql security definer as $$
  select b.id from public.bills b where b.flat_id = tests.flat_id('Apartment X', 'A', p_flat) and b.billing_month = p_month
$$;

select tests.make_flat('Apartment X', 'A', 'A-1', 'Olga One');
select tests.make_flat('Apartment X', 'A', 'A-2', 'Olga Two');
select tests.make_flat('Apartment X', 'A', 'A-3', 'Olga Three');
select tests.make_flat('Apartment X', 'A', 'A-4', 'Olga Four', p_owner_email => 'owner4@test.local');
select tests.make_tenancy(tests.flat_id('Apartment X', 'A', 'A-1'), 'Tina', p_payer => 'tenant');
select tests.make_tenancy(tests.flat_id('Apartment X', 'A', 'A-2'), 'Theo', p_payer => 'owner');
select tests.make_tenancy(tests.flat_id('Apartment X', 'A', 'A-3'), 'Tess', p_payer => 'split');
select tests.authenticate_as('ba.a@test.local');
select public.set_block_settings((select a from ctx), 1000, null, null, null, null);
select public.save_payment_details((select a from ctx), 'Assoc', 'SBI', '123456789', 'SBIN0001234', 'assoc@sbi');
select public.add_tanker_delivery((select a from ctx), date '2026-11-01', date '2026-11-05', 23, 1400, 10, 'V');
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-1'), date '2026-11-01', 15000, 'none', null, null, true);
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-2'), date '2026-11-01', 15000, 'none', null, null, true);
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-3'), date '2026-11-01', 15000, 'none', null, null, true);
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-4'), date '2026-11-01', 15000, 'none', null, null, true);
select * from public.generate_bills((select a from ctx), date '2026-11-01');
select tests.clear_authentication();

select results_eq($$ select f.flat_number::text, bp.payer, bp.owner_name, bp.tenant_name from public.bill_payers bp join public.flats f on f.id = bp.flat_id order by 1 $$,
  $$ values ('A-1', 'tenant', 'Olga One', 'Tina'), ('A-2', 'owner', 'Olga Two', 'Theo'), ('A-3', 'split', 'Olga Three', 'Tess'), ('A-4', 'owner', 'Olga Four', null) $$,
  'the payer and names come from the setting on the bill date');
select is((select count(distinct total_paise)::int from public.bills), 1, 'renting does not change the amount');
select is((select total_paise from public.bills where id = pg_temp.bill('A-3')), 310000::bigint, '₹1,000 + ₹2,100');
select is((select amount_paise from public.bill_party_state(pg_temp.bill('A-3'), 'owner')), 100000::bigint, 'split: owner pays maintenance');
select is((select amount_paise from public.bill_party_state(pg_temp.bill('A-3'), 'tenant')), 210000::bigint, 'split: tenant pays water');
select is((select sum(s.amount_paise) from unnest(array['owner', 'tenant']) p cross join lateral public.bill_party_state(pg_temp.bill('A-3'), p) s), 310000::numeric, 'the parts add up');
select is((select count(*)::int from public.bill_party_state(pg_temp.bill('A-1'), 'owner')), 0, 'tenant pays all: the owner has no part');
select is((select amount_paise from public.bill_party_state(pg_temp.bill('A-1'), 'tenant')), 310000::bigint, 'and the tenant has all of it');
select is((select amount_paise from public.bill_party_state(pg_temp.bill('A-2'), 'owner')), 310000::bigint, 'owner pays all');
select throws_ok($$ insert into public.bill_payers (bill_id, apartment_id, block_id, flat_id, billing_month, payer, owner_name)
  select gen_random_uuid(), apt, a, tests.flat_id('Apartment X', 'A', 'A-4'), date '2026-11-01', 'tenant', 'X' from ctx $$, '23514', null, 'a tenant payer needs a tenancy');

-- Regenerating keeps the payer although the setting and names have changed since.
update public.tenancies set payer_setting = 'owner', tenant_name = 'Renamed' where tenant_name = 'Tess';
update public.flats set owner_name = 'New Owner' where flat_number = 'A-3';
select tests.authenticate_as('ba.a@test.local');
select public.save_meter_reading(tests.flat_id('Apartment X', 'A', 'A-3'), date '2026-11-01', 16000, 'none', null, null, true);
select * from public.generate_bills((select a from ctx), date '2026-11-01');
select tests.clear_authentication();
select isnt((select total_paise from public.bills where id = pg_temp.bill('A-3')), 310000::bigint, 'the bill was regenerated');
select results_eq($$ select payer, owner_name, tenant_name from public.bill_payers where bill_id = pg_temp.bill('A-3') $$,
  $$ values ('split', 'Olga Three', 'Tess') $$, 'the payer and names are kept');
select is((select s.owner_part + s.tenant_part - b.total_paise from public.bills b,
  lateral (select (select amount_paise from public.bill_party_state(b.id, 'owner')) as owner_part, (select amount_paise from public.bill_party_state(b.id, 'tenant')) as tenant_part) s
  where b.id = pg_temp.bill('A-3')), 0::bigint, 'parts still add up');

-- ================================================================ change_bill_payer
select tests.authenticate_as('owner4@test.local');
select throws_ok($$ select public.change_bill_payer(pg_temp.bill('A-4'), 'owner') $$, '42501', 'NOT_ALLOWED', 'an owner cannot');
select throws_ok($$ update public.bill_payers set payer = 'owner' $$, '42501', null, 'no direct writes');
select tests.authenticate_as('ba.b@test.local');
select throws_ok($$ select public.change_bill_payer(pg_temp.bill('A-1'), 'owner') $$, '42501', 'NOT_ALLOWED', 'another block''s admin cannot');
select is((select count(*)::int from public.bill_payers), 0, 'or read them');
select tests.authenticate_as('ba.a@test.local');
select lives_ok($$ select public.change_bill_payer(pg_temp.bill('A-1'), 'split') $$, 'the admin can');
select is((select payer from public.bill_payers where bill_id = pg_temp.bill('A-1')), 'split', 'changed');
select ok(exists (select 1 from public.audit_history(array['bill_payers'], pg_temp.bill('A-1')) h where h.old_values ->> 'payer' = 'tenant' and h.new_values ->> 'payer' = 'split'), 'and logged');
select throws_ok($$ select public.change_bill_payer(pg_temp.bill('A-1'), 'nobody') $$, 'P0001', 'INVALID_PAYER', 'unknown payer');
select throws_ok($$ select public.change_bill_payer(pg_temp.bill('A-4'), 'tenant') $$, 'P0001', 'INVALID_PAYER', 'no tenant on this bill');
select public.record_cash_payment(pg_temp.bill('A-1'), 100, date '2026-12-01', null, 'tenant');
select throws_ok($$ select public.change_bill_payer(pg_temp.bill('A-1'), 'owner') $$, 'P0001', 'PAYER_LOCKED', 'not once a payment exists');
select public.end_tenancy((select id from public.tenancies where tenant_name = 'Theo'));
select throws_ok($$ select public.change_bill_payer(pg_temp.bill('A-2'), 'tenant') $$, 'P0001', 'TENANCY_ENDED', 'not to a tenant who has left');

select public.set_starting_balance((select a from ctx), date '2026-11-01', 0);
select public.close_month((select a from ctx), date '2026-11-01');
select throws_ok($$ select public.change_bill_payer(pg_temp.bill('A-3'), 'owner') $$, 'P0001', 'MONTH_CLOSED', 'not in a closed month');
select tests.clear_authentication();
select throws_ok($$ update public.bill_payers set payer = 'owner' where bill_id = pg_temp.bill('A-3') $$, 'P0001', 'MONTH_CLOSED', 'even directly');

select * from finish();
rollback;
