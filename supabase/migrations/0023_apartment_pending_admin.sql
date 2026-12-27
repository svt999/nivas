-- 0023_apartment_pending_admin: show the pending admin invitation in the apartment list.
drop function public.list_apartments();

create function public.list_apartments()
returns table (
  id uuid,
  name text,
  address text,
  status text,
  plan text,
  admin_email text,
  pending_admin_email text)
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
             limit 1),
           (select i.email::text
              from public.staff_invitations i
             where i.apartment_id = a.id and i.role = 'apartment_admin'
               and i.status = 'pending' and i.expires_at > now()
             limit 1)
      from public.apartments a
     order by a.created_at desc;
end;
$$;

revoke execute on function public.list_apartments() from public, anon;
grant execute on function public.list_apartments() to authenticated;
