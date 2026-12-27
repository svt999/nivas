-- Local development seed (quickstart.md personas). Runs after all migrations on `supabase db reset`.
-- Sign in with a magic link for any of these emails; read the email in the local mail catcher
-- at http://localhost:54324.
--
--   aa.x@test.local   apartment admin, Apartment X (free plan; blocks A and B)
--   ba.a@test.local   block admin of A, and owner of flat A-103 (handover scenarios, quickstart #18)
--   ba.b@test.local   block admin of B
--   aa.y@test.local   apartment admin, Apartment Y (block Main)
--   super@test.local  super admin (no access to apartment data in this feature)

do $$
declare
  v_email text;
  v_id uuid;
begin
  foreach v_email in array array[
    'aa.x@test.local', 'ba.a@test.local', 'ba.b@test.local', 'aa.y@test.local', 'super@test.local']
  loop
    v_id := gen_random_uuid();
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change)
    values (
      '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email, '',
      now(), '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');
    insert into auth.identities (
      id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
    values (
      gen_random_uuid(), v_id, jsonb_build_object('sub', v_id::text, 'email', v_email,
        'email_verified', true), 'email', v_id::text, now(), now(), now());
  end loop;
end;
$$;

insert into public.apartments (name, address, plan) values
  ('Apartment X', '1 Lake Road, Hyderabad', 'free'),
  ('Apartment Y', '22 Hill Street, Pune', 'free');

insert into public.blocks (apartment_id, name)
select a.id, b.name
from public.apartments a
join (values ('Apartment X', 'A'), ('Apartment X', 'B'), ('Apartment Y', 'Main')) as b (apt, name)
  on b.apt = a.name;

insert into public.memberships (user_id, apartment_id, block_id, role)
select u.id, a.id, b.id, m.role
from (values
  ('aa.x@test.local', 'Apartment X', null, 'apartment_admin'),
  ('ba.a@test.local', 'Apartment X', 'A', 'block_admin'),
  ('ba.b@test.local', 'Apartment X', 'B', 'block_admin'),
  ('aa.y@test.local', 'Apartment Y', null, 'apartment_admin')
) as m (email, apt, block, role)
join auth.users u on u.email = m.email
join public.apartments a on a.name = m.apt
left join public.blocks b on b.apartment_id = a.id and b.name = m.block;

insert into public.platform_admins (user_id)
select id from auth.users where email = 'super@test.local';

-- Sensible starting tanker rate so the apartment is ready to use (SC-005).
update public.apartment_settings set tanker_rate_paise = 140000;

-- Flats exist only once the US1 migration (0004) is applied.
do $$
declare
  v_block uuid;
  v_apartment uuid;
  v_flat uuid;
begin
  if to_regclass('public.flats') is null then
    return;
  end if;

  select b.id, b.apartment_id into v_block, v_apartment
  from public.blocks b join public.apartments a on a.id = b.apartment_id
  where a.name = 'Apartment X' and b.name = 'A';

  insert into public.flats (apartment_id, block_id, flat_number, owner_name)
  values (v_apartment, v_block, 'A-103', 'Ravi Kumar')
  returning id into v_flat;
  insert into public.flat_owner_contacts (flat_id, apartment_id, block_id, email, mobile)
  values (v_flat, v_apartment, v_block, 'ba.a@test.local', '+919876500103');
  insert into public.meters (flat_id, apartment_id, block_id, digits, starting_reading)
  values (v_flat, v_apartment, v_block, 5, 1234);
  insert into public.memberships (user_id, apartment_id, block_id, flat_id, role)
  select id, v_apartment, v_block, v_flat, 'owner' from auth.users where email = 'ba.a@test.local';

  -- A second flat with a different owner (feature 009): once bills are generated, the owner Bills
  -- tab shows both flats, and this owner's name and contacts must never appear there.
  insert into public.flats (apartment_id, block_id, flat_number, owner_name)
  values (v_apartment, v_block, 'A-104', 'Meena Rao')
  returning id into v_flat;
  insert into public.flat_owner_contacts (flat_id, apartment_id, block_id, email, mobile)
  values (v_flat, v_apartment, v_block, 'meena@example.com', '+919876500104');
  insert into public.meters (flat_id, apartment_id, block_id, digits, starting_reading)
  values (v_flat, v_apartment, v_block, 5, 2000);
end;
$$;

-- Block A expenses and contracts (feature 006), dated relative to today so the month view has data
-- and the generator AMC shows a renewal reminder on the admin home.
do $$
declare
  v_block uuid;
  v_apartment uuid;
  v_month date := date_trunc('month', current_date)::date;
begin
  if to_regclass('public.amc_contracts') is null then
    return;
  end if;

  select b.id, b.apartment_id into v_block, v_apartment
  from public.blocks b join public.apartments a on a.id = b.apartment_id
  where a.name = 'Apartment X' and b.name = 'A';

  insert into public.expenses (apartment_id, block_id, category, amount_paise, expense_date, note)
  values (v_apartment, v_block, 'watchman_salary', 1200000, v_month + 4, 'Monthly salary'),
         (v_apartment, v_block, 'common_electricity', 345678, v_month + 9, null),
         (v_apartment, v_block, 'mops', 25050, v_month + 11, null),
         (v_apartment, v_block, 'other', 80000, v_month, 'Gate lock replaced');

  insert into public.amc_contracts
    (apartment_id, block_id, amc_type, vendor, start_date, end_date, amount_paise, paid_on)
  values (v_apartment, v_block, 'lift', 'ABC Elevators', v_month, (v_month + interval '1 year')::date - 1,
          3600000, v_month + 2),
         (v_apartment, v_block, 'generator', 'Gen Co', current_date - 345, current_date + 20,
          1800000, null);
end;
$$;

-- Block A payment details (feature 007), and one waiting UPI report on the first bill if bills exist.
do $$
declare
  v_block uuid;
  v_apartment uuid;
  v_bill public.bills;
begin
  if to_regclass('public.block_payment_details') is null then
    return;
  end if;

  select b.id, b.apartment_id into v_block, v_apartment
  from public.blocks b join public.apartments a on a.id = b.apartment_id
  where a.name = 'Apartment X' and b.name = 'A';
  if v_block is null then
    return;
  end if;

  insert into public.block_payment_details
    (block_id, apartment_id, account_name, bank_name, account_number, ifsc, upi_id)
  values (v_block, v_apartment, 'Block A Owners Association', 'State Bank of India', '00123456789',
          'SBIN0001234', 'blocka.assoc@sbi')
  on conflict (block_id) do nothing;

  select * into v_bill from public.bills where block_id = v_block order by billing_month desc limit 1;
  if v_bill.id is not null then
    insert into public.payments
      (apartment_id, block_id, flat_id, bill_id, method, amount_paise, paid_on, upi_ref, status)
    values (v_apartment, v_block, v_bill.flat_id, v_bill.id, 'upi', v_bill.total_paise, current_date,
            '400000000001', 'waiting')
    on conflict do nothing;
  end if;
end;
$$;

-- Block A starting balance (feature 008): ₹25,000 from last month, so the dashboard shows balances.
do $$
begin
  if to_regclass('public.block_balance_starts') is null then
    return;
  end if;
  insert into public.block_balance_starts (block_id, apartment_id, start_month, opening_paise)
  select b.id, b.apartment_id, (date_trunc('month', current_date) - interval '1 month')::date, 2500000
    from public.blocks b join public.apartments a on a.id = b.apartment_id
   where a.name = 'Apartment X' and b.name = 'A'
  on conflict (block_id) do nothing;
end;
$$;
