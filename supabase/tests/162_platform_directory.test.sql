-- Apartment list and apartment detail (0049).
begin;
select * from no_plan();

select tests.setup_fixture();
select tests.make_flat('Apartment X', 'A', 'A-1', p_owner_name => 'Asha Rao', p_mobile => '+919876543210',
                       p_owner_email => 'ba.a@test.local');
select tests.make_flat('Apartment X', 'A', 'A-2', p_owner_email => 'owner1@test.local');
select tests.make_flat('Apartment X', 'B', 'B-1', p_owner_email => 'owner2@test.local');

-- ------------------------------------------------------------ list
select tests.authenticate_as('super@test.local');
select is((select count(*)::int from public.platform_apartments()), 2, 'both apartments listed');
select is((select row(blocks, flats, users)::text from public.platform_apartments() where name = 'Apartment X'),
  '(2,3,5)', 'X: 2 blocks, 3 flats, 5 users (aa.x, ba.a, ba.b, owner1, owner2)');
select is((select admin_email from public.platform_apartments() where name = 'Apartment X'),
  'aa.x@test.local', 'X admin email');
select is((select count(*)::int from public.platform_apartments('apartment y')), 1, 'search is case-insensitive');
select is((select count(*)::int from public.platform_apartments('zzz')), 0, 'search with no match');
select throws_ok(format($$ select * from public.platform_apartments(%L) $$, repeat('a', 121)),
  'P0001', 'INVALID_SEARCH', 'search over 120 characters refused');

-- ------------------------------------------------------------ detail
create temp table d as select public.platform_apartment_detail(tests.apartment_id('Apartment X')) as doc;
select is(jsonb_array_length((select doc -> 'blocks' from d)), 2, 'detail: 2 blocks');
select is(jsonb_array_length((select doc -> 'flats' from d)), 3, 'detail: 3 flats');
select is(jsonb_array_length((select doc -> 'users' from d)), 5, 'detail: each person once');
select is((select jsonb_array_length(u -> 'roles') from d, jsonb_array_elements(doc -> 'users') u
            where u ->> 'email' = 'ba.a@test.local'), 2, 'owner and block admin shown as one person with two roles');
select is((select u ->> 'name' from d, jsonb_array_elements(doc -> 'users') u
            where u ->> 'email' = 'ba.a@test.local'), 'Asha Rao', 'name from the owned flat');
select is((select u ->> 'mobile' from d, jsonb_array_elements(doc -> 'users') u
            where u ->> 'email' = 'ba.a@test.local'), '+919876543210', 'mobile from the owned flat');
select is((select u ->> 'status' from d, jsonb_array_elements(doc -> 'users') u
            where u ->> 'email' = 'owner1@test.local'), 'invited', 'never signed in shows invited');
select throws_ok($$ select public.platform_apartment_detail(gen_random_uuid()) $$, 'P0001', 'NOT_FOUND',
  'unknown apartment');

select tests.clear_authentication();
select is((select count(*)::int from public.platform_audit_log where action = 'view.apartment'
             and apartment_id = tests.apartment_id('Apartment X')), 1, 'opening an apartment is logged');
select ok((select count(*) from public.platform_audit_log where action = 'view.apartments') >= 1,
  'viewing the list is logged');

-- ------------------------------------------------------------ refused for everyone else
select tests.authenticate_as('aa.x@test.local');
select throws_ok($$ select * from public.platform_apartments() $$, '42501', 'NOT_ALLOWED', 'apartment admin: list refused');
select throws_ok(format($$ select public.platform_apartment_detail(%L) $$, tests.apartment_id('Apartment X')),
  '42501', 'NOT_ALLOWED', 'apartment admin: detail refused, even for their own apartment');
select tests.authenticate_as('owner1@test.local');
select throws_ok($$ select * from public.platform_apartments() $$, '42501', 'NOT_ALLOWED', 'owner: list refused');
select tests.authenticate_as('outsider@test.local');
select throws_ok(format($$ select public.platform_log_view(%L, null, 'home') $$, tests.apartment_id('Apartment X')),
  '42501', 'NOT_ALLOWED', 'outsider: view log refused');

select * from finish();
rollback;
