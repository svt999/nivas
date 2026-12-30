-- Support access removed (0051).
begin;
select * from no_plan();

select hasnt_table('public', 'support_access', 'support_access table dropped');
select hasnt_table('public', 'support_access_log', 'support_access_log table dropped');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and (p.proname like 'support\_%' or p.proname = 'has_support_access')),
  0, 'no support functions remain');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.prosrc like '%has_support_access%'),
  0, 'no function still calls has_support_access');
select has_function('public', 'update_amc_dates', array['uuid', 'date', 'date', 'date'],
  'update_amc_dates kept (admins and acting super admin)');

select * from finish();
rollback;
