-- 0072_audit_actor_names: history shows the person's real name, "Platform Admin" for platform admins,
-- and never an email. Only the label changes: the stored account and who may read the history stay the
-- same. Feature 017 (FR-032, FR-033; research R11).
create index platform_audit_log_actor_idx on public.platform_audit_log (actor_id);

create or replace function public.person_label(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_user_id is null then null
    -- Anyone who has ever acted as platform admin keeps the label, so old entries never reveal a name.
    when exists (select 1 from public.platform_admins pa where pa.user_id = p_user_id)
      or exists (select 1 from public.platform_audit_log l where l.actor_id = p_user_id)
      then 'Platform Admin'
    else coalesce(
      (select nullif(btrim(u.raw_user_meta_data ->> 'full_name'), '') from auth.users u where u.id = p_user_id),
      (select f.owner_name from public.memberships m join public.flats f on f.id = m.flat_id
        where m.user_id = p_user_id and m.role = 'owner'
        order by m.ended_at is null desc, m.created_at limit 1),
      (select t.tenant_name from public.tenancies t where t.user_id = p_user_id
        order by t.ended_at is null desc, t.started_at desc limit 1),
      'Name not available')
  end;
$$;

CREATE OR REPLACE FUNCTION public.entry_author_names(p_block_id uuid, p_user_ids uuid[])
 RETURNS TABLE(user_id uuid, name text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
begin
  if p_block_id is null or not public.is_block_member(p_block_id) then
    perform public.raise_not_allowed();
  end if;

  return query
    select u.id, public.person_label(u.id)
      from (select distinct x as id from unnest(coalesce(p_user_ids, '{}')) x
             where x is not null limit 200) u;
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_transfer_history(p_scope text, p_scope_id uuid)
 RETURNS TABLE(id uuid, status text, from_name text, to_name text, created_at timestamp with time zone, expires_at timestamp with time zone, ended_at timestamp with time zone, resent_from uuid)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
declare
  s record;
begin
  select * into s from public.transfer_scope(p_scope, p_scope_id);
  if not (public.is_platform_admin()
          or (p_scope = 'block' and public.is_block_admin(s.block_id))
          or public.is_apartment_admin(s.apartment_id)) then
    perform public.raise_not_allowed();
  end if;
  perform public.settle_admin_transfers();
  return query
    select r.id, r.status, public.person_label(r.from_user),
           public.person_label(r.to_user), r.created_at, r.expires_at,
           r.ended_at, r.resent_from
      from public.admin_transfer_requests r
     where r.scope = p_scope and r.apartment_id = s.apartment_id
       and r.block_id is not distinct from s.block_id
     order by r.created_at desc
     limit 50;
end;
$function$;
