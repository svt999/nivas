-- 0031_payment_review (007 US3): admin verify / reject / undo, waiting list, month overview and the
-- collected total for the feature 7 dashboard. research R5, R7; contracts/database-api.md.

-- Loads a payment and checks the caller is an admin of its block.
create or replace function public.payment_for_admin(p_payment_id uuid)
returns public.payments
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_row public.payments;
begin
  select * into v_row from public.payments p where p.id = p_payment_id;
  if v_row.id is null then
    perform public.raise_app_error('NOT_FOUND');
  end if;
  if not public.is_block_admin(v_row.block_id) then
    perform public.raise_not_allowed();
  end if;
  return v_row;
end;
$$;

revoke execute on function public.payment_for_admin(uuid) from public, anon, authenticated;

create or replace function public.clean_reason(p_reason text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := btrim(coalesce(p_reason, ''));
begin
  if char_length(v) not between 1 and 300 then
    perform public.raise_app_error('REASON_REQUIRED');
  end if;
  return v;
end;
$$;

create or replace function public.verify_payment(p_payment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.payments := public.payment_for_admin(p_payment_id);
begin
  if v_row.status <> 'waiting' then
    perform public.raise_app_error('INVALID_STATE');
  end if;
  update public.payments
     set status = 'verified', reviewed_by = auth.uid(), reviewed_at = now()
   where id = p_payment_id;
end;
$$;

create or replace function public.reject_payment(p_payment_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.payments := public.payment_for_admin(p_payment_id);
  v_reason text := public.clean_reason(p_reason);
begin
  if v_row.status <> 'waiting' then
    perform public.raise_app_error('INVALID_STATE');
  end if;
  update public.payments
     set status = 'rejected', reason = v_reason, reviewed_by = auth.uid(), reviewed_at = now()
   where id = p_payment_id;
end;
$$;

-- Undo a verification (open months only; the guard trigger raises MONTH_CLOSED).
create or replace function public.undo_payment_verification(p_payment_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.payments := public.payment_for_admin(p_payment_id);
  v_reason text := public.clean_reason(p_reason);
begin
  if v_row.status <> 'verified' then
    perform public.raise_app_error('INVALID_STATE');
  end if;
  update public.payments
     set status = 'rejected', reason = v_reason, reviewed_by = auth.uid(), reviewed_at = now()
   where id = p_payment_id;
end;
$$;

-- Waiting UPI reports for the admin, oldest first.
create or replace function public.waiting_payments(p_block_id uuid)
returns table (
  payment_id uuid, bill_id uuid, flat_id uuid, flat_number text, billing_month date,
  bill_total_paise bigint, amount_paise bigint, upi_ref text, paid_on date,
  screenshot_path text, submitted_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_block_id is null or not public.is_block_admin(p_block_id) then
    perform public.raise_not_allowed();
  end if;
  return query
    select p.id, p.bill_id, f.id, f.flat_number::text, b.billing_month, b.total_paise,
           p.amount_paise, p.upi_ref, p.paid_on, p.screenshot_path, p.created_at
      from public.payments p
      join public.bills b on b.id = p.bill_id
      join public.flats f on f.id = p.flat_id
     where p.block_id = p_block_id and p.status = 'waiting'
     order by p.created_at;
end;
$$;

-- Every bill of the month with its payment state and payments (for verify/undo/cash actions).
create or replace function public.block_payment_overview(p_block_id uuid, p_month date)
returns table (
  bill_id uuid, flat_id uuid, flat_number text, total_paise bigint, verified_paise bigint,
  due_paise bigint, upi_amount text, status text, paid_by_cash boolean, payments jsonb)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_block_id is null or not public.is_block_admin(p_block_id) then
    perform public.raise_not_allowed();
  end if;
  return query
    select b.id, f.id, f.flat_number::text, s.total_paise, s.verified_paise, s.due_paise,
           s.upi_amount, s.status, s.paid_by_cash,
           coalesce((
             select jsonb_agg(jsonb_build_object(
                      'id', p.id, 'method', p.method, 'amount_paise', p.amount_paise,
                      'paid_on', p.paid_on, 'upi_ref', p.upi_ref, 'status', p.status,
                      'reason', p.reason, 'note', p.note, 'created_at', p.created_at)
                    order by p.created_at desc)
               from public.payments p where p.bill_id = b.id), '[]'::jsonb)
      from public.bills b
      join public.flats f on f.id = b.flat_id
      cross join lateral public.bill_payment_state(b.id) s
     where b.block_id = p_block_id and b.billing_month = p_month
     order by f.flat_number;
end;
$$;

-- Money actually collected in a month: verified payments by payment date (feature 7 dashboard).
create or replace function public.block_month_collections(p_block_id uuid, p_month date)
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_block_id is null or not public.is_block_admin(p_block_id) then
    perform public.raise_not_allowed();
  end if;
  return coalesce((
    select sum(p.amount_paise) from public.payments p
     where p.block_id = p_block_id and p.status = 'verified'
       and p.paid_on >= p_month and p.paid_on < (p_month + interval '1 month')::date), 0)::bigint;
end;
$$;

-- Super admin: same total under an active support grant, always logged.
create or replace function public.support_read_block_collections(p_block_id uuid, p_month date)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_apartment uuid;
  v_grant uuid;
begin
  select b.apartment_id into v_apartment from public.blocks b where b.id = p_block_id;
  if v_apartment is null or not public.has_support_access(v_apartment) then
    perform public.raise_not_allowed();
  end if;
  select s.id into v_grant from public.support_access s
   where s.apartment_id = v_apartment and s.revoked_at is null and now() < s.expires_at
   limit 1;
  insert into public.support_access_log (apartment_id, support_access_id, event, actor_id, detail)
  values (v_apartment, v_grant, 'used', auth.uid(),
          jsonb_build_object('read', 'collections', 'block_id', p_block_id, 'month', p_month));
  return coalesce((
    select sum(p.amount_paise) from public.payments p
     where p.block_id = p_block_id and p.status = 'verified'
       and p.paid_on >= p_month and p.paid_on < (p_month + interval '1 month')::date), 0)::bigint;
end;
$$;

revoke execute on function public.clean_reason(text) from public, anon, authenticated;
revoke execute on function public.verify_payment(uuid) from public, anon;
revoke execute on function public.reject_payment(uuid, text) from public, anon;
revoke execute on function public.undo_payment_verification(uuid, text) from public, anon;
revoke execute on function public.waiting_payments(uuid) from public, anon;
revoke execute on function public.block_payment_overview(uuid, date) from public, anon;
revoke execute on function public.block_month_collections(uuid, date) from public, anon;
revoke execute on function public.support_read_block_collections(uuid, date) from public, anon;
grant execute on function public.verify_payment(uuid) to authenticated;
grant execute on function public.reject_payment(uuid, text) to authenticated;
grant execute on function public.undo_payment_verification(uuid, text) to authenticated;
grant execute on function public.waiting_payments(uuid) to authenticated;
grant execute on function public.block_payment_overview(uuid, date) to authenticated;
grant execute on function public.block_month_collections(uuid, date) to authenticated;
grant execute on function public.support_read_block_collections(uuid, date) to authenticated;
