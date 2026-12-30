-- 010 T012 (US6): corrected validation rules (0042). Same valid/invalid values as
-- __tests__/features/payments/validation.test.ts.
begin;
select * from no_plan();

select tests.setup_fixture();
create temp table ctx as select tests.block_id('Apartment X', 'A') as a;
grant select on ctx to authenticated;

-- ------------------------------------------------------------ helpers: UPI ID
select ok(public.is_valid_upi_id('society.funds@okhdfc'), 'normal UPI ID accepted');
select ok(public.is_valid_upi_id('ab@cd'), 'shortest name and handle accepted');
select ok(public.is_valid_upi_id(repeat('a', 253) || '@ok'), '256 characters accepted');
select ok(not public.is_valid_upi_id(repeat('a', 254) || '@ok'), '257 characters refused');
select ok(not public.is_valid_upi_id('a@ok'), 'one-character name refused');
select ok(not public.is_valid_upi_id('name@b'), 'one-character handle refused');
select ok(not public.is_valid_upi_id('name' || '@' || repeat('b', 65)), 'handle over 64 refused');
select ok(not public.is_valid_upi_id('nameatbank'), 'missing @ refused');
select ok(not public.is_valid_upi_id('na@me@bank'), 'two @ refused');
select ok(not public.is_valid_upi_id('Name@bank'), 'upper case refused (stored lower case)');
select ok(not public.is_valid_upi_id('name@1bank'), 'handle must start with a letter');
select ok(not public.is_valid_upi_id(null), 'null refused');

-- ------------------------------------------------------------ helpers: account number
select ok(public.is_valid_account_number('123456789'), '9 digits accepted');
select ok(public.is_valid_account_number('000000000012345678'), '18 digits with leading zeros accepted');
select ok(not public.is_valid_account_number('12345678'), '8 digits refused');
select ok(not public.is_valid_account_number('1234567890123456789'), '19 digits refused');
select ok(not public.is_valid_account_number('12345678a'), 'letters refused');

-- ------------------------------------------------------------ helpers: file names
select ok(public.file_name_ok('qr-abc_1.png', 'qr-', 'jpg|png'), 'QR file accepted');
select ok(public.file_name_ok('qr-' || repeat('a', 80) || '.jpg', 'qr-', 'jpg|png'), '80-character stem accepted');
select ok(not public.file_name_ok('qr-' || repeat('a', 81) || '.jpg', 'qr-', 'jpg|png'), '81-character stem refused');
select ok(not public.file_name_ok('qr-.jpg', 'qr-', 'jpg|png'), 'empty stem refused');
select ok(not public.file_name_ok('qr-a.gif', 'qr-', 'jpg|png'), 'wrong extension refused');
select ok(not public.file_name_ok('a b.jpg', '', 'jpg'), 'space refused');

-- ------------------------------------------------------------ CHECK constraint and RPC (the 0029 bug)
select tests.authenticate_as('ba.a@test.local');
select lives_ok(
  $$ select public.save_payment_details((select a from ctx), 'Society', 'SBI', '000123456789', 'sbin0001234', 'Society.Funds@OKHDFC') $$,
  'valid details save (previously every insert failed on the {2,256} pattern)');
select is((select upi_id from public.block_payment_details), 'society.funds@okhdfc', 'UPI ID stored lower case');
select throws_ok(
  $$ select public.save_payment_details((select a from ctx), 'Society', 'SBI', '000123456789', 'SBIN0001234', 'nameatbank') $$,
  'P0001', 'INVALID_UPI_ID', 'invalid UPI ID refused by the RPC');
select throws_ok(
  $$ select public.save_payment_details((select a from ctx), 'Society', 'SBI', '12345678', 'SBIN0001234', 'ab@cd') $$,
  'P0001', 'INVALID_ACCOUNT_NUMBER', '8-digit account refused by the RPC');
select tests.clear_authentication();
select throws_ok(
  $$ update public.block_payment_details set upi_id = repeat('a', 254) || '@ok' $$,
  '23514', null, 'CHECK constraint refuses a 257-character UPI ID');
select throws_ok(
  $$ update public.block_payment_details set account_number = '12345678a' $$,
  '23514', null, 'CHECK constraint refuses letters in the account number');

-- ------------------------------------------------------------ no repetition count above 255 anywhere
select is(
  (select count(*)::int from pg_constraint c
     join pg_namespace n on n.oid = c.connamespace
    where n.nspname = 'public'
      and pg_get_constraintdef(c.oid) ~ '\{[0-9]*,?(25[6-9]|2[6-9][0-9]|[3-9][0-9][0-9]|[0-9]{4,})\}'),
  0, 'no CHECK constraint uses a regex repetition count above 255');
select is(
  (select count(*)::int from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prosrc ~ '\{[0-9]*,?(25[6-9]|2[6-9][0-9]|[3-9][0-9][0-9]|[0-9]{4,})\}'),
  0, 'no public function uses a regex repetition count above 255');

select * from finish();
rollback;
