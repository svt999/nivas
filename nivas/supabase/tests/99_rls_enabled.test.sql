-- T077: guards that hold for every future migration (Principle IV, VIII).
begin;
select * from no_plan();

-- Every table in public has row-level security switched on.
select is(
  (select coalesce(string_agg(c.relname, ', ' order by c.relname), '')
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity),
  '',
  'every public table has RLS enabled');

-- Every view in public runs with the caller's rights, so RLS applies through it.
select is(
  (select coalesce(string_agg(c.relname, ', ' order by c.relname), '')
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'v'
      and not coalesce(c.reloptions @> array['security_invoker=true'], false)),
  '',
  'every public view uses security_invoker');

-- The audit log is append-only for app users: only the definer trigger writes to it.
select is(
  (select coalesce(string_agg(grantee || ':' || privilege_type, ', ' order by grantee, privilege_type), '')
     from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'audit_log'
      and grantee in ('anon', 'authenticated')
      and privilege_type in ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE')),
  '',
  'anon and authenticated cannot write to audit_log');

-- anon (not signed in) can read nothing in public.
select is(
  (select coalesce(string_agg(distinct table_name, ', ' order by table_name), '')
     from information_schema.role_table_grants
    where table_schema = 'public' and grantee = 'anon' and privilege_type = 'SELECT'),
  '',
  'anon has no SELECT grant on any public table or view');

-- SECURITY DEFINER functions pin search_path (no hijacking through a user schema).
select is(
  (select coalesce(string_agg(p.proname, ', ' order by p.proname), '')
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef
      and not coalesce(p.proconfig @> array['search_path=""'], false)),
  '',
  'every SECURITY DEFINER function sets search_path to empty');

select * from finish();
rollback;
