-- 0042_validation_constraint_fixes (010 US6): length limits use char_length(); regular expressions
-- check format only and never use a repetition count above 255 (constitution Principle XII).
-- Existing migrations are not edited; every fix below replaces an earlier object.
--
-- Review of CHECK constraints and validation regexes in 0001-0041:
--   0029 block_payment_details.upi_id        '{2,256}'  -> count > 255: PostgreSQL compiles the regex at run time
--                                                       and every insert fails ("invalid repetition count"). Fixed here.
--   0029 save_payment_details upi check      '{2,256}'  -> same pattern. Fixed here.
--   0029 block_payment_details.account_number '\d{9,18}' -> length limit by regex. Fixed here.
--   0029 save_payment_details account/QR     '{9,18}', 'qr-...{1,80}' -> length by regex. Fixed here.
--   0029 payment_qr_block_id                 '{1,80}'   -> length by regex. Fixed here.
--   0026 receipt_block_id                    '{1,80}'   -> length by regex. Fixed here.
--   0030 payment_screenshot_flat_id          '{1,80}'   -> length by regex. Fixed here.
--   0025 expense_check_fields, 0030 submit_payment: '{1,80}' file-name stem inside large functions.
--        Count is below 255 so PostgreSQL accepts it; left unchanged to avoid rewriting those
--        functions here. Follow-up: switch to public.file_name_ok() when they are next replaced.
--   Fixed-width format counts ({4}, {6}, {8}, {12}, '\d{12}' UPI ref, IFSC) are format, not length:
--        unchanged.

-- ---------------------------------------------------------------------------
-- Shared format helpers (immutable, usable in CHECK constraints).
-- ---------------------------------------------------------------------------
create or replace function public.is_valid_upi_id(p_value text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_value is not null
     and p_value = lower(p_value)
     and char_length(p_value) between 3 and 256
     and p_value ~ '^[a-z0-9._-][a-z0-9._-]+@[a-z][a-z0-9]+$'
     and char_length(split_part(p_value, '@', 2)) <= 64;
$$;

create or replace function public.is_valid_account_number(p_value text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_value is not null
     and char_length(p_value) between 9 and 18
     and p_value ~ '^[0-9]+$';
$$;

-- A file name "<prefix><stem>.<ext>" where the stem is 1-80 of [A-Za-z0-9_-].
create or replace function public.file_name_ok(p_file text, p_prefix text, p_exts text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    p_file ~ ('^' || p_prefix || '[A-Za-z0-9_-]+\.(' || p_exts || ')$')
    and char_length(regexp_replace(substr(p_file, char_length(p_prefix) + 1), '\.[a-z]+$', ''))
        between 1 and 80,
    false);
$$;

create or replace function public.is_uuid_text(p_value text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(p_value ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$', false);
$$;

revoke execute on function public.is_valid_upi_id(text) from public, anon;
revoke execute on function public.is_valid_account_number(text) from public, anon;
revoke execute on function public.file_name_ok(text, text, text) from public, anon;
revoke execute on function public.is_uuid_text(text) from public, anon;
grant execute on function public.is_valid_upi_id(text) to authenticated;
grant execute on function public.is_valid_account_number(text) to authenticated;
grant execute on function public.file_name_ok(text, text, text) to authenticated;
grant execute on function public.is_uuid_text(text) to authenticated;

-- ---------------------------------------------------------------------------
-- block_payment_details constraints
-- ---------------------------------------------------------------------------
alter table public.block_payment_details drop constraint if exists block_payment_details_upi_id_check;
alter table public.block_payment_details drop constraint if exists block_payment_details_account_number_check;
alter table public.block_payment_details
  add constraint block_payment_details_upi_id_format check (public.is_valid_upi_id(upi_id)),
  add constraint block_payment_details_account_number_format check (public.is_valid_account_number(account_number));

-- ---------------------------------------------------------------------------
-- save_payment_details: same behaviour as 0029, with the corrected checks.
-- ---------------------------------------------------------------------------
create or replace function public.save_payment_details(
  p_block_id uuid, p_account_name text, p_bank_name text, p_account_number text,
  p_ifsc text, p_upi_id text, p_qr_path text default null)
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
      (block_id, apartment_id, account_name, bank_name, account_number, ifsc, upi_id, qr_path, changed_by)
    values (p_block_id, v_apartment, v_name, v_bank, v_acct, v_ifsc, v_upi, v_qr, auth.uid());
  elsif (v_old.account_name, v_old.bank_name, v_old.account_number, v_old.ifsc, v_old.upi_id, v_old.qr_path)
        is distinct from (v_name, v_bank, v_acct, v_ifsc, v_upi, v_qr) then
    update public.block_payment_details
       set account_name = v_name, bank_name = v_bank, account_number = v_acct, ifsc = v_ifsc,
           upi_id = v_upi, qr_path = v_qr, changed_at = now(), changed_by = auth.uid()
     where block_id = p_block_id;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Storage path parsers (same results as before for every valid and invalid name).
-- ---------------------------------------------------------------------------
create or replace function public.payment_qr_block_id(p_name text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  with ok as (
    select coalesce(array_length(string_to_array(p_name, '/'), 1) = 3
                    and public.is_uuid_text(split_part(p_name, '/', 1))
                    and public.is_uuid_text(split_part(p_name, '/', 2))
                    and public.file_name_ok(split_part(p_name, '/', 3), 'qr-', 'jpg|png'), false) as m
  ),
  parts as (
    select case when ok.m then split_part(p_name, '/', 1)::uuid end as apartment_id,
           case when ok.m then split_part(p_name, '/', 2)::uuid end as block_id
      from ok
  )
  select b.id from parts p
    join public.blocks b on b.id = p.block_id and b.apartment_id = p.apartment_id;
$$;

create or replace function public.receipt_block_id(p_name text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  with ok as (
    select coalesce(array_length(string_to_array(p_name, '/'), 1) = 3
                    and public.is_uuid_text(split_part(p_name, '/', 1))
                    and public.is_uuid_text(split_part(p_name, '/', 2))
                    and public.file_name_ok(split_part(p_name, '/', 3), '', 'jpg'), false) as m
  ),
  parts as (
    select case when ok.m then split_part(p_name, '/', 1)::uuid end as apartment_id,
           case when ok.m then split_part(p_name, '/', 2)::uuid end as block_id
      from ok
  )
  select b.id
    from parts p
    join public.blocks b on b.id = p.block_id and b.apartment_id = p.apartment_id;
$$;

create or replace function public.payment_screenshot_flat_id(p_name text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  with ok as (
    select coalesce(array_length(string_to_array(p_name, '/'), 1) = 4
                    and public.is_uuid_text(split_part(p_name, '/', 1))
                    and public.is_uuid_text(split_part(p_name, '/', 2))
                    and public.is_uuid_text(split_part(p_name, '/', 3))
                    and public.file_name_ok(split_part(p_name, '/', 4), '', 'jpg'), false) as m
  ),
  parts as (
    select case when ok.m then split_part(p_name, '/', 1)::uuid end as apartment_id,
           case when ok.m then split_part(p_name, '/', 2)::uuid end as block_id,
           case when ok.m then split_part(p_name, '/', 3)::uuid end as flat_id
      from ok
  )
  select f.id from parts p
    join public.blocks b on b.id = p.block_id and b.apartment_id = p.apartment_id
    join public.flats f on f.id = p.flat_id and f.block_id = b.id;
$$;
