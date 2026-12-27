-- 009 US5: everything printed on one flat's monthly statement, for that flat's owner only.
-- can_download tells the app whether the apartment is on the paid plan (PDF is a paid feature).

create or replace function public.my_statement(p_flat_id uuid, p_month date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_month date := date_trunc('month', p_month)::date;
  v_bill public.bills%rowtype;
  v_reading public.meter_readings%rowtype;
  v_state record;
  v_apartment text;
  v_block text;
  v_flat text;
  v_plan text;
begin
  if p_flat_id is null or not public.is_flat_owner(p_flat_id) then
    perform public.raise_not_allowed();
  end if;
  if p_month is null then
    perform public.raise_app_error('INVALID_MONTH');
  end if;

  select * into v_bill from public.bills b where b.flat_id = p_flat_id and b.billing_month = v_month;
  if not found then
    perform public.raise_app_error('NOT_FOUND');
  end if;

  select * into v_reading from public.meter_readings r where r.id = v_bill.reading_id;
  select * into v_state from public.bill_payment_state(v_bill.id);
  select a.name, bl.name, f.flat_number, a.plan
    into v_apartment, v_block, v_flat, v_plan
    from public.flats f
    join public.blocks bl on bl.id = f.block_id
    join public.apartments a on a.id = bl.apartment_id
   where f.id = p_flat_id;

  return jsonb_build_object(
    'apartment_name', v_apartment,
    'block_name', v_block,
    'flat_number', v_flat,
    'month', v_month,
    'bill', jsonb_build_object(
      'litres_used', v_bill.litres_used,
      'previous_reading', v_reading.previous_reading,
      'current_reading', v_reading.current_reading,
      'water_charge_paise', v_bill.water_charge_paise,
      'fixed_maintenance_paise', v_bill.fixed_maintenance_paise,
      'total_paise', v_bill.total_paise),
    'payments', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id, 'paid_on', p.paid_on, 'method', p.method, 'amount_paise', p.amount_paise,
               'upi_ref', p.upi_ref, 'status', p.status, 'reason', p.reason)
             order by p.paid_on, p.created_at)
        from public.payments p where p.bill_id = v_bill.id), '[]'::jsonb),
    'verified_paise', v_state.verified_paise,
    'due_paise', v_state.due_paise,
    'status', v_state.status,
    'accounts', public.month_summary_any(v_bill.block_id, v_month)
                - 'unpaid_flats' - 'pending_paise' - 'closed_by_email',
    'is_closed', exists (select 1 from public.month_closes c
                          where c.block_id = v_bill.block_id and c.month = v_month),
    'generated_at', now(),
    'can_download', v_plan = 'paid');
end;
$$;

revoke execute on function public.my_statement(uuid, date) from public, anon;
grant execute on function public.my_statement(uuid, date) to authenticated;
