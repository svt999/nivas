-- 0054_transfer_integration (feature 013): the admin role changes only through an accepted
-- transfer request or a platform reassignment (constitution III).
--  * transfer_block_admin (replaces 0009): fills a vacant block directly as before; when the block
--    has an admin, only that admin can hand over, and it now sends a transfer request.
--  * platform_reassign_admin / platform_end_memberships (replace 0050): same behaviour, plus pending
--    requests for the scope (or the person) end as superseded, and owners get the new-admin notice.

create or replace function public.transfer_block_admin(p_flat_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_block uuid;
  v_apartment uuid;
  v_owner uuid;
  v_owner_count integer;
  v_admin uuid;
begin
  select f.block_id, f.apartment_id into v_block, v_apartment from public.flats f where f.id = p_flat_id;
  if v_block is null or not public.is_block_admin(v_block) then
    perform public.raise_not_allowed();
  end if;

  select count(*), min(m.user_id::text)::uuid into v_owner_count, v_owner
    from public.memberships m
   where m.flat_id = p_flat_id and m.role = 'owner' and m.ended_at is null;
  if v_owner_count <> 1 then
    perform public.raise_app_error('NOT_A_JOINED_OWNER');
  end if;

  v_admin := public.transfer_scope_admin('block', v_apartment, v_block);

  if v_admin is null then
    -- Vacant block (the admin's flat changed hands): appoint directly, as before.
    insert into public.memberships (user_id, apartment_id, block_id, role)
    values (v_owner, v_apartment, v_block, 'block_admin');
    update public.flats set admin_transfer_pending = false
     where block_id = v_block and admin_transfer_pending;
    perform public.supersede_admin_transfers('block', v_apartment, v_block, null);
    perform public.notify_new_admin('block', v_apartment, v_block, v_owner);
    return;
  end if;

  if v_admin = v_owner then
    update public.flats set admin_transfer_pending = false
     where block_id = v_block and admin_transfer_pending;
    return;
  end if;

  -- The block has an admin: only they can hand over, and only by a request the owner accepts.
  if v_admin is distinct from auth.uid() then
    perform public.raise_not_allowed();
  end if;
  perform public.request_admin_transfer('block', v_block, v_owner, null);
end;
$$;

-- ---------------------------------------------------------------------------
-- platform_reassign_admin (replaces 0050)
-- ---------------------------------------------------------------------------
create or replace function public.platform_reassign_admin(
  p_scope text, p_scope_id uuid, p_to_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_apartment uuid;
  v_block uuid;
  v_old uuid;
  v_role text;
begin
  if not public.is_platform_admin() then
    perform public.raise_not_allowed();
  end if;

  if p_scope = 'block' then
    select b.apartment_id, b.id into v_apartment, v_block from public.blocks b where b.id = p_scope_id;
    v_role := 'block_admin';
    if v_apartment is null then
      perform public.raise_app_error('NOT_FOUND');
    end if;
    if not exists (select 1 from public.memberships m where m.user_id = p_to_user_id
                      and m.block_id = p_scope_id and m.role = 'owner' and m.ended_at is null) then
      perform public.raise_app_error('NOT_OWNER_IN_SCOPE');
    end if;
    select m.user_id into v_old from public.memberships m
     where m.block_id = p_scope_id and m.role = 'block_admin' and m.ended_at is null;
    if v_old = p_to_user_id then
      return;
    end if;
    update public.memberships set ended_at = now()
     where block_id = p_scope_id and role = 'block_admin' and ended_at is null;
    insert into public.memberships (user_id, apartment_id, block_id, role)
    values (p_to_user_id, v_apartment, p_scope_id, 'block_admin');
    update public.flats set admin_transfer_pending = false
     where block_id = p_scope_id and admin_transfer_pending;
  elsif p_scope = 'apartment' then
    v_apartment := p_scope_id;
    v_role := 'apartment_admin';
    if not exists (select 1 from public.apartments a where a.id = p_scope_id) then
      perform public.raise_app_error('NOT_FOUND');
    end if;
    if not exists (select 1 from public.memberships m where m.user_id = p_to_user_id
                      and m.apartment_id = p_scope_id and m.role = 'owner' and m.ended_at is null) then
      perform public.raise_app_error('NOT_OWNER_IN_SCOPE');
    end if;
    select m.user_id into v_old from public.memberships m
     where m.apartment_id = p_scope_id and m.role = 'apartment_admin' and m.ended_at is null
     limit 1;
    if v_old = p_to_user_id then
      return;
    end if;
    update public.memberships set ended_at = now()
     where apartment_id = p_scope_id and role = 'apartment_admin' and ended_at is null;
    insert into public.memberships (user_id, apartment_id, role)
    values (p_to_user_id, p_scope_id, 'apartment_admin');
  else
    perform public.raise_app_error('INVALID_ROLE');
  end if;

  perform public.supersede_admin_transfers(p_scope, v_apartment, v_block, null);
  perform public.notify_new_admin(p_scope, v_apartment, v_block, p_to_user_id);
  perform public.write_platform_audit('admin.reassigned', 'memberships', null, v_apartment, v_block,
    jsonb_build_object('role', v_role, 'user_id', v_old),
    jsonb_build_object('role', v_role, 'user_id', p_to_user_id));
end;
$$;

-- ---------------------------------------------------------------------------
-- platform_end_memberships (replaces 0050): also ends requests the person is part of.
-- ---------------------------------------------------------------------------
create or replace function public.platform_end_memberships(p_user_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
  r record;
begin
  if not public.is_platform_admin() then
    perform public.raise_not_allowed();
  end if;
  if exists (select 1 from public.memberships m where m.user_id = p_user_id and m.ended_at is null
                and m.role in ('block_admin', 'apartment_admin')) then
    perform public.raise_app_error('LAST_ADMIN');
  end if;
  perform public.supersede_admin_transfers(null, null, null, p_user_id);
  for r in select m.id, m.apartment_id, m.block_id, m.role, m.flat_id from public.memberships m
            where m.user_id = p_user_id and m.ended_at is null loop
    perform public.write_platform_audit('user.deactivated', 'memberships', r.id, r.apartment_id,
      r.block_id, jsonb_build_object('user_id', p_user_id, 'role', r.role, 'flat_id', r.flat_id), null);
  end loop;
  update public.memberships set ended_at = now() where user_id = p_user_id and ended_at is null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
