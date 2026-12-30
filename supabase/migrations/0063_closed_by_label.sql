-- 0063_closed_by_label: the closed-month summary names who closed the month.
-- The JSON key stays closed_by_email because owner views strip it by that name (0039, 0041).
do $$
declare
  v_def text;
  v_new text;
begin
  select pg_get_functiondef('public.month_summary_any(uuid, date)'::regprocedure) into v_def;
  v_new := replace(v_def,
    '(select u.email from auth.users u where u.id = c.closed_by)',
    'public.person_label(c.closed_by)');
  if v_new = v_def then
    raise exception 'closed_by_label: closer lookup not found in month_summary_any';
  end if;
  execute v_new;
end $$;
