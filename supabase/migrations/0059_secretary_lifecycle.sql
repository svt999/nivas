-- 0059_secretary_lifecycle (feature 014 edge cases): secretary access also ends when the person
-- no longer owns a flat in the block, becomes the block admin, or is deactivated. An admin
-- transfer does not touch the secretary (feature 013). research R6.

create or replace function public.secretary_membership_lifecycle()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secretary uuid;
begin
  -- A secretary membership ended directly (only platform_end_memberships does this, when a user is
  -- deactivated): record the reason and notify. end_secretary writes its reason first, so its own
  -- update is ignored here.
  if new.role = 'secretary' then
    if tg_op = 'UPDATE' and old.ended_at is null and new.ended_at is not null
       and exists (select 1 from public.secretary_permissions s
                    where s.membership_id = new.id and s.end_reason is null) then
      perform public.end_secretary(new.id, 'deactivated');
    end if;
    return null;
  end if;

  select m.id into v_secretary from public.memberships m
   where m.user_id = new.user_id and m.block_id = new.block_id
     and m.role = 'secretary' and m.ended_at is null;
  if v_secretary is null then
    return null;
  end if;

  -- Became the block admin: the admin can already do everything.
  if new.role = 'block_admin' and new.ended_at is null
     and (tg_op = 'INSERT' or old.ended_at is not null) then
    perform public.end_secretary(v_secretary, 'became_admin');
    return null;
  end if;

  -- The last owned flat in the block was handed over.
  if new.role = 'owner' and tg_op = 'UPDATE' and old.ended_at is null and new.ended_at is not null
     and not exists (select 1 from public.memberships o
                      where o.user_id = new.user_id and o.block_id = new.block_id
                        and o.role = 'owner' and o.ended_at is null) then
    perform public.end_secretary(v_secretary, 'ownership_ended');
  end if;
  return null;
end;
$$;
revoke execute on function public.secretary_membership_lifecycle() from public, anon, authenticated;

create trigger memberships_secretary_lifecycle
  after insert or update on public.memberships
  for each row execute function public.secretary_membership_lifecycle();
