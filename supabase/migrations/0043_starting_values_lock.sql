-- 0043_starting_values_lock (010 US1): the block's starting opening balance is entered once and is
-- locked for every role as soon as the block has its first bill (constitution Principle XI).
-- Starting meter readings are already locked from the first saved reading (0008 METER_LOCKED),
-- which is before the first bill, so they need no change here.
-- Corrections after the lock go through balance adjustments (0036), which are audited.

create or replace function public.block_has_bills(p_block_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.bills b where b.block_id = p_block_id);
$$;

revoke execute on function public.block_has_bills(uuid) from public, anon;
grant execute on function public.block_has_bills(uuid) to authenticated;

-- Insert stays allowed once (a block that already had bills before this rule may still record its
-- starting balance); any later change or removal is refused once a bill exists.
create or replace function public.balance_start_lock()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.block_has_bills(old.block_id)
     and (tg_op = 'DELETE'
          or new.start_month is distinct from old.start_month
          or new.opening_paise is distinct from old.opening_paise) then
    perform public.raise_app_error('STARTING_VALUE_LOCKED');
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

revoke execute on function public.balance_start_lock() from public, anon, authenticated;

create trigger block_balance_starts_lock
  before update or delete on public.block_balance_starts
  for each row execute function public.balance_start_lock();

-- For the setup screen: whether the starting values can still be edited.
create or replace function public.block_starting_values_locked(p_block_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.require_block_admin(p_block_id);
  return public.block_has_bills(p_block_id);
end;
$$;

revoke execute on function public.block_starting_values_locked(uuid) from public, anon;
grant execute on function public.block_starting_values_locked(uuid) to authenticated;
