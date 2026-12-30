-- 0049_platform_directory (feature 012, US1/US2): apartment list with counts, apartment detail
-- with users, roles and last sign-in, and per-screen view logging while acting.
-- contracts/rpc.md. Every call is limited to platform admins and logged.

create or replace function public.platform_apartments(p_search text default null)
returns table (
  id uuid,
  name text,
  address text,
  plan text,
  status text,
  blocks bigint,
  flats bigint,
  users bigint,
  admin_email text,
  pending_admin_email text)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_search text := nullif(lower(btrim(coalesce(p_search, ''))), '');
begin
  if not public.is_platform_admin() then
    perform public.raise_not_allowed();
  end if;
  if v_search is not null and char_length(v_search) > 120 then
    perform public.raise_app_error('INVALID_SEARCH');
  end if;

  perform public.write_platform_audit('view.apartments', null, null, null, null, null,
    case when v_search is null then null else jsonb_build_object('search', v_search) end);

  return query
    select a.id, a.name::text, a.address::text, a.plan::text, a.status::text,
           (select count(*) from public.blocks b where b.apartment_id = a.id),
           (select count(*) from public.flats f where f.apartment_id = a.id and f.is_active),
           (select count(distinct m.user_id) from public.memberships m
             where m.apartment_id = a.id and m.ended_at is null),
           (select u.email::text from public.memberships m join auth.users u on u.id = m.user_id
             where m.apartment_id = a.id and m.role = 'apartment_admin' and m.ended_at is null
             order by m.created_at desc limit 1),
           (select i.email::text from public.staff_invitations i
             where i.apartment_id = a.id and i.role = 'apartment_admin'
               and i.status = 'pending' and i.expires_at > now() limit 1)
      from public.apartments a
     where v_search is null or position(v_search in lower(a.name)) > 0
     order by lower(a.name);
end;
$$;

-- One JSON document: apartment, blocks, flats, users (one entry per person, all active roles)
-- and pending invitations.
create or replace function public.platform_apartment_detail(p_apartment_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if not public.is_platform_admin() then
    perform public.raise_not_allowed();
  end if;
  if not exists (select 1 from public.apartments a where a.id = p_apartment_id) then
    perform public.raise_app_error('NOT_FOUND');
  end if;

  select jsonb_build_object(
    'apartment', (select jsonb_build_object('id', a.id, 'name', a.name, 'address', a.address,
                                            'plan', a.plan, 'status', a.status)
                    from public.apartments a where a.id = p_apartment_id),
    'blocks', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', b.id, 'name', b.name,
               'flats', (select count(*) from public.flats f where f.block_id = b.id and f.is_active))
             order by lower(b.name))
        from public.blocks b where b.apartment_id = p_apartment_id), '[]'::jsonb),
    'flats', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', f.id, 'block_id', f.block_id, 'block_name', b.name,
               'flat_number', f.flat_number, 'owner_name', f.owner_name)
             order by lower(b.name), lower(f.flat_number))
        from public.flats f join public.blocks b on b.id = f.block_id
       where f.apartment_id = p_apartment_id and f.is_active), '[]'::jsonb),
    'users', coalesce((
      select jsonb_agg(u.doc order by u.sort_key)
        from (
          select lower(coalesce(owner_flat.owner_name, au.email)) as sort_key,
                 jsonb_build_object(
                   'user_id', au.id,
                   'email', au.email,
                   'name', owner_flat.owner_name,
                   'mobile', owner_flat.mobile,
                   'last_sign_in_at', au.last_sign_in_at,
                   'status', case
                               when au.banned_until is not null and au.banned_until > now() then 'deactivated'
                               when au.last_sign_in_at is null then 'invited'
                               else 'active' end,
                   'roles', coalesce((
                     select jsonb_agg(jsonb_build_object(
                              'membership_id', m.id, 'role', m.role,
                              'block_id', m.block_id, 'block_name', b.name,
                              'flat_id', m.flat_id, 'flat_number', f.flat_number)
                            order by m.role, b.name, f.flat_number)
                       from public.memberships m
                       left join public.blocks b on b.id = m.block_id
                       left join public.flats f on f.id = m.flat_id
                      where m.user_id = au.id and m.apartment_id = p_apartment_id
                        and m.ended_at is null), '[]'::jsonb)) as doc
            from auth.users au
            left join lateral (
              select f.owner_name, c.mobile
                from public.memberships m
                join public.flats f on f.id = m.flat_id
                left join public.flat_owner_contacts c on c.flat_id = f.id
               where m.user_id = au.id and m.apartment_id = p_apartment_id
                 and m.role = 'owner' and m.ended_at is null
               order by m.created_at
               limit 1) owner_flat on true
           where exists (select 1 from public.memberships m
                          where m.user_id = au.id and m.apartment_id = p_apartment_id
                            and (m.ended_at is null
                                 or (au.banned_until is not null and au.banned_until > now())))
        ) u), '[]'::jsonb),
    'invitations', coalesce((
      select jsonb_agg(i.doc order by i.sent_at desc)
        from (
          select o.sent_at, jsonb_build_object(
                   'id', o.id, 'kind', 'owner', 'email', o.email, 'role', 'owner',
                   'block_id', o.block_id, 'flat_id', o.flat_id, 'expires_at', o.expires_at) as doc
            from public.owner_invitations o
           where o.apartment_id = p_apartment_id and o.status = 'pending'
          union all
          select s.sent_at, jsonb_build_object(
                   'id', s.id, 'kind', 'staff', 'email', s.email, 'role', s.role,
                   'block_id', s.block_id, 'flat_id', null, 'expires_at', s.expires_at)
            from public.staff_invitations s
           where s.apartment_id = p_apartment_id and s.status = 'pending'
        ) i), '[]'::jsonb))
  into v_result;

  perform public.write_platform_audit('view.apartment', 'apartments', p_apartment_id,
                                      p_apartment_id, null, null, null);
  return v_result;
end;
$$;

-- Logs one screen opened while acting (research R2: views are logged per screen).
create or replace function public.platform_log_view(
  p_apartment_id uuid, p_block_id uuid, p_screen text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    perform public.raise_not_allowed();
  end if;
  if public.acting_apartment() is distinct from p_apartment_id then
    perform public.raise_app_error('NOT_ACTING');
  end if;
  if p_screen is null or char_length(p_screen) not between 1 and 48
     or p_screen !~ '^[a-z][a-z0-9_]*$' then
    perform public.raise_app_error('INVALID_SCREEN');
  end if;
  if p_block_id is not null and not exists (
       select 1 from public.blocks b where b.id = p_block_id and b.apartment_id = p_apartment_id) then
    perform public.raise_app_error('CROSS_APARTMENT');
  end if;
  perform public.write_platform_audit('view.' || p_screen, null, null, p_apartment_id, p_block_id,
                                      null, null);
end;
$$;

revoke execute on function public.platform_apartments(text) from public, anon;
revoke execute on function public.platform_apartment_detail(uuid) from public, anon;
revoke execute on function public.platform_log_view(uuid, uuid, text) from public, anon;
grant execute on function public.platform_apartments(text) to authenticated;
grant execute on function public.platform_apartment_detail(uuid) to authenticated;
grant execute on function public.platform_log_view(uuid, uuid, text) to authenticated;
