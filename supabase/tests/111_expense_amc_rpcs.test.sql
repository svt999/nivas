-- 006 T007, T025: expense and AMC RPC validation, closed-month rules and audit.
begin;
select * from no_plan();

select tests.setup_fixture();

create temp table ctx as
  select tests.block_id('Apartment X', 'A') as a, tests.apartment_id('Apartment X') as apt;
grant select on ctx to authenticated;

select tests.authenticate_as('ba.a@test.local');

-- ================================================================ expenses
select lives_ok(
  $$ select public.add_expense((select a from ctx), date '2026-12-01', 'watchman_salary', 12000, date '2026-12-05', '  December salary ') $$,
  'admin adds an expense');
select results_eq(
  $$ select category, amount_paise, expense_date, note, receipt_path from public.expenses $$,
  $$ values ('watchman_salary', 1200000::bigint, date '2026-12-05', 'December salary', null::text) $$,
  'stored exactly: paise and trimmed note');
select is((select apartment_id from public.expenses), (select apt from ctx), 'apartment id derived from the block');
select is((select created_by from public.expenses), tests.user_id('ba.a@test.local'), 'created_by is the caller');

select throws_ok($$ select public.add_expense((select a from ctx), date '2026-12-01', 'mops', 10, date '2027-01-02') $$,
  'P0001', 'DATE_OUT_OF_MONTH', 'date after the month refused');
select throws_ok($$ select public.add_expense((select a from ctx), date '2026-12-01', 'mops', 10, date '2026-11-30') $$,
  'P0001', 'DATE_OUT_OF_MONTH', 'date before the month refused');
select throws_ok($$ select public.add_expense((select a from ctx), date '2026-12-01', 'mops', 0, date '2026-12-05') $$,
  'P0001', 'INVALID_AMOUNT', 'zero amount refused');
select throws_ok($$ select public.add_expense((select a from ctx), date '2026-12-01', 'mops', -5, date '2026-12-05') $$,
  'P0001', 'INVALID_AMOUNT', 'negative amount refused');
select throws_ok($$ select public.add_expense((select a from ctx), date '2026-12-01', 'mops', 10.001, date '2026-12-05') $$,
  'P0001', 'INVALID_AMOUNT', 'three decimals refused');
select throws_ok($$ select public.add_expense((select a from ctx), date '2026-12-01', 'lift_amc', 10, date '2026-12-05') $$,
  'P0001', 'INVALID_CATEGORY', 'AMC categories cannot be entered as expenses');
select throws_ok($$ select public.add_expense((select a from ctx), date '2026-12-01', null, 10, date '2026-12-05') $$,
  'P0001', 'INVALID_CATEGORY', 'missing category refused');
select throws_ok($$ select public.add_expense((select a from ctx), date '2026-12-01', 'other', 10, date '2026-12-05', '   ') $$,
  'P0001', 'NOTE_REQUIRED', 'Other without a note refused');
select throws_ok(format($$ select public.add_expense((select a from ctx), date '2026-12-01', 'mops', 10, date '2026-12-05', %L) $$, repeat('x', 501)),
  'P0001', 'INVALID_NOTE', 'over-long note refused');

-- Receipt path must sit under this block's folder.
select lives_ok(
  format($$ select public.add_expense((select a from ctx), date '2026-12-01', 'repairs', 800, date '2026-12-06', 'pump', %L) $$,
         (select apt from ctx)::text || '/' || (select a from ctx)::text || '/1735300000000-ab12.jpg'),
  'receipt path inside the block folder accepted');
select throws_ok(
  format($$ select public.add_expense((select a from ctx), date '2026-12-01', 'repairs', 800, date '2026-12-06', 'pump', %L) $$,
         (select apt from ctx)::text || '/' || tests.block_id('Apartment X', 'B')::text || '/x.jpg'),
  'P0001', 'INVALID_RECEIPT_PATH', 'receipt path in another block''s folder refused');
select throws_ok(
  format($$ select public.add_expense((select a from ctx), date '2026-12-01', 'repairs', 800, date '2026-12-06', 'pump', %L) $$,
         (select apt from ctx)::text || '/' || (select a from ctx)::text || '/../x.jpg'),
  'P0001', 'INVALID_RECEIPT_PATH', 'path traversal refused');

-- Table constraint holds even without the RPC.
select throws_ok(
  format($$ insert into public.expenses (apartment_id, block_id, category, amount_paise, expense_date)
            values (%L, %L, 'other', 100, date '2026-12-05') $$, (select apt from ctx), (select a from ctx)),
  '23514', null, 'direct insert of Other without note refused by a check constraint');

