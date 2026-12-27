-- 0028_amc_reminders (006 US3): contracts ending within 30 days with no later contract of the same
-- type (FR-012, FR-013). Admins only; everyone else gets an empty list. India time (research R6).

create or replace function public.amc_reminders(p_block_id uuid, p_today date default null)
returns table (amc_id uuid, amc_type text, vendor text, end_date date, days_left integer)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_today date := coalesce(p_today, public.today_ist());
begin
  if p_block_id is null or not public.is_block_admin(p_block_id) then
    return;
  end if;
  return query
    select c.id, c.amc_type, c.vendor, c.end_date, (c.end_date - v_today)::integer
      from public.amc_contracts c
     where c.block_id = p_block_id
       and c.end_date >= v_today
       and c.end_date - v_today <= 30
       and not exists (select 1 from public.amc_contracts o
                        where o.block_id = c.block_id and o.amc_type = c.amc_type
                          and o.end_date > c.end_date)
     order by c.end_date, c.amc_type;
end;
$$;

revoke execute on function public.amc_reminders(uuid, date) from public, anon;
grant execute on function public.amc_reminders(uuid, date) to authenticated;
