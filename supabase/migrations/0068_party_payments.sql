-- 0068_party_payments: payments belong to the owner's or the tenant's part of a bill. A bill with one
-- payer behaves exactly as before. Feature 017 (research R5, R6; contracts/rpc.md § Payer and payments).
alter table public.payments add column party text not null default 'owner';
alter table public.payments add column payer_name text;
alter table public.payments add constraint payments_party_check check (party in ('owner', 'tenant'));
alter table public.payments add constraint payments_payer_name_check
  check (payer_name is null or char_length(payer_name) between 1 and 100);

-- One waiting payment per person, instead of one per bill.
drop index public.payments_one_waiting_key;
create unique index payments_one_waiting_key on public.payments (bill_id, party) where status = 'waiting';

-- The party is fixed after insert and must be one of the bill's payers.
CREATE OR REPLACE FUNCTION public.payments_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_bill record;
begin
  if tg_op = 'INSERT' then
    select b.flat_id, b.block_id into v_bill from public.bills b where b.id = new.bill_id;
    if v_bill.flat_id is distinct from new.flat_id or v_bill.block_id is distinct from new.block_id then
      perform public.raise_app_error('NOT_FOUND');
    end if;
    if not exists (select 1 from public.bill_payers bp
                    where bp.bill_id = new.bill_id and bp.payer in (new.party, 'split')) then
      perform public.raise_app_error('NOT_PAYER');
    end if;
  elsif tg_op = 'UPDATE' and (new.bill_id, new.flat_id, new.block_id, new.apartment_id, new.method, new.party)
        is distinct from (old.bill_id, old.flat_id, old.block_id, old.apartment_id, old.method, old.party) then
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
$function$;