-- Edit and delete.
create temp table e as select id from public.expenses where category = 'watchman_salary';
grant select on e to authenticated;
select lives_ok(
  format($$ select public.update_expense(%L, date '2026-12-01', 'watchman_salary', 12500, date '2026-12-06', 'raised') $$, (select id from e)),
  'admin edits an expense');
select results_eq(
  $$ select amount_paise, expense_date, note from public.expenses where id = (select id from e) $$,
  $$ values (1250000::bigint, date '2026-12-06', 'raised') $$, 'edit stored');
select results_eq(
  $$ select old_values->>'amount_paise', new_values->>'amount_paise' from public.spending_history((select a from ctx))
      where row_id = (select id from e) and action = 'update' $$,
  $$ values ('1200000', '1250000') $$, 'edit logged with old and new amount');
select lives_ok(format($$ select public.delete_expense(%L) $$, (select id from e)), 'admin deletes an expense');
select is((select count(*)::int from public.expenses where id = (select id from e)), 0, 'deleted');
select is((select old_values->>'note' from public.spending_history((select a from ctx))
            where row_id = (select id from e) and action = 'delete'), 'raised', 'delete logged with old values');
select throws_ok($$ select public.delete_expense(gen_random_uuid()) $$, 'P0001', 'NOT_FOUND', 'unknown expense not found');

-- ================================================================ AMC
select throws_ok($$ select public.add_amc((select a from ctx), 'pump', 'V', date '2027-01-01', date '2027-12-31', 100) $$,
  'P0001', 'INVALID_AMC_TYPE', 'unknown contract type refused');
select throws_ok($$ select public.add_amc((select a from ctx), 'lift', '  ', date '2027-01-01', date '2027-12-31', 100) $$,
  'P0001', 'INVALID_VENDOR', 'blank vendor refused');
select throws_ok($$ select public.add_amc((select a from ctx), 'lift', 'V', date '2027-01-01', date '2027-01-01', 100) $$,
  'P0001', 'INVALID_DATES', 'end equal to start refused');
select throws_ok($$ select public.add_amc((select a from ctx), 'lift', 'V', date '2027-01-01', date '2026-12-31', 100) $$,
  'P0001', 'INVALID_DATES', 'end before start refused');
select throws_ok($$ select public.add_amc((select a from ctx), 'lift', 'V', date '2027-01-01', date '2027-12-31', 0) $$,
  'P0001', 'INVALID_AMOUNT', 'zero amount refused');

create temp table amc as
  select public.add_amc((select a from ctx), 'lift', ' ABC Elevators ', date '2027-01-01', date '2027-12-31', 36000, 'yearly') as id;
grant select on amc to authenticated;
select results_eq(
  $$ select amc_type, vendor, start_date, end_date, amount_paise, note, paid_on from public.amc_contracts $$,
  $$ values ('lift', 'ABC Elevators', date '2027-01-01', date '2027-12-31', 3600000::bigint, 'yearly', null::date) $$,
  'contract stored unpaid, vendor trimmed, paise exact');

select throws_ok(format($$ select public.mark_amc_unpaid(%L) $$, (select id from amc)), 'P0001', 'NOT_PAID',
  'cannot mark an unpaid contract unpaid');
select lives_ok(format($$ select public.mark_amc_paid(%L, date '2026-12-20') $$, (select id from amc)),
  'mark paid before the start date');
select results_eq(
  $$ select paid_on, start_date, end_date from public.amc_contracts where id = (select id from amc) $$,
  $$ values (date '2026-12-20', date '2027-01-01', date '2027-12-31') $$,
  'payment date stored separately; contract dates unchanged');
select throws_ok(format($$ select public.mark_amc_paid(%L, date '2026-12-21') $$, (select id from amc)), 'P0001', 'ALREADY_PAID',
  'cannot mark paid twice');
select lives_ok(format($$ select public.mark_amc_unpaid(%L) $$, (select id from amc)), 'mark unpaid');
select is((select paid_on from public.amc_contracts where id = (select id from amc)), null::date, 'payment cleared');

-- Late payment: paid after end date, with the pre-filled new term.
create temp table late as
  select public.add_amc((select a from ctx), 'generator', 'Gen Co', date '2026-01-01', date '2026-12-31', 18000) as id;
grant select on late to authenticated;
select lives_ok(
  format($$ select public.mark_amc_paid(%L, date '2027-02-15', date '2027-02-15', date '2028-02-14') $$, (select id from late)),
  'late payment with a new term');
select results_eq(
  $$ select paid_on, start_date, end_date from public.amc_contracts where id = (select id from late) $$,
  $$ values (date '2027-02-15', date '2027-02-15', date '2028-02-14') $$,
  'term moved to start on the payment date');
select throws_ok(
  format($$ select public.mark_amc_paid(public.add_amc((select a from ctx), 'lift', 'V', date '2025-01-01', date '2025-12-31', 1), date '2027-02-15', date '2027-02-15', date '2027-02-15') $$),
  'P0001', 'INVALID_DATES', 'a new term must still end after it starts');

