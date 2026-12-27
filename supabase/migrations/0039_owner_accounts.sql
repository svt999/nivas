-- 009 US3: the block's accounts for a month, for any member of the block.
-- Same figures as the admin dashboard (month_summary_any), minus who hasn't paid and who closed it.
-- Adjustment reasons are never included (only the month's adjustment total, already in the summary).

create or replace function public.owner_block_accounts(p_block_id uuid, p_month date)
returns jsonb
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
  return public.month_summary_any(p_block_id, p_month)
         - 'unpaid_flats' - 'pending_paise' - 'closed_by_email';
end;
$$;

revoke execute on function public.owner_block_accounts(uuid, date) from public, anon;
grant execute on function public.owner_block_accounts(uuid, date) to authenticated;
