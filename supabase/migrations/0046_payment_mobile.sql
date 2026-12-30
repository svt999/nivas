-- 0046_payment_mobile: optional payment mobile number on a block's payment details.
-- Like every payment option, only the block admin or apartment admin may set, change or remove
-- it (save_payment_details checks is_block_admin; there are no direct write grants).
-- Format: an Indian mobile number, exactly 10 digits starting with 6-9. Length via char_length(),
-- regex for format only (constitution Principle XII).

create or replace function public.is_valid_mobile(p_value text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_value is not null
     and char_length(p_value) = 10
     and p_value ~ '^[6-9][0-9]+$';
$$;

revoke execute on function public.is_valid_mobile(text) from public, anon;
grant execute on function public.is_valid_mobile(text) to authenticated;

alter table public.block_payment_details
  add column payment_mobile text
    constraint block_payment_details_payment_mobile_format
    check (payment_mobile is null or public.is_valid_mobile(payment_mobile));

-- Replaced by an 8-argument version; the new argument has a default so 7-argument calls still work.
drop function public.save_payment_details(uuid, text, text, text, text, text, text);

create function public.save_payment_details(
  p_block_id uuid, p_account_name text, p_bank_name text, p_account_number text,
  p_ifsc text, p_upi_id text, p_qr_path text default null, p_payment_mobile text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_apartment uuid;
  v_name text := btrim(coalesce(p_account_name, ''));
  v_bank text := btrim(coalesce(p_bank_name, ''));
  v_acct text := btrim(coalesce(p_account_number, ''));
  v_ifsc text := upper(btrim(coalesce(p_ifsc, '')));
  v_upi text := lower(btrim(coalesce(p_upi_id, '')));
  v_qr text := nullif(btrim(coalesce(p_qr_path, '')), '');
  v_mobile text := nullif(btrim(coalesce(p_payment_mobile, '')), '');
  v_old public.block_payment_details;
begin
  if p_block_id is null or not public.is_block_admin(p_block_id) then
    perform public.raise_not_allowed();
  end if;
  select b.apartment_id into v_apartment from public.blocks b where b.id = p_block_id;

  if char_length(v_name) not between 1 and 100 then perform public.raise_app_error('INVALID_ACCOUNT_NAME'); end if;
  if char_length(v_bank) not between 1 and 100 then perform public.raise_app_error('INVALID_BANK_NAME'); end if;
  if not public.is_valid_account_number(v_acct) then perform public.raise_app_error('INVALID_ACCOUNT_NUMBER'); end if;
  if v_ifsc !~ '^[A-Z]{4}0[A-Z0-9]{6}$' then perform public.raise_app_error('INVALID_IFSC'); end if;
  if not public.is_valid_upi_id(v_upi) then perform public.raise_app_error('INVALID_UPI_ID'); end if;
  if v_mobile is not null and not public.is_valid_mobile(v_mobile) then
    perform public.raise_app_error('INVALID_MOBILE');
  end if;
  if v_qr is not null and not (
       array_length(string_to_array(v_qr, '/'), 1) = 3
       and split_part(v_qr, '/', 1) = v_apartment::text
       and split_part(v_qr, '/', 2) = p_block_id::text
       and public.file_name_ok(split_part(v_qr, '/', 3), 'qr-', 'jpg|png')) then
    perform public.raise_app_error('INVALID_QR_PATH');
  end if;

  select * into v_old from public.block_payment_details d where d.block_id = p_block_id for update;

  if v_old.block_id is null then
    insert into public.block_payment_details
      (block_id, apartment_id, account_name, bank_name, account_number, ifsc, upi_id, qr_path,
       payment_mobile, changed_by)
    values (p_block_id, v_apartment, v_name, v_bank, v_acct, v_ifsc, v_upi, v_qr, v_mobile, auth.uid());
  elsif (v_old.account_name, v_old.bank_name, v_old.account_number, v_old.ifsc, v_old.upi_id, v_old.qr_path,
         v_old.payment_mobile)
        is distinct from (v_name, v_bank, v_acct, v_ifsc, v_upi, v_qr, v_mobile) then
    update public.block_payment_details
       set account_name = v_name, bank_name = v_bank, account_number = v_acct, ifsc = v_ifsc,
           upi_id = v_upi, qr_path = v_qr, payment_mobile = v_mobile,
           changed_at = now(), changed_by = auth.uid()
     where block_id = p_block_id;
  end if;
end;
$$;

revoke execute on function public.save_payment_details(uuid, text, text, text, text, text, text, text)
  from public, anon;
grant execute on function public.save_payment_details(uuid, text, text, text, text, text, text, text)
  to authenticated;