-- Date corrections.
select lives_ok(
  format($$ select public.update_amc_dates(%L, date '2027-02-16', date '2028-02-15', date '2027-02-16') $$, (select id from late)),
  'admin corrects dates');
select results_eq(
  $$ select old_values->>'start_date', new_values->>'start_date' from public.spending_history((select a from ctx))
      where row_id = (select id from late) and action = 'update' and new_values ? 'start_date' order by id desc limit 1 $$,
  $$ values ('2027-02-15', '2027-02-16') $$, 'date correction logged with old and new values');
select throws_ok(
  format($$ select public.update_amc_dates(%L, date '2027-02-16', date '2027-02-16', null) $$, (select id from late)),
  'P0001', 'INVALID_DATES', 'correction cannot make end ≤ start');

-- Update and delete.
select lives_ok(
  format($$ select public.update_amc(%L, 'lift', 'XYZ Lifts', date '2027-01-01', date '2027-12-31', 40000, null) $$, (select id from amc)),
  'admin edits a contract');
select is((select amount_paise from public.amc_contracts where id = (select id from amc)), 4000000::bigint, 'amount updated');
select lives_ok(format($$ select public.delete_amc(%L) $$, (select id from amc)), 'admin deletes a contract');
select throws_ok($$ select public.delete_amc(gen_random_uuid()) $$, 'P0001', 'NOT_FOUND', 'unknown contract not found');

-- ================================================================ closed month (trigger, not only RPCs)
select tests.clear_authentication();
insert into public.expenses (apartment_id, block_id, category, amount_paise, expense_date)
values ((select apt from ctx), (select a from ctx), 'mops', 100, date '2027-02-10');
create or replace function public.month_is_closed(p_block_id uuid, p_month date)
returns boolean language sql stable set search_path = '' as $$ select p_month = date '2027-02-01' $$;
select tests.authenticate_as('ba.a@test.local');

select throws_ok($$ select public.add_expense((select a from ctx), date '2027-02-01', 'mops', 10, date '2027-02-11') $$,
  'P0001', 'MONTH_CLOSED', 'add expense to a closed month refused');
select throws_ok(
  format($$ select public.update_expense(%L, date '2027-02-01', 'mops', 20, date '2027-02-10') $$,
         (select id from public.expenses where expense_date = date '2027-02-10')),
  'P0001', 'MONTH_CLOSED', 'edit expense in a closed month refused');
select throws_ok($$ delete from public.expenses where expense_date = date '2027-02-10' $$,
  'P0001', 'MONTH_CLOSED', 'direct delete in a closed month refused');

-- The late AMC was paid on 16 Feb 2027 (closed).
select throws_ok(format($$ select public.mark_amc_unpaid(%L) $$, (select id from late)),
  'P0001', 'MONTH_CLOSED', 'unmarking an AMC paid in a closed month refused');
select throws_ok(
  format($$ select public.update_amc(%L, 'generator', 'Gen Co', date '2027-02-16', date '2028-02-15', 99999, null) $$, (select id from late)),
  'P0001', 'MONTH_CLOSED', 'changing the amount of an AMC paid in a closed month refused');
select throws_ok(
  format($$ select public.update_amc(%L, 'lift', 'Gen Co', date '2027-02-16', date '2028-02-15', 18000, null) $$, (select id from late)),
  'P0001', 'MONTH_CLOSED', 'changing the type (spending category) in a closed month refused');
select throws_ok(
  format($$ select public.update_amc_dates(%L, date '2027-02-16', date '2028-02-15', date '2027-03-01') $$, (select id from late)),
  'P0001', 'MONTH_CLOSED', 'moving the payment date out of a closed month refused');
select throws_ok(format($$ select public.delete_amc(%L) $$, (select id from late)),
  'P0001', 'MONTH_CLOSED', 'deleting an AMC paid in a closed month refused');
select lives_ok(
  format($$ select public.update_amc_dates(%L, date '2027-03-01', date '2028-02-29', date '2027-02-16') $$, (select id from late)),
  'start/end-only correction allowed in a closed month');
select lives_ok(
  format($$ select public.update_amc(%L, 'generator', 'Gen Co Pvt Ltd', date '2027-03-01', date '2028-02-29', 18000, 'renamed') $$, (select id from late)),
  'vendor/note edit allowed when amount and type are unchanged');
select throws_ok(
  format($$ select public.mark_amc_paid(public.add_amc((select a from ctx), 'lift', 'V', date '2027-01-01', date '2027-12-31', 1), date '2027-02-05') $$),
  'P0001', 'MONTH_CLOSED', 'marking paid into a closed month refused');

select * from finish();
rollback;
