-- 0029_payment_details (007 US1): one set of bank/UPI details and an optional QR image per block.
-- research R1, R8; data-model.md § block_payment_details, § Storage.

create table public.block_payment_details (
  block_id        uuid primary key,
  apartment_id    uuid not null,
  account_name    text not null check (account_name = btrim(account_name) and char_length(account_name) between 1 and 100),
  bank_name       text not null check (bank_name = btrim(bank_name) and char_length(bank_name) between 1 and 100),
  account_number  text not null check (account_number ~ '^\d{9,18}$'),
  ifsc            text not null check (ifsc ~ '^[A-Z]{4}0[A-Z0-9]{6}$'),
  upi_id          text not null check (upi_id = lower(upi_id)
                    and upi_id ~ '^[a-z0-9._-]{2,256}@[a-z][a-z0-9]{1,63}$'),
  qr_path         text check (qr_path is null or char_length(qr_path) between 1 and 300),
  changed_at      timestamptz not null default now(),
  changed_by      uuid references auth.users (id) on delete set null default auth.uid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint block_payment_details_block_fk
    foreign key (apartment_id, block_id) references public.blocks (apartment_id, id) on delete restrict
);

create trigger block_payment_details_set_updated_at before update on public.block_payment_details
  for each row execute function public.set_updated_at();
create trigger block_payment_details_audit after insert or update or delete on public.block_payment_details
  for each row execute function public.audit_row_change('block_id');

alter table public.block_payment_details enable row level security;
revoke all on table public.block_payment_details from anon;
grant select on table public.block_payment_details to authenticated;
revoke insert, update, delete, truncate on table public.block_payment_details from authenticated;
grant all on table public.block_payment_details to service_role;

-- Every block member reads; writes only through save_payment_details (admins). No super admin policy.
create policy block_payment_details_select on public.block_payment_details
  for select to authenticated using ((select public.is_block_member(block_id)));

-- ---------------------------------------------------------------------------
-- save_payment_details: validate, normalise case, upsert. Unchanged input writes nothing, so no
-- audit row and no owner notice (changed_at stays).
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
  if v_acct !~ '^\d{9,18}$' then perform public.raise_app_error('INVALID_ACCOUNT_NUMBER'); end if;
  if v_ifsc !~ '^[A-Z]{4}0[A-Z0-9]{6}$' then perform public.raise_app_error('INVALID_IFSC'); end if;
  if v_upi !~ '^[a-z0-9._-]{2,256}@[a-z][a-z0-9]{1,63}$' then perform public.raise_app_error('INVALID_UPI_ID'); end if;
  if v_qr is not null and v_qr !~ ('^' || v_apartment::text || '/' || p_block_id::text
                                   || '/qr-[A-Za-z0-9_-]{1,80}\.(jpg|png)$') then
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

revoke execute on function public.save_payment_details(uuid, text, text, text, text, text, text) from public, anon;
grant execute on function public.save_payment_details(uuid, text, text, text, text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Storage: payment-qr bucket, {apartment_id}/{block_id}/qr-{file}.(jpg|png)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-qr', 'payment-qr', false, 1048576, array['image/jpeg', 'image/png'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.payment_qr_block_id(p_name text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  with parts as (
    select case when p_name ~ ('^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/'
                               || '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/'
                               || 'qr-[A-Za-z0-9_-]{1,80}\.(jpg|png)$')
                then split_part(p_name, '/', 1)::uuid end as apartment_id,
           case when p_name ~ ('^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/'
                               || '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/'
                               || 'qr-[A-Za-z0-9_-]{1,80}\.(jpg|png)$')
                then split_part(p_name, '/', 2)::uuid end as block_id
  )
  select b.id from parts p
    join public.blocks b on b.id = p.block_id and b.apartment_id = p.apartment_id;
$$;

revoke execute on function public.payment_qr_block_id(text) from public, anon;
grant execute on function public.payment_qr_block_id(text) to authenticated;

create policy payment_qr_select on storage.objects
  for select to authenticated
  using (bucket_id = 'payment-qr' and (select public.is_block_member(public.payment_qr_block_id(name))));
create policy payment_qr_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'payment-qr' and (select public.is_block_admin(public.payment_qr_block_id(name))));
create policy payment_qr_update on storage.objects
  for update to authenticated
  using (bucket_id = 'payment-qr' and (select public.is_block_admin(public.payment_qr_block_id(name))))
  with check (bucket_id = 'payment-qr' and (select public.is_block_admin(public.payment_qr_block_id(name))));
create policy payment_qr_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'payment-qr' and (select public.is_block_admin(public.payment_qr_block_id(name))));
