-- 0030_payments (007 US2): owner-reported UPI payments against a bill, screenshots bucket, and the
-- owner's view of each bill's amount due and status. research R2–R6; data-model.md § payments.
-- Money is whole paise; the UPI amount text is produced here so the client does no money maths.

create table public.payments (
  id               uuid primary key default gen_random_uuid(),
  apartment_id     uuid not null,
  block_id         uuid not null,
  flat_id          uuid not null,
  bill_id          uuid not null references public.bills (id) on delete restrict,
  method           text not null check (method in ('upi', 'cash')),
  amount_paise     bigint not null check (amount_paise > 0),
  paid_on          date not null,
  upi_ref          text check (upi_ref is null or upi_ref ~ '^\d{12}$'),
  screenshot_path  text check (screenshot_path is null or char_length(screenshot_path) between 1 and 300),
  note             text check (note is null or (note = btrim(note) and char_length(note) between 1 and 500)),
  status           text not null check (status in ('waiting', 'verified', 'rejected')),
  reason           text check (reason is null or (reason = btrim(reason) and char_length(reason) between 1 and 300)),
  submitted_by     uuid references auth.users (id) on delete set null default auth.uid(),
  reviewed_by      uuid references auth.users (id) on delete set null,
  reviewed_at      timestamptz,
  created_at       timestamptz not null default clock_timestamp(),
  updated_at       timestamptz not null default now(),
  constraint payments_upi_needs_ref check (method <> 'upi' or upi_ref is not null),
  constraint payments_cash_no_upi check (method <> 'cash' or (upi_ref is null and screenshot_path is null)),
  constraint payments_rejected_reason check (status <> 'rejected' or reason is not null),
  constraint payments_flat_fk
    foreign key (block_id, flat_id) references public.flats (block_id, id) on delete restrict,
  constraint payments_block_fk
    foreign key (apartment_id, block_id) references public.blocks (apartment_id, id) on delete restrict
);

create unique index payments_block_ref_key on public.payments (block_id, upi_ref)
  where status <> 'rejected' and upi_ref is not null;
create unique index payments_one_waiting_key on public.payments (bill_id) where status = 'waiting';
create index payments_block_status_idx on public.payments (block_id, status, created_at);
create index payments_bill_idx on public.payments (bill_id);

create trigger payments_set_updated_at before update on public.payments
  for each row execute function public.set_updated_at();
create trigger payments_audit after insert or update or delete on public.payments
  for each row execute function public.audit_row_change();

-- The bill must belong to the same flat/block (bills has no composite key to reference).
-- Verified money in a closed month cannot appear, disappear or change (Principle VIII).
create or replace function public.payments_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_bill record;
begin
  if tg_op = 'INSERT' then
    select b.flat_id, b.block_id into v_bill from public.bills b where b.id = new.bill_id;
    if v_bill.flat_id is distinct from new.flat_id or v_bill.block_id is distinct from new.block_id then
      perform public.raise_app_error('NOT_FOUND');
    end if;
  elsif tg_op = 'UPDATE' and (new.bill_id, new.flat_id, new.block_id, new.apartment_id, new.method)
        is distinct from (old.bill_id, old.flat_id, old.block_id, old.apartment_id, old.method) then
    perform public.raise_app_error('INVALID_STATE');
  end if;

  if tg_op in ('UPDATE', 'DELETE') and old.status = 'verified'
     and (tg_op = 'DELETE' or new.status <> 'verified'
          or new.amount_paise <> old.amount_paise or new.paid_on <> old.paid_on)
     and public.month_is_closed(old.block_id, date_trunc('month', old.paid_on)::date) then
    perform public.raise_app_error('MONTH_CLOSED');
  end if;
  if tg_op in ('INSERT', 'UPDATE') and new.status = 'verified'
     and (tg_op = 'INSERT' or old.status <> 'verified'
          or new.amount_paise <> old.amount_paise or new.paid_on <> old.paid_on)
     and public.month_is_closed(new.block_id, date_trunc('month', new.paid_on)::date) then
    perform public.raise_app_error('MONTH_CLOSED');
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

create trigger payments_guard before insert or update or delete on public.payments
  for each row execute function public.payments_guard();

