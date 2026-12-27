-- 007 T007, T017: payment-qr (block members read, admins write) and payment-screenshots (flat owner
-- and block admins only) buckets are private and correctly scoped.
begin;
select * from no_plan();

select tests.setup_fixture();

select tests.make_flat('Apartment X', 'A', 'A-1', p_owner_email => 'owner1@test.local');
select tests.make_flat('Apartment X', 'A', 'A-2', p_owner_email => 'owner2@test.local');

create temp table p as
  select tests.apartment_id('Apartment X')::text || '/' || tests.block_id('Apartment X', 'A')::text as a_dir,
         tests.apartment_id('Apartment X')::text || '/' || tests.block_id('Apartment X', 'B')::text as b_dir,
         tests.apartment_id('Apartment Y')::text || '/' || tests.block_id('Apartment X', 'A')::text as forged_dir,
         tests.flat_id('Apartment X', 'A', 'A-1')::text as f1,
         tests.flat_id('Apartment X', 'A', 'A-2')::text as f2;
grant select on p to authenticated;

select is((select public from storage.buckets where id = 'payment-qr'), false, 'QR bucket is private');
select is((select allowed_mime_types from storage.buckets where id = 'payment-qr'), array['image/jpeg', 'image/png'], 'QR: JPEG or PNG');
select is((select public from storage.buckets where id = 'payment-screenshots'), false, 'screenshot bucket is private');
select is((select file_size_limit from storage.buckets where id = 'payment-screenshots'), 1048576::bigint, '1 MB limit');

-- Path parsing
select is(public.payment_qr_block_id((select a_dir from p) || '/qr-1.png'), tests.block_id('Apartment X', 'A'), 'QR path maps to block');
select is(public.payment_qr_block_id((select a_dir from p) || '/1.png'), null::uuid, 'QR file must start with qr-');
select is(public.payment_qr_block_id((select forged_dir from p) || '/qr-1.png'), null::uuid, 'forged apartment refused');
select is(public.payment_screenshot_flat_id((select a_dir from p) || '/' || (select f1 from p) || '/s.jpg'),
  tests.flat_id('Apartment X', 'A', 'A-1'), 'screenshot path maps to flat');
select is(public.payment_screenshot_flat_id((select b_dir from p) || '/' || (select f1 from p) || '/s.jpg'), null::uuid,
  'flat must belong to the block in the path');

-- ================================================================ QR
select tests.authenticate_as('ba.a@test.local');
select lives_ok(format($$ insert into storage.objects (bucket_id, name) values ('payment-qr', %L) $$, (select a_dir from p) || '/qr-1.png'),
  'admin uploads the QR');
select throws_ok(format($$ insert into storage.objects (bucket_id, name) values ('payment-qr', %L) $$, (select b_dir from p) || '/qr-2.png'),
  '42501', null, 'admin cannot upload into another block');
select tests.authenticate_as('owner2@test.local');
select is((select count(*)::int from storage.objects where bucket_id = 'payment-qr'), 1, 'owner reads the block QR');
select throws_ok(format($$ insert into storage.objects (bucket_id, name) values ('payment-qr', %L) $$, (select a_dir from p) || '/qr-3.png'),
  '42501', null, 'owner cannot upload a QR');
select tests.authenticate_as('ba.b@test.local');
select is((select count(*)::int from storage.objects where bucket_id = 'payment-qr'), 0, 'block B admin cannot read block A QR');

-- ================================================================ screenshots
select tests.authenticate_as('owner1@test.local');
select lives_ok(format($$ insert into storage.objects (bucket_id, name) values ('payment-screenshots', %L) $$,
  (select a_dir from p) || '/' || (select f1 from p) || '/s1.jpg'), 'owner uploads into own flat folder');
select throws_ok(format($$ insert into storage.objects (bucket_id, name) values ('payment-screenshots', %L) $$,
  (select a_dir from p) || '/' || (select f2 from p) || '/s2.jpg'), '42501', null, 'owner cannot upload into another flat');
select is((select count(*)::int from storage.objects where bucket_id = 'payment-screenshots'), 1, 'owner reads own screenshot');

select tests.authenticate_as('owner2@test.local');
select is((select count(*)::int from storage.objects where bucket_id = 'payment-screenshots'), 0, 'another owner cannot read it');
select tests.authenticate_as('ba.a@test.local');
select is((select count(*)::int from storage.objects where bucket_id = 'payment-screenshots'), 1, 'block admin reads it');
select tests.authenticate_as('ba.b@test.local');
select is((select count(*)::int from storage.objects where bucket_id = 'payment-screenshots'), 0, 'block B admin cannot');
select tests.authenticate_as('aa.y@test.local');
select is((select count(*)::int from storage.objects where bucket_id = 'payment-screenshots'), 0, 'other apartment cannot');
select tests.authenticate_as('super@test.local');
select is((select count(*)::int from storage.objects where bucket_id = 'payment-screenshots'), 0, 'super admin cannot');

select * from finish();
rollback;
