-- 0010_audit_history: readable change history for admins (FR-029, T078).
-- audit_log stores actor_id only; admins cannot read auth.users, so this SECURITY DEFINER
-- function adds the actor's email. It returns only rows the caller could read through the
-- audit_log RLS policy (block admin of the row's block, or apartment admin of its apartment).

create or replace function public.audit_history(p_tables text[], p_row_id uuid, p_limit integer default 50)
returns table (
  id bigint,
  table_name text,
  action text,
  created_at timestamptz,
  actor_email text,
  old_values jsonb,
  new_values jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.table_name, a.action, a.created_at, u.email::text, a.old_values, a.new_values
    from public.audit_log a
    left join auth.users u on u.id = a.actor_id
   where a.table_name = any (p_tables)
     and a.row_id = p_row_id
     and (
       (a.block_id is not null and public.is_block_admin(a.block_id))
       or (a.apartment_id is not null and public.is_apartment_admin(a.apartment_id))
     )
   order by a.created_at desc, a.id desc
   limit least(greatest(coalesce(p_limit, 50), 1), 200);
$$;

revoke execute on function public.audit_history(text[], uuid, integer) from public, anon;
grant execute on function public.audit_history(text[], uuid, integer) to authenticated;
