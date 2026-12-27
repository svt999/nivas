-- 006 T009: receipts bucket is private and block-scoped (research R7, FR-015).
begin;
select * from no_plan();

select tests.setup_fixture();

insert into public.flats (apartment_id, block_id, flat_number, owner_name)
values (tests.apartment_id('Apartment X'), tests.block_id('Apartment X', 'A'), 'A-1', 'Owner One');
select tests.make_membership('owner1@test.local', 'owner', 'Apartment X', 'A',
  (select id from public.flats where flat_number = 'A-1'));

create temp table p as
  select tests.apartment_id('Apartment X')::text || '/' || tests.block_id('Apartment X', 'A')::text as a_dir,
         tests.apartment_id('Apartment X')::text || '/' || tests.block_id('Apartment X', 'B')::text as b_dir,
         tests.apartment_id('Apartment Y')::text || '/' || tests.block_id('Apartment X', 'A')::text as forged_dir;
grant select on p to authenticated;

select is((select public from storage.buckets where id = 'receipts'), false, 'receipts bucket is private');
select is((select file_size_limit from storage.buckets where id = 'receipts'), 1048576::bigint, '1 MB upload limit');
select is((select allowed_mime_types from storage.buckets where id = 'receipts'), array['image/jpeg'], 'JPEG only');

-- receipt_block_id parsing
select is(public.receipt_block_id((select a_dir from p) || '/r1.jpg'), tests.block_id('Apartment X', 'A'), 'valid path maps to its block');
select is(public.receipt_block_id((select forged_dir from p) || '/r1.jpg'), null::uuid, 'apartment segment must match the block');
select is(public.receipt_block_id('not-a-uuid/also-not/r1.jpg'), null::uuid, 'malformed path maps to nothing');
select is(public.receipt_block_id((select a_dir from p) || '/../r1.jpg'), null::uuid, 'traversal maps to nothing');

-- ---------------------------------------------------------------- block admin uploads
select tests.authenticate_as('ba.a@test.local');
select lives_ok(format($$ insert into storage.objects (bucket_id, name) values ('receipts', %L) $$, (select a_dir from p) || '/r1.jpg'),
  'block admin uploads into own block folder');
select throws_ok(format($$ insert into storage.objects (bucket_id, name) values ('receipts', %L) $$, (select b_dir from p) || '/r2.jpg'),
  '42501', null, 'block admin cannot upload into another block folder');
select throws_ok(format($$ insert into storage.objects (bucket_id, name) values ('receipts', %L) $$, (select forged_dir from p) || '/r3.jpg'),
  '42501', null, 'forged apartment segment refused');
select is((select count(*)::int from storage.objects where bucket_id = 'receipts'), 1, 'block admin reads own receipts');

-- ---------------------------------------------------------------- owner reads, cannot write
select tests.authenticate_as('owner1@test.local');
select is((select count(*)::int from storage.objects where bucket_id = 'receipts'), 1, 'owner reads the block''s receipts');
select throws_ok(format($$ insert into storage.objects (bucket_id, name) values ('receipts', %L) $$, (select a_dir from p) || '/r4.jpg'),
  '42501', null, 'owner cannot upload');
-- Direct SQL deletes on storage tables may be blocked by Storage itself, so check the delete rule.
select is(public.is_block_admin(public.receipt_block_id((select a_dir from p) || '/r1.jpg')), false,
  'owner fails the delete/update policy rule');
select ok(exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
                   and policyname = 'receipts_delete' and cmd = 'DELETE'),
  'a receipts delete policy exists');

-- ---------------------------------------------------------------- other users
select tests.authenticate_as('ba.b@test.local');
select is((select count(*)::int from storage.objects where bucket_id = 'receipts'), 0, 'admin of block B cannot read block A receipts');
select tests.authenticate_as('aa.y@test.local');
select is((select count(*)::int from storage.objects where bucket_id = 'receipts'), 0, 'another apartment cannot read');
select tests.authenticate_as('super@test.local');
select is((select count(*)::int from storage.objects where bucket_id = 'receipts'), 0, 'super admin cannot read receipts');

select tests.authenticate_as('ba.a@test.local');
select is(public.is_block_admin(public.receipt_block_id((select a_dir from p) || '/r1.jpg')), true,
  'block admin passes the delete/update policy rule');

select * from finish();
rollback;