-- ---------------------------------------------------------------------------
-- State of each person's part. Parts are derived from the bill, so they always add up to its total.
-- ---------------------------------------------------------------------------
create function public.bill_party_state(p_bill_id uuid, p_party text)
returns table (
  amount_paise bigint, verified_paise bigint, due_paise bigint, upi_amount text,
  status text, latest_reason text, paid_by_cash boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with part as (
    select case
             when bp.payer = p_party then b.total_paise
             when bp.payer = 'split' and p_party = 'owner' then b.fixed_maintenance_paise
             when bp.payer = 'split' and p_party = 'tenant' then b.water_charge_paise
           end as amount
      from public.bills b join public.bill_payers bp on bp.bill_id = b.id
     where b.id = p_bill_id
  ),
  agg as (
    select coalesce(sum(p.amount_paise) filter (where p.status = 'verified'), 0)::bigint as verified,
           bool_or(p.status = 'waiting') as has_waiting,
           coalesce(bool_and(p.method = 'cash') filter (where p.status = 'verified'), false) as all_cash
      from public.payments p where p.bill_id = p_bill_id and p.party = p_party
  ),
  latest as (
    select p.status, p.reason from public.payments p
     where p.bill_id = p_bill_id and p.party = p_party
     order by p.created_at desc limit 1
  )
  select part.amount,
         agg.verified,
         greatest(part.amount - agg.verified, 0),
         to_char(greatest(part.amount - agg.verified, 0) / 100.0, 'FM9999999999990.00'),
         case
           when agg.verified >= part.amount and agg.verified > 0 then 'paid'
           when coalesce(agg.has_waiting, false) then 'waiting'
           when agg.verified > 0 then 'partly_paid'
           when (select l.status from latest l) = 'rejected' then 'rejected'
           else 'unpaid'
         end,
         case when (select l.status from latest l) = 'rejected' then (select l.reason from latest l) end,
         agg.verified >= part.amount and agg.verified > 0 and agg.all_cash
    from part cross join agg
   where part.amount is not null;
$$;

-- Whole bill: the amount due is the sum of the parts, so one person paying too much never hides what
-- the other still owes.
create or replace function public.bill_payment_state(p_bill_id uuid)
returns table (
  total_paise bigint, verified_paise bigint, due_paise bigint, upi_amount text,
  status text, latest_reason text, paid_by_cash boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with b as (
    select bl.total_paise, bl.fixed_maintenance_paise, bl.water_charge_paise, bp.payer
      from public.bills bl join public.bill_payers bp on bp.bill_id = bl.id
     where bl.id = p_bill_id
  ),
  agg as (
    select coalesce(sum(p.amount_paise) filter (where p.status = 'verified'), 0)::bigint as verified,
           coalesce(sum(p.amount_paise) filter (where p.status = 'verified' and p.party = 'owner'), 0)::bigint as by_owner,
           coalesce(sum(p.amount_paise) filter (where p.status = 'verified' and p.party = 'tenant'), 0)::bigint as by_tenant,
           bool_or(p.status = 'waiting') as has_waiting,
           coalesce(bool_and(p.method = 'cash') filter (where p.status = 'verified'), false) as all_cash
      from public.payments p where p.bill_id = p_bill_id
  ),
  s as (
    select b.total_paise, agg.verified, agg.has_waiting, agg.all_cash,
           case when b.payer = 'split'
             then greatest(b.fixed_maintenance_paise - agg.by_owner, 0)
                  + greatest(b.water_charge_paise - agg.by_tenant, 0)
             else greatest(b.total_paise - agg.verified, 0)
           end as due
      from b cross join agg
  ),
  latest as (
    select p.status, p.reason from public.payments p where p.bill_id = p_bill_id
     order by p.created_at desc limit 1
  )
  select s.total_paise, s.verified, s.due, to_char(s.due / 100.0, 'FM9999999999990.00'),
         case
           when s.due = 0 and s.verified > 0 then 'paid'
           when coalesce(s.has_waiting, false) then 'waiting'
           when s.verified > 0 then 'partly_paid'
           when (select l.status from latest l) = 'rejected' then 'rejected'
           else 'unpaid'
         end,
         case when (select l.status from latest l) = 'rejected' then (select l.reason from latest l) end,
         s.due = 0 and s.verified > 0 and s.all_cash
    from s;
$$;

create or replace function public.tenancy_unpaid_paise(p_tenancy_id uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(s.due_paise), 0)::bigint
    from public.bill_payers bp
    cross join lateral public.bill_party_state(bp.bill_id, 'tenant') s
   where bp.tenancy_id = p_tenancy_id;
$$;

-- The name to show for a payment. Payments made before this feature have no stored name.
create function public.payment_payer_name(p_payment public.payments)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(p_payment.payer_name,
                  (select bp.owner_name from public.bill_payers bp where bp.bill_id = p_payment.bill_id));
$$;

-- The name to store on a new payment.
create function public.party_name(p_bill_id uuid, p_party text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  -- The owner is named as they are today: the flat may have changed hands since the bill was made.
  select case when p_party = 'tenant' then bp.tenant_name else f.owner_name end
    from public.bill_payers bp join public.flats f on f.id = bp.flat_id
   where bp.bill_id = p_bill_id;
$$;

-- ---------------------------------------------------------------------------
-- submit_payment: on a rented flat only a payer may use it, for their own part.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.submit_payment(p_bill_id uuid, p_amount numeric, p_paid_on date, p_upi_ref text, p_screenshot_path text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_bill public.bills;
  v_ref text := btrim(coalesce(p_upi_ref, ''));
  v_path text := nullif(btrim(coalesce(p_screenshot_path, '')), '');
  v_state record;
  v_paise bigint;
  v_id uuid;
  v_payer public.bill_payers;
  v_party text := 'owner';
begin
  select * into v_bill from public.bills b where b.id = p_bill_id;
  if v_bill.id is null then
    perform public.raise_app_error('NOT_FOUND');
  end if;
  select * into v_payer from public.bill_payers bp where bp.bill_id = p_bill_id;
  if not (public.is_flat_owner(v_bill.flat_id) or public.is_block_admin(v_bill.block_id)
          or public.is_my_tenancy(v_payer.tenancy_id)) then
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
  select * into v_payer from public.bill_payers bp where bp.bill_id = p_bill_id;
  if v_payer.tenancy_id is not null then
    v_party := case
      when public.is_my_tenancy(v_payer.tenancy_id) then 'tenant'
      when public.is_flat_owner(v_bill.flat_id) then 'owner'
    end;
    if v_party is null or v_payer.payer not in (v_party, 'split') then
      perform public.raise_app_error('NOT_PAYER');
    end if;
  end if;
  select * into v_state from public.bill_party_state(p_bill_id, v_party);
  if v_state.status = 'paid' or (v_payer.payer = 'split' and v_state.due_paise = 0) then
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
       screenshot_path, status, submitted_by, party, payer_name)
    values (v_bill.apartment_id, v_bill.block_id, v_bill.flat_id, v_bill.id, 'upi', v_paise, p_paid_on,
            v_ref, v_path, 'waiting', auth.uid(), v_party, public.party_name(v_bill.id, v_party))
    returning id into v_id;
  exception when unique_violation then
    perform public.raise_app_error('DUPLICATE_UPI_REF');
  end;
  return v_id;
end;
$function$;

-- ---------------------------------------------------------------------------
-- record_cash_payment: a split bill also needs to know who paid.
-- ---------------------------------------------------------------------------
drop function public.record_cash_payment(uuid, numeric, date, text);
create function public.record_cash_payment(
  p_bill_id uuid, p_amount numeric, p_paid_on date, p_note text default null, p_party text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_bill public.bills;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_paise bigint;
  v_payer text;
  v_party text;
  v_state record;
  v_id uuid;
begin
  select * into v_bill from public.bills b where b.id = p_bill_id;
  if v_bill.id is null then
    perform public.raise_app_error('NOT_FOUND');
  end if;
  if not public.can_block_task(v_bill.block_id, 'payments') then
    perform public.raise_not_allowed();
  end if;
  v_paise := public.amount_to_paise(p_amount);
  if p_paid_on is null or p_paid_on > public.today_ist() then
    perform public.raise_app_error('INVALID_PAYMENT_DATE');
  end if;
  if v_note is not null and char_length(v_note) > 500 then
    perform public.raise_app_error('INVALID_NOTE');
  end if;

  perform 1 from public.bills b where b.id = p_bill_id for update;
  select bp.payer into v_payer from public.bill_payers bp where bp.bill_id = p_bill_id;
  if v_payer = 'split' then
    if p_party is null or p_party not in ('owner', 'tenant') then
      perform public.raise_app_error('PARTY_REQUIRED');
    end if;
    v_party := p_party;
  else
    if p_party is not null and p_party <> v_payer then
      perform public.raise_app_error('NOT_PAYER');
    end if;
    v_party := v_payer;
  end if;

  select * into v_state from public.bill_party_state(p_bill_id, v_party);
  if v_state.status = 'paid' or (v_payer = 'split' and v_state.due_paise = 0) then
    perform public.raise_app_error('BILL_ALREADY_PAID');
  end if;
  if v_state.status = 'waiting' then
    perform public.raise_app_error('PAYMENT_WAITING');
  end if;

  insert into public.payments
    (apartment_id, block_id, flat_id, bill_id, method, amount_paise, paid_on, note, status,
     submitted_by, reviewed_by, reviewed_at, party, payer_name)
  values (v_bill.apartment_id, v_bill.block_id, v_bill.flat_id, v_bill.id, 'cash', v_paise, p_paid_on,
          v_note, 'verified', auth.uid(), auth.uid(), now(), v_party, public.party_name(v_bill.id, v_party))
  returning id into v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Review lists: new columns at the end.
-- ---------------------------------------------------------------------------
drop function public.waiting_payments(uuid);
create function public.waiting_payments(p_block_id uuid)
returns table (
  payment_id uuid, bill_id uuid, flat_id uuid, flat_number text, billing_month date,
  bill_total_paise bigint, amount_paise bigint, upi_ref text, paid_on date, screenshot_path text,
  submitted_at timestamptz, party text, payer_name text, party_amount_paise bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_block_id is null or not public.can_block_task(p_block_id, 'payments') then
    perform public.raise_not_allowed();
  end if;
  return query
    select p.id, p.bill_id, f.id, f.flat_number::text, b.billing_month, b.total_paise,
           p.amount_paise, p.upi_ref, p.paid_on, p.screenshot_path, p.created_at,
           p.party, public.payment_payer_name(p), coalesce(ps.amount_paise, b.total_paise)
      from public.payments p
      join public.bills b on b.id = p.bill_id
      join public.flats f on f.id = p.flat_id
      left join lateral public.bill_party_state(p.bill_id, p.party) ps on true
     where p.block_id = p_block_id and p.status = 'waiting'
     order by p.created_at;
end;
$$;

drop function public.block_payment_overview(uuid, date);
create function public.block_payment_overview(p_block_id uuid, p_month date)
returns table (
  bill_id uuid, flat_id uuid, flat_number text, total_paise bigint, verified_paise bigint,
  due_paise bigint, upi_amount text, status text, paid_by_cash boolean, payments jsonb,
  payer text, parties jsonb, tenancy_active boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_block_id is null or not public.can_block_task(p_block_id, 'payments') then
    perform public.raise_not_allowed();
  end if;
  return query
    select b.id, f.id, f.flat_number::text, s.total_paise, s.verified_paise, s.due_paise,
           s.upi_amount, s.status, s.paid_by_cash,
           coalesce((
             select jsonb_agg(jsonb_build_object(
                      'id', p.id, 'method', p.method, 'amount_paise', p.amount_paise,
                      'paid_on', p.paid_on, 'upi_ref', p.upi_ref, 'status', p.status,
                      'reason', p.reason, 'note', p.note, 'created_at', p.created_at,
                      'reviewed_by', p.reviewed_by, 'party', p.party,
                      'payer_name', public.payment_payer_name(p))
                    order by p.created_at desc)
               from public.payments p where p.bill_id = b.id), '[]'::jsonb),
           bp.payer,
           (select jsonb_agg(jsonb_build_object(
                     'party', x.party,
                     'name', case when x.party = 'tenant' then bp.tenant_name else bp.owner_name end,
                     'amount_paise', ps.amount_paise, 'due_paise', ps.due_paise,
                     'upi_amount', ps.upi_amount, 'status', ps.status)
                   order by x.party)
              from (values ('owner'), ('tenant')) x (party)
              cross join lateral public.bill_party_state(b.id, x.party) ps),
           exists (select 1 from public.tenancies t where t.id = bp.tenancy_id and t.ended_at is null)
      from public.bills b
      join public.bill_payers bp on bp.bill_id = b.id
      join public.flats f on f.id = b.flat_id
      cross join lateral public.bill_payment_state(b.id) s
     where b.block_id = p_block_id and b.billing_month = p_month
     order by f.flat_number;
end;
$$;

revoke all on function public.bill_party_state(uuid, text), public.payment_payer_name(public.payments),
  public.party_name(uuid, text) from public, anon, authenticated;
revoke all on function public.record_cash_payment(uuid, numeric, date, text, text),
  public.waiting_payments(uuid), public.block_payment_overview(uuid, date) from public, anon;
grant execute on function public.record_cash_payment(uuid, numeric, date, text, text),
  public.waiting_payments(uuid), public.block_payment_overview(uuid, date) to authenticated;
