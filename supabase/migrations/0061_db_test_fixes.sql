-- 0061_db_test_fixes: fixes found when the database tests first ran (WSL, 2026-12-30).
-- 1. Deactivating a user who is a secretary records 'deactivated' (feature 014). Before, the
--    owner membership could end first, so the lifecycle trigger recorded 'ownership_ended'.
-- 2. payment_details_history orders changes made at the same instant by audit id, so "newest
--    first" is stable (several changes in one transaction share now()).

create or replace function public.platform_end_memberships(p_user_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
  v_secretaries integer := 0;
  r record;
begin
  if not public.is_platform_admin() then
    perform public.raise_not_allowed();
  end if;
  if exists (select 1 from public.memberships m where m.user_id = p_user_id and m.ended_at is null
                and m.role in ('block_admin', 'apartment_admin')) then
    perform public.raise_app_error('LAST_ADMIN');
  end if;
  perform public.supersede_admin_transfers(null, null, null, p_user_id);
  for r in select m.id, m.apartment_id, m.block_id, m.role, m.flat_id from public.memberships m
            where m.user_id = p_user_id and m.ended_at is null loop
    perform public.write_platform_audit('user.deactivated', 'memberships', r.id, r.apartment_id,
      r.block_id, jsonb_build_object('user_id', p_user_id, 'role', r.role, 'flat_id', r.flat_id), null);
  end loop;
  -- Secretary access first, with its own reason, before the owner roles end.
  for r in select m.id from public.memberships m
            where m.user_id = p_user_id and m.role = 'secretary' and m.ended_at is null loop
    perform public.end_secretary(r.id, 'deactivated');
    v_secretaries := v_secretaries + 1;
  end loop;
  update public.memberships set ended_at = now() where user_id = p_user_id and ended_at is null;
  get diagnostics v_count = row_count;
  return v_count + v_secretaries;
end;
$$;

create or replace function public.payment_details_history(p_block_id uuid, p_limit integer default 20)
returns table (changed_at timestamptz, actor_email text, action text, old_values jsonb, new_values jsonb)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_block_id is null or not public.is_block_admin(p_block_id) then
    perform public.raise_not_allowed();
  end if;
  return query
    select l.created_at, u.email::text, l.action,
           l.old_values - array['changed_at', 'changed_by', 'updated_at', 'created_at'],
           l.new_values - array['changed_at', 'changed_by', 'updated_at', 'created_at']
      from public.audit_log l
      left join auth.users u on u.id = l.actor_id
     where l.table_name = 'block_payment_details' and l.row_id = p_block_id
     order by l.created_at desc, l.id desc
     limit greatest(1, least(coalesce(p_limit, 20), 100));
end;
$$;