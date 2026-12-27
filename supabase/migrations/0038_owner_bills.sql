-- 009 US2: every flat's bill for a month, for any member of the block (owners included).
-- Returns flat number and bill figures only: never owner names, phones, emails or payment status.
-- The flat id is returned only for the caller's own flats (needed for the statement download).

create or replace function public.owner_block_bills(p_block_id uuid, p_month date)
returns table (
  flat_number text, is_mine boolean, own_flat_id uuid,
  litres_used integer, water_charge_paise bigint, fixed_maintenance_paise bigint, total_paise bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_block_id is null or not public.is_block_member(p_block_id) then
    perform public.raise_not_allowed();
  end if;
  if p_month is null then
    perform public.raise_app_error('INVALID_MONTH');
  end if;

  return query
    select f.flat_number::text,
           public.is_flat_owner(f.id),
           case when public.is_flat_owner(f.id) then f.id end,
           b.litres_used, b.water_charge_paise, b.fixed_maintenance_paise, b.total_paise
      from public.bills b
      join public.flats f on f.id = b.flat_id
     where b.block_id = p_block_id
       and b.billing_month = date_trunc('month', p_month)::date
     order by public.is_flat_owner(f.id) desc, f.flat_number;
end;
$$;

revoke execute on function public.owner_block_bills(uuid, date) from public, anon;
grant execute on function public.owner_block_bills(uuid, date) to authenticated;
