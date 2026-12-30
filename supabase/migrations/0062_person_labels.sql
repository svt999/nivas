-- 0062_person_labels: change history shows people's names instead of their emails.
-- Name = full name saved on the profile, else the name on their flat, else the email.

create or replace function public.person_label(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''),
    (select f.owner_name from public.memberships m join public.flats f on f.id = m.flat_id
      where m.user_id = u.id and m.role = 'owner'
      order by m.ended_at is null desc, m.created_at limit 1),
    u.email::text)
  from auth.users u
  where u.id = p_user_id;
$$;

revoke execute on function public.person_label(uuid) from public, anon, authenticated;

-- The same label for the transfer pickers and notices.
create or replace function public.transfer_person_name(p_user_id uuid, p_apartment_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select nullif(btrim(u.raw_user_meta_data ->> 'full_name'), '') from auth.users u where u.id = p_user_id),
    (select f.owner_name from public.memberships m join public.flats f on f.id = m.flat_id
      where m.user_id = p_user_id and m.apartment_id = p_apartment_id and m.role = 'owner'
      order by m.ended_at is null desc, m.created_at limit 1),
    (select u.email::text from auth.users u where u.id = p_user_id),
    'Someone');
$$;

-- Swap the actor's email for the label inside each history function (return shape unchanged).
do $$
declare
  f text;
  r record;
  v_def text;
  v_new text;
begin
  foreach f in array array[
    'audit_history', 'tanker_history', 'spending_history',
    'payment_details_history', 'platform_audit', 'list_adjustments']
  loop
    for r in
      select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = f
    loop
      v_def := pg_get_functiondef(r.oid);
      v_new := replace(v_def, 'u.email::text', 'public.person_label(u.id)');
      if v_new = v_def then
        raise exception 'person_label: no actor email found in %', f;
      end if;
      execute v_new;
    end loop;
  end loop;
end $$;
