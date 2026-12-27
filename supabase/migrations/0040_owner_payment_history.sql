-- 009 US4: the caller's own payments in the block, across months, newest first.

create or replace function public.my_payment_history(p_block_id uuid)
returns table (
  id uuid, flat_number text, billing_month date, paid_on date, method text,
  amount_paise bigint, upi_ref text, status text, reason text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_block_id is null or not public.is_block_member(p_block_id) then
    perform public.raise_not_allowed();
  end if;

  return query
    select p.id, f.flat_number::text, b.billing_month, p.paid_on, p.method,
           p.amount_paise, p.upi_ref, p.status, p.reason
      from public.payments p
      join public.flats f on f.id = p.flat_id
      join public.bills b on b.id = p.bill_id
     where p.block_id = p_block_id
       and public.is_flat_owner(p.flat_id)
     order by p.paid_on desc, p.created_at desc
     limit 200;
end;
$$;

revoke execute on function public.my_payment_history(uuid) from public, anon;
grant execute on function public.my_payment_history(uuid) to authenticated;
