-- 0064_index_review: indexes for lookups that scan today; each is small and partial where possible.
-- Primary keys already cover platform_admins(user_id), month_closes(block_id, month) and
-- block_payment_details(block_id), so none is added for them.

-- Admin lookups per apartment (list_apartments, directory, claim invitations, secretary candidates).
create index if not exists memberships_apartment_role_idx
  on public.memberships (apartment_id, role) where ended_at is null;

-- History screens filter audit_log by block and table, newest first.
create index if not exists audit_log_block_table_idx
  on public.audit_log (block_id, table_name, created_at desc);

-- An owner's payments by flat, newest first.
create index if not exists payments_flat_idx
  on public.payments (flat_id, created_at desc);

-- Foreign keys without a leading index (checked on parent deletes and joins).
create index if not exists bills_reading_idx on public.bills (reading_id);

-- Daily settle steps only look at rows still open.
create index if not exists secretary_permissions_open_end_idx
  on public.secretary_permissions (ends_on) where end_reason is null and ends_on is not null;
create index if not exists admin_transfer_requests_pending_expiry_idx
  on public.admin_transfer_requests (expires_at) where status = 'pending';