alter table public.payments enable row level security;
revoke all on table public.payments from anon;
grant select on table public.payments to authenticated;
revoke insert, update, delete, truncate on table public.payments from authenticated;
grant all on table public.payments to service_role;

-- Admins read the block; an owner reads only their own flat's payments. No super admin policy.
create policy payments_select on public.payments
  for select to authenticated
  using ((select public.is_block_admin(block_id)) or (select public.is_flat_owner(flat_id)));

-- ---------------------------------------------------------------------------
-- Per-bill payment state (data-model.md § Bill payment status). Internal helper.
-- ---------------------------------------------------------------------------
create or replace function public.bill_payment_state(p_bill_id uuid)
returns table (
  total_paise bigint, verified_paise bigint, due_paise bigint, upi_amount text,
  status text, latest_reason text, paid_by_cash boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with b as (select bl.total_paise from public.bills bl where bl.id = p_bill_id),
  agg as (
    select coalesce(sum(p.amount_paise) filter (where p.status = 'verified'), 0)::bigint as verified,
           bool_or(p.status = 'waiting') as has_waiting,
           coalesce(bool_and(p.method = 'cash') filter (where p.status = 'verified'), false) as all_cash
      from public.payments p where p.bill_id = p_bill_id
  ),
  latest as (
    select p.status, p.reason from public.payments p where p.bill_id = p_bill_id
     order by p.created_at desc limit 1
  )
  select b.total_paise,
         agg.verified,
         greatest(b.total_paise - agg.verified, 0),
         to_char(greatest(b.total_paise - agg.verified, 0) / 100.0, 'FM9999999999990.00'),
         case
           when agg.verified >= b.total_paise and agg.verified > 0 then 'paid'
           when coalesce(agg.has_waiting, false) then 'waiting'
           when agg.verified > 0 then 'partly_paid'
           when (select l.status from latest l) = 'rejected' then 'rejected'
           else 'unpaid'
         end,
         case when (select l.status from latest l) = 'rejected' then (select l.reason from latest l) end,
         agg.verified >= b.total_paise and agg.verified > 0 and agg.all_cash
    from b cross join agg;
$$;

revoke execute on function public.bill_payment_state(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- submit_payment: the flat's owner (or a block admin) reports a UPI payment → waiting.
-- ---------------------------------------------------------------------------
create or replace function public.submit_payment(
  p_bill_id uuid, p_amount numeric, p_paid_on date, p_upi_ref text, p_screenshot_path text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_bill public.bills;
  v_ref text := btrim(coalesce(p_upi_ref, ''));
  v_path text := nullif(btrim(coalesce(p_screenshot_path, '')), '');
  v_state record;
  v_paise bigint;
  v_id uuid;
begin
  select * into v_bill from public.bills b where b.id = p_bill_id;
  if v_bill.id is null then
    perform public.raise_app_error('NOT_FOUND');
  end if;
  if not (public.is_flat_owner(v_bill.flat_id) or public.is_block_admin(v_bill.block_id)) then
    perform public.raise_not_allowed();
  end if;
  if not exists (select 1 from public.block_payment_details d where d.block_id = v_bill.block_id) then
    perform public.raise_app_error('NO_PAYMENT_DETAILS');
  end if;

  v_paise := public.amount_to_paise(p_amount);
  if p_paid_on is null or p_paid_on > public.today_ist() then
    perform public.raise_app_error('INVALID_PAYMENT_DATE');
  end if;
  if v_ref !~ '^\d{12}$' then
    perform public.raise_app_error('INVALID_UPI_REF');
  end if;
  if v_path is not null and v_path !~ ('^' || v_bill.apartment_id::text || '/' || v_bill.block_id::text
                                       || '/' || v_bill.flat_id::text || '/[A-Za-z0-9_-]{1,80}\.jpg$') then
    perform public.raise_app_error('INVALID_SCREENSHOT_PATH');
  end if;

  -- Serialise submissions for this bill so the checks below cannot race.
  perform 1 from public.bills b where b.id = p_bill_id for update;
  select * into v_state from public.bill_payment_state(p_bill_id);
  if v_state.status = 'paid' then
    perform public.raise_app_error('BILL_ALREADY_PAID');
  end if;
  if v_state.status = 'waiting' then
    perform public.raise_app_error('PAYMENT_WAITING');
  end if;
  if exists (select 1 from public.payments p
              where p.block_id = v_bill.block_id and p.upi_ref = v_ref and p.status <> 'rejected') then
    perform public.raise_app_error('DUPLICATE_UPI_REF');
  end if;

  begin
    insert into public.payments
      (apartment_id, block_id, flat_id, bill_id, method, amount_paise, paid_on, upi_ref,
       screenshot_path, status, submitted_by)
    values (v_bill.apartment_id, v_bill.block_id, v_bill.flat_id, v_bill.id, 'upi', v_paise, p_paid_on,
            v_ref, v_path, 'waiting', auth.uid())
    returning id into v_id;
  exception when unique_violation then
    perform public.raise_app_error('DUPLICATE_UPI_REF');
  end;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- my_bill_payments: each of the caller's owned flats in the block, with the bill for the month
-- (or the latest bill when p_month is null), amount due, status and payment history.
-- ---------------------------------------------------------------------------
create or replace function public.my_bill_payments(p_block_id uuid, p_month date default null)
returns table (
  bill_id uuid, flat_id uuid, flat_number text, billing_month date,
  total_paise bigint, verified_paise bigint, due_paise bigint, upi_amount text,
  status text, latest_reason text, paid_by_cash boolean, payments jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select bl.id, f.id, f.flat_number::text, bl.billing_month,
         s.total_paise, s.verified_paise, s.due_paise, s.upi_amount, s.status, s.latest_reason,
         s.paid_by_cash,
         coalesce((
           select jsonb_agg(jsonb_build_object(
                    'id', p.id, 'method', p.method, 'amount_paise', p.amount_paise,
                    'paid_on', p.paid_on, 'upi_ref', p.upi_ref, 'status', p.status,
                    'reason', p.reason, 'created_at', p.created_at)
                  order by p.created_at desc)
             from public.payments p where p.bill_id = bl.id), '[]'::jsonb)
    from public.flats f
    join lateral (
      select b.* from public.bills b
       where b.flat_id = f.id and (p_month is null or b.billing_month = p_month)
       order by b.billing_month desc limit 1
    ) bl on true
    cross join lateral public.bill_payment_state(bl.id) s
   where f.block_id = p_block_id
     and public.is_flat_owner(f.id)
   order by f.flat_number;
$$;

revoke execute on function public.submit_payment(uuid, numeric, date, text, text) from public, anon;
revoke execute on function public.my_bill_payments(uuid, date) from public, anon;
grant execute on function public.submit_payment(uuid, numeric, date, text, text) to authenticated;
grant execute on function public.my_bill_payments(uuid, date) to authenticated;

-- ---------------------------------------------------------------------------
-- Storage: payment-screenshots, {apartment_id}/{block_id}/{flat_id}/{file}.jpg
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-screenshots', 'payment-screenshots', false, 1048576, array['image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- The flat an object belongs to, or null when the path is malformed or its segments don't match.
create or replace function public.payment_screenshot_flat_id(p_name text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  with ok as (
    select p_name ~ ('^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/'
                     || '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/'
                     || '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/'
                     || '[A-Za-z0-9_-]{1,80}\.jpg$') as m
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

revoke execute on function public.payment_screenshot_flat_id(text) from public, anon;
grant execute on function public.payment_screenshot_flat_id(text) to authenticated;

create or replace function public.can_use_payment_screenshot(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select public.is_flat_owner(f.id) or public.is_block_admin(f.block_id)
      from public.flats f where f.id = public.payment_screenshot_flat_id(p_name)), false);
$$;

revoke execute on function public.can_use_payment_screenshot(text) from public, anon;
grant execute on function public.can_use_payment_screenshot(text) to authenticated;

create policy payment_screenshots_select on storage.objects
  for select to authenticated
  using (bucket_id = 'payment-screenshots' and (select public.can_use_payment_screenshot(name)));
create policy payment_screenshots_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'payment-screenshots' and (select public.can_use_payment_screenshot(name)));
create policy payment_screenshots_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'payment-screenshots' and (select public.can_use_payment_screenshot(name)));
