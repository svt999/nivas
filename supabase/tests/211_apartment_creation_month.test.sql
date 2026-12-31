-- New apartments track from their creation month; existing apartments retain manual start months.
begin;
select * from no_plan();

select tests.setup_fixture();

select tests.authenticate_as('super@test.local');
select public.create_apartment('Creation Month Test', '1 Test Lane');
select tests.clear_authentication();

insert into public.memberships (user_id, apartment_id, role)
select tests.user_id('aa.x@test.local'), id, 'apartment_admin'
  from public.apartments where name = 'Creation Month Test';

create temp table created_block as
select b.id as block_id
  from public.blocks b
  join public.apartments a on a.id = b.apartment_id
 where a.name = 'Creation Month Test' and b.name = 'Main';
grant select on created_block to authenticated;

select tests.authenticate_as('aa.x@test.local');
select is(
  (select tracking_start_month
     from public.block_tracking_start_month((select block_id from created_block))),
  date_trunc('month', public.today_ist())::date,
  'new apartment tracking month is its creation month'
);

select public.set_starting_balance((select block_id from created_block), date '2000-01-01', -7502);
select is(
  (select start_month from public.block_starting_balance((select block_id from created_block))),
  (select tracking_start_month
     from public.block_tracking_start_month((select block_id from created_block))),
  'new apartment starting balance uses the fixed tracking month'
);
select is(
  (select opening_paise from public.block_starting_balance((select block_id from created_block))),
  -750200::bigint,
  'negative carry-forward balance is retained'
);
select lives_ok(
  format(
    $$ select public.close_month(%L::uuid, %L::date) $$,
    (select block_id from created_block),
    (select tracking_start_month
       from public.block_tracking_start_month((select block_id from created_block)))
  ),
  'the first tracked month closes without closing an earlier month'
);

select * from finish();
rollback;
