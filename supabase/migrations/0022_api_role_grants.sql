-- 0022_api_role_grants: explicit table privileges for the Data API roles.
-- Newer Supabase projects do not auto-grant public tables to authenticated, which gives
-- "permission denied for table ..." (42501). RLS still decides which rows are visible.

grant usage on schema public to anon, authenticated, service_role;

do $$
declare r record;
begin
  for r in
    select c.relname, c.relkind
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')
  loop
    if r.relkind in ('r', 'p') then
      execute format('grant select, insert, update, delete on public.%I to authenticated', r.relname);
    else
      execute format('grant select on public.%I to authenticated', r.relname);
    end if;
    execute format('grant all on public.%I to service_role', r.relname);
  end loop;
end $$;

grant usage, select on all sequences in schema public to authenticated, service_role;

-- Tables that are written only through SECURITY DEFINER functions stay read-only.
revoke insert, update, delete, truncate on table
  public.audit_log, public.staff_invitations, public.support_access,
  public.meter_readings, public.bills
  from authenticated;

-- Future tables and sequences created by migrations get the same defaults.
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;
