-- 0051_remove_support_access (feature 012, US7): the super admin now has full, logged access
-- (acting mode), so the support-access grant feature is removed. Its history is kept as
-- read-only entries in platform_audit_log before the tables are dropped.

insert into public.platform_audit_log
  (actor_id, acting, apartment_id, action, entity, entity_id, new_values, created_at)
select s.granted_by, false, s.apartment_id, 'support.grant', 'support_access', s.id,
       jsonb_build_object('hours', s.hours, 'starts_at', s.starts_at, 'expires_at', s.expires_at,
                          'revoked_at', s.revoked_at),
       s.created_at
  from public.support_access s
 order by s.created_at;

insert into public.platform_audit_log
  (actor_id, acting, apartment_id, action, entity, entity_id, new_values, created_at)
select l.actor_id, false, l.apartment_id, 'support.' || l.event, 'support_access',
       l.support_access_id, l.detail, l.created_at
  from public.support_access_log l
 order by l.id;

-- update_amc_dates (replaces 0027): admins only. A super admin corrects dates by acting as the
-- apartment's admin, which is_block_admin now covers and the audit trigger logs.
create or replace function public.update_amc_dates(
  p_amc_id uuid, p_start_date date, p_end_date date, p_paid_on date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.amc_contracts;
begin
  select * into v_row from public.amc_contracts c where c.id = p_amc_id;
  if v_row.id is null then
    perform public.raise_app_error('NOT_FOUND');
  end if;
  if not public.is_block_admin(v_row.block_id) then
    perform public.raise_not_allowed();
  end if;
  if p_start_date is null or p_end_date is null or p_end_date <= p_start_date then
    perform public.raise_app_error('INVALID_DATES');
  end if;

  update public.amc_contracts
     set start_date = p_start_date, end_date = p_end_date, paid_on = p_paid_on
   where id = p_amc_id;
end;
$$;

-- Tables first: their RLS policies call has_support_access(), so the functions can only be
-- dropped after the tables (and their policies) are gone.
drop table public.support_access_log;
drop table public.support_access;

-- Drop every support_* function and has_support_access, whatever their signatures.
do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as sig
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and (p.proname like 'support\_%' or p.proname = 'has_support_access')
  loop
    execute 'drop function ' || r.sig;
  end loop;
end;
$$;
