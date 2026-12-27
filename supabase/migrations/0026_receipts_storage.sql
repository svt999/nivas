-- 0026_receipts_storage (006): private bucket for expense receipt photos, block-scoped policies.
-- research R7; data-model.md § Storage. Object names: {apartment_id}/{block_id}/{file}.jpg

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 1048576, array['image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- The block an object belongs to, or null when the name is malformed or the apartment segment
-- does not match the block's apartment (so a policy can never be satisfied by a forged path).
create or replace function public.receipt_block_id(p_name text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  -- CASE guarantees the uuid casts only run on names that already match the pattern.
  with parts as (
    select case when p_name ~ ('^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/'
                               || '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/'
                               || '[A-Za-z0-9_-]{1,80}\.jpg$')
                then split_part(p_name, '/', 1)::uuid end as apartment_id,
           case when p_name ~ ('^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/'
                               || '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/'
                               || '[A-Za-z0-9_-]{1,80}\.jpg$')
                then split_part(p_name, '/', 2)::uuid end as block_id
  )
  select b.id
    from parts p
    join public.blocks b on b.id = p.block_id and b.apartment_id = p.apartment_id;
$$;

revoke execute on function public.receipt_block_id(text) from public, anon;
grant execute on function public.receipt_block_id(text) to authenticated;

create policy receipts_select on storage.objects
  for select to authenticated
  using (bucket_id = 'receipts' and (select public.is_block_member(public.receipt_block_id(name))));

create policy receipts_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'receipts' and (select public.is_block_admin(public.receipt_block_id(name))));

create policy receipts_update on storage.objects
  for update to authenticated
  using (bucket_id = 'receipts' and (select public.is_block_admin(public.receipt_block_id(name))))
  with check (bucket_id = 'receipts' and (select public.is_block_admin(public.receipt_block_id(name))));

create policy receipts_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'receipts' and (select public.is_block_admin(public.receipt_block_id(name))));
