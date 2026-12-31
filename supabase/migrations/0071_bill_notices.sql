-- 0071_bill_notices: when a rented flat gets a new bill, its owners and joined tenant are told the
-- month, the amount and who pays. Regenerating a bill sends nothing. Feature 017 (FR-021, research R12).
alter table public.user_notices drop constraint user_notices_kind_known;
alter table public.user_notices add constraint user_notices_kind_known check (kind in (
  'transfer_request', 'transfer_reminder', 'transfer_declined', 'transfer_expired', 'transfer_cancelled',
  'transfer_superseded', 'transfer_accepted', 'new_admin', 'secretary_appointed', 'secretary_changed',
  'secretary_removed', 'secretary_ended', 'secretary_change', 'bill_ready'));

create function public.notify_bill_ready()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_bill public.bills;
  v_month text := to_char(new.billing_month, 'Mon YYYY');
  v_flat text;
  v_part bigint;
  r record;
begin
  if new.tenancy_id is null then
    return null;
  end if;
  select * into v_bill from public.bills b where b.id = new.bill_id;
  select f.flat_number into v_flat from public.flats f where f.id = new.flat_id;

  for r in
    select m.user_id, m.role from public.memberships m
     where m.flat_id = new.flat_id and m.role in ('owner', 'tenant') and m.ended_at is null
  loop
    v_part := case
      when new.payer = r.role then v_bill.total_paise
      when new.payer = 'split' and r.role = 'owner' then v_bill.fixed_maintenance_paise
      when new.payer = 'split' then v_bill.water_charge_paise
    end;
    perform public.add_notice(r.user_id, new.apartment_id, new.block_id, 'bill_ready',
      format('Bill ready for %s', v_flat),
      case
        when v_part = 0 then format('Your bill for %s is ready. You have nothing to pay.', v_month)
        when v_part is not null then
          format('Your bill for %s is ready. You pay %s.', v_month, public.rupees_text(v_part))
        else format('The bill for %s is ready: %s. %s', v_month, public.rupees_text(v_bill.total_paise),
                    case when r.role = 'owner' then 'Your tenant pays it.' else 'The owner pays it.' end)
      end);
  end loop;
  return null;
end;
$$;
revoke all on function public.notify_bill_ready() from public, anon, authenticated;

create trigger bill_payers_notice after insert on public.bill_payers
  for each row execute function public.notify_bill_ready();
