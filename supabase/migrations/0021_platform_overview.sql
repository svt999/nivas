-- 0021_platform_overview: super admin dashboard data (feature 002 US3/US4; research R5).
-- Counts and the apartment list only; no resident or financial rows are exposed.

-- Four platform counts. Active user = signed in within 30 days and a member of an active apartment.
create or replace function public.platform_overview()
returns table (apartments bigint, blocks bigint, flats bigint, active_users bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if not public.is_platform_admin() then
    perform public.raise_not_allowed();
  end if;

  return query
    select
      (select count(*) from public.apartments),
      (select count(*) from public.blocks),
      (select count(*) from public.flats),
      (select count(distinct m.user_id)
         from public.memberships m
         join public.apartments a on a.id = m.apartment_id and a.status = 'active'
         join auth.users u on u.id = m.user_id
        where m.ended_at is null
          and u.last_sign_in_at > now() - interval '30 days');
end;
$$;

-- Apartment management list: name, address, status, plan and the apartment admin's email.
create or replace function public.list_apartments()
returns table (
  id uuid,
  name text,
  address text,
  status text,
  plan text,
  admin_email text)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if not public.is_platform_admin() then
    perform public.raise_not_allowed();
  end if;

  return query
    select a.id, a.name::text, a.address::text, a.status::text, a.plan::text,
           (select u.email::text
              from public.memberships m
              join auth.users u on u.id = m.user_id
             where m.apartment_id = a.id and m.role = 'apartment_admin' and m.ended_at is null
             order by m.created_at desc
             limit 1)
      from public.apartments a
     order by a.created_at desc;
end;
$$;

revoke execute on function public.platform_overview() from public, anon;
revoke execute on function public.list_apartments() from public, anon;
grant execute on function public.platform_overview() to authenticated;
grant execute on function public.list_apartments() to authenticated;
