-- 0009_block_admin_handover: one block admin per block, handover, and the admin role following
-- the admin's flat when it changes hands (US6, FR-030–FR-033, research R21).
-- See data-model.md § memberships, § flats.admin_transfer_pending.

-- One active block admin per block.
create unique index memberships_block_admin_one_per_block
  on public.memberships (block_id) where role = 'block_admin' and ended_at is null;

alter table public.flats add column admin_transfer_pending boolean not null default false;

-- ---------------------------------------------------------------------------
-- transfer_block_admin: makes the flat's single joined owner the block admin.
-- SECURITY DEFINER because nobody can write memberships directly; the caller must be the
-- block admin of the flat's block or the apartment admin.
-- ---------------------------------------------------------------------------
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

  if not exists (select 1 from public.memberships m
                  where m.block_id = v_block and m.role = 'block_admin' and m.ended_at is null
                    and m.user_id = v_owner) then
    update public.memberships
       set ended_at = now()
     where block_id = v_block and role = 'block_admin' and ended_at is null;
    insert into public.memberships (user_id, apartment_id, block_id, role)
    values (v_owner, v_apartment, v_block, 'block_admin');
  end if;

  update public.flats set admin_transfer_pending = false
   where block_id = v_block and admin_transfer_pending;
end;
$$;

-- ---------------------------------------------------------------------------
-- end_flat_owner_access (replaces 0005; used by update_flat on an owner replacement):
-- a replaced owner who is the block admin also loses the admin role, and the flat is marked
-- so its next owner becomes admin on joining.
-- ---------------------------------------------------------------------------
create or replace function public.end_flat_owner_access(p_flat_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_block uuid;
  v_admins_ended integer;
begin
  select f.block_id into v_block from public.flats f where f.id = p_flat_id;
  if v_block is null or not public.is_block_admin(v_block) then
    perform public.raise_not_allowed();
  end if;

  update public.memberships a
     set ended_at = now()
   where a.block_id = v_block and a.role = 'block_admin' and a.ended_at is null
     and a.user_id in (select o.user_id from public.memberships o
                        where o.flat_id = p_flat_id and o.role = 'owner' and o.ended_at is null);
  get diagnostics v_admins_ended = row_count;
  if v_admins_ended > 0 then
    update public.flats set admin_transfer_pending = true where id = p_flat_id;
  end if;

  update public.memberships
     set ended_at = now()
   where flat_id = p_flat_id and role = 'owner' and ended_at is null;
  update public.owner_invitations
     set status = 'cancelled'
   where flat_id = p_flat_id and status = 'pending';
end;
$$;

-- ---------------------------------------------------------------------------
-- claim_owner_invitations (replaces 0005): also grants block admin when the claimed flat is
-- marked and the block has no active admin.
-- ---------------------------------------------------------------------------
create or replace function public.claim_owner_invitations()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_count integer := 0;
  r record;
begin
  if v_uid is null then
    perform public.raise_not_allowed();
  end if;

  select lower(u.email) into v_email
    from auth.users u
   where u.id = v_uid and u.email_confirmed_at is not null;
  if v_email is null then
    return 0;
  end if;

  update public.owner_invitations
     set status = 'expired'
   where email = v_email and status = 'pending' and expires_at <= now();

  for r in
    select i.id, i.apartment_id, i.block_id, i.flat_id
      from public.owner_invitations i
     where i.email = v_email and i.status = 'pending' and i.expires_at > now()
     for update
  loop
    insert into public.memberships (user_id, apartment_id, block_id, flat_id, role)
    select v_uid, r.apartment_id, r.block_id, r.flat_id, 'owner'
     where not exists (
       select 1 from public.memberships m
        where m.user_id = v_uid and m.flat_id = r.flat_id and m.role = 'owner' and m.ended_at is null);

    update public.owner_invitations
       set status = 'accepted', accepted_by = v_uid, accepted_at = now()
     where id = r.id;

    if exists (select 1 from public.flats f where f.id = r.flat_id and f.admin_transfer_pending)
       and not exists (select 1 from public.memberships m
                        where m.block_id = r.block_id and m.role = 'block_admin' and m.ended_at is null) then
      insert into public.memberships (user_id, apartment_id, block_id, role)
      values (v_uid, r.apartment_id, r.block_id, 'block_admin');
      update public.flats set admin_transfer_pending = false where id = r.flat_id;
    end if;

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- flat_admin_list (replaces 0005): adds owner_is_block_admin and admin_transfer_pending.
-- ---------------------------------------------------------------------------
create or replace view public.flat_admin_list
with (security_invoker = true)
as
select
  f.id,
  f.apartment_id,
  f.block_id,
  f.flat_number,
  f.owner_name,
  f.is_active,
  c.email,
  c.mobile,
  m.digits as meter_digits,
  m.starting_reading,
  (m.locked_at is not null) as meter_locked,
  case
    when exists (select 1 from public.memberships ms
                  where ms.flat_id = f.id and ms.role = 'owner' and ms.ended_at is null) then 'joined'
    when li.status = 'pending' and li.expires_at > now() then 'invited'
    when li.status in ('pending', 'expired') then 'invite_expired'
    else 'not_invited'
  end as invitation_status,
  case when li.status = 'pending' then li.expires_at end as invitation_expires_at,
  exists (
    select 1
      from public.memberships o
      join public.memberships a
        on a.user_id = o.user_id and a.block_id = f.block_id and a.role = 'block_admin' and a.ended_at is null
     where o.flat_id = f.id and o.role = 'owner' and o.ended_at is null
  ) as owner_is_block_admin,
  f.admin_transfer_pending
from public.flats f
join public.flat_owner_contacts c on c.flat_id = f.id
left join public.meters m on m.flat_id = f.id and m.replaced_at is null
left join lateral (
  select i.status, i.expires_at
    from public.owner_invitations i
   where i.flat_id = f.id
   order by i.sent_at desc, i.created_at desc
   limit 1
) li on true;

revoke all on table public.flat_admin_list from anon;

revoke execute on function public.transfer_block_admin(uuid) from public, anon;
grant execute on function public.transfer_block_admin(uuid) to authenticated;
