-- Payment mobile number: format check and apartment-admin-only changes (0046).
begin;
select * from no_plan();

select tests.setup_fixture();
create temp table ctx as select tests.block_id('Apartment X', 'A') as a;
grant select on ctx to authenticated;
select tests.make_flat('Apartment X', 'A', 'A-1', p_owner_email => 'owner1@test.local');

-- ------------------------------------------------------------ format
select ok(public.is_valid_mobile('9876543210'), '10 digits starting with 9 accepted');
select ok(public.is_valid_mobile('6000000000'), 'starting with 6 accepted');
select ok(not public.is_valid_mobile('5876543210'), 'starting with 5 refused');
select ok(not public.is_valid_mobile('987654321'), '9 digits refused');
select ok(not public.is_valid_mobile('98765432101'), '11 digits refused');
select ok(not public.is_valid_mobile('+919876543210'), 'country code refused (store 10 digits)');
select ok(not public.is_valid_mobile('98765 43210'), 'space refused');
select ok(not public.is_valid_mobile('98765abcde'), 'letters refused');

-- ------------------------------------------------------------ block admin
select tests.authenticate_as('ba.a@test.local');
select lives_ok(
  $$ select public.save_payment_details((select a from ctx), 'Society', 'SBI', '123456789', 'SBIN0001234', 'ab@cd') $$,
  'block admin saves details without a mobile (7-argument call still works)');
select throws_ok(
  $$ select public.save_payment_details((select a from ctx), 'Society', 'SBI', '123456789', 'SBIN0001234', 'ab@cd', null, '1234567890') $$,
  'P0001', 'INVALID_MOBILE', 'a number not starting with 6-9 is refused');
select lives_ok(
  $$ select public.save_payment_details((select a from ctx), 'Society', 'SBI', '123456789', 'SBIN0001234', 'ab@cd', null, ' 9876543210 ') $$,
  'block admin sets the payment mobile');
select is((select payment_mobile from public.block_payment_details), '9876543210', 'stored trimmed');

-- ------------------------------------------------------------ apartment admin
select tests.authenticate_as('aa.x@test.local');
select lives_ok(
  $$ select public.save_payment_details((select a from ctx), 'Society', 'SBI', '123456789', 'SBIN0001234', 'ab@cd', null, '9123456789') $$,
  'apartment admin changes it');
select lives_ok(
  $$ select public.save_payment_details((select a from ctx), 'Society', 'SBI', '123456789', 'SBIN0001234', 'ab@cd', null, null) $$,
  'and can clear it');
select is((select payment_mobile from public.block_payment_details), null::text, 'cleared');
select lives_ok(
  $$ select public.save_payment_details((select a from ctx), 'Society', 'SBI', '123456789', 'SBIN0001234', 'ab@cd', null, '9876543210') $$,
  'set again');

-- ------------------------------------------------------------ admin of another block
select tests.authenticate_as('ba.b@test.local');
select throws_ok(
  $$ select public.save_payment_details((select a from ctx), 'Society', 'SBI', '123456789', 'SBIN0001234', 'ab@cd', null, '9123456789') $$,
  '42501', 'NOT_ALLOWED', 'admin of another block cannot change it');

-- ------------------------------------------------------------ owners and direct writes
select tests.authenticate_as('owner1@test.local');
select is((select payment_mobile from public.block_payment_details), '9876543210', 'owner can see the payment mobile');
select throws_ok(
  $$ select public.save_payment_details((select a from ctx), 'Society', 'SBI', '123456789', 'SBIN0001234', 'ab@cd', null, '9123456789') $$,
  '42501', 'NOT_ALLOWED', 'owner cannot change it');
select throws_ok($$ update public.block_payment_details set payment_mobile = '9123456789' $$, '42501', null,
  'no direct writes');

select tests.clear_authentication();
select throws_ok($$ update public.block_payment_details set payment_mobile = '12345' $$, '23514', null,
  'CHECK constraint refuses an invalid number');
select ok(
  (select count(*) from public.audit_log
    where table_name = 'block_payment_details' and new_values ? 'payment_mobile') >= 1,
  'mobile changes are in the payment details history');

select * from finish();
rollback;
