-- 0032_cash_payments (007 US4): admin records a cash payment; it is verified at once.
-- data-model.md § payments (method = cash, note); contracts/database-api.md.

create or replace function public.record_cash_payment(
  p_bill_id uuid, p_amount numeric, p_paid_on date, p_note text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_bill public.bills;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_paise bigint;
  v_state record;
  v_id uuid;
begin
  select * into v_bill from public.bills b where b.id = p_bill_id;
  if v_bill.id is null then
    perform public.raise_app_error('NOT_FOUND');
  end if;
  if not public.is_block_admin(v_bill.block_id) then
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
  select * into v_state from public.bill_payment_state(p_bill_id);
  if v_state.status = 'paid' then
    perform public.raise_app_error('BILL_ALREADY_PAID');
  end if;
  if v_state.status = 'waiting' then
    perform public.raise_app_error('PAYMENT_WAITING');
  end if;

  insert into public.payments
    (apartment_id, block_id, flat_id, bill_id, method, amount_paise, paid_on, note, status,
     submitted_by, reviewed_by, reviewed_at)
  values (v_bill.apartment_id, v_bill.block_id, v_bill.flat_id, v_bill.id, 'cash', v_paise, p_paid_on,
          v_note, 'verified', auth.uid(), auth.uid(), now())
  returning id into v_id;
  return v_id;
end;
$$;

revoke execute on function public.record_cash_payment(uuid, numeric, date, text) from public, anon;
grant execute on function public.record_cash_payment(uuid, numeric, date, text) to authenticated;
