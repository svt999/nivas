-- 0005_invitations: owner invitations, claiming, and owner replacement (US2).
-- See data-model.md § owner_invitations, research R9 and R11, contracts/database-api.md.

-- ---------------------------------------------------------------------------
-- owner_invitations
-- ---------------------------------------------------------------------------
create table public.owner_invitations (
  id            uuid primary key default gen_random_uuid(),
  flat_id       uuid not null,
  apartment_id  uuid not null,
  block_id      uuid not null,
  email         text not null
                  check (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  status        text not null default 'pending'
                  check (status in ('pending', 'accepted', 'cancelled', 'expired')),
  invited_by    uuid references auth.users (id) on delete set null,
  sent_at       timestamptz not null default now(),
  expires_at    timestamptz not null default now() + interval '7 days',
  accepted_by   uuid references auth.users (id) on delete set null,
  accepted_at   timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint owner_invitations_flat_fk
    foreign key (block_id, flat_id) references public.flats (block_id, id) on delete cascade,
  constraint owner_invitations_block_fk
    foreign key (apartment_id, block_id) references public.blocks (apartment_id, id) on delete restrict,
  constraint owner_invitations_accepted check ((status = 'accepted') = (accepted_at is not null))
);

-- One pending invitation per flat.
create unique index owner_invitations_pending_key on public.owner_invitations (flat_id) where status = 'pending';
create index owner_invitations_email_pending_idx on public.owner_invitations (email) where status = 'pending';
create index owner_invitations_flat_idx on public.owner_invitations (flat_id, sent_at desc);
create index owner_invitations_block_idx on public.owner_invitations (block_id);

create trigger owner_invitations_set_updated_at before update on public.owner_invitations
  for each row execute function public.set_updated_at();
create trigger owner_invitations_audit after insert or update or delete on public.owner_invitations
  for each row execute function public.audit_row_change();

alter table public.owner_invitations enable row level security;
revoke all on table public.owner_invitations from anon;

-- Admins of the block only (block admin or apartment admin). Owners and the super admin read 0 rows.
create policy owner_invitations_select_admins on public.owner_invitations
  for select to authenticated using ((select public.is_block_admin(block_id)));
create policy owner_invitations_insert_admins on public.owner_invitations
  for insert to authenticated with check ((select public.is_block_admin(block_id)));
create policy owner_invitations_update_admins on public.owner_invitations
  for update to authenticated
  using ((select public.is_block_admin(block_id)))
  with check ((select public.is_block_admin(block_id)));

-- ---------------------------------------------------------------------------
-- prepare_owner_invitation: called by the send-owner-invite Edge Function as the caller.
-- Checks rights, refuses resends within 60 s, cancels a pending invitation to a different
-- email, then refreshes or creates the pending invitation.
-- ---------------------------------------------------------------------------
create or replace function public.prepare_owner_invitation(p_flat_id uuid)
returns table (
  invitation_id uuid,
  email text,
  expires_at timestamptz,
  flat_number text,
  apartment_name text,
  block_name text
)
language plpgsql
security invoker
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_flat record;
  v_id uuid;
  v_expires timestamptz := now() + interval '7 days';
begin
  select f.id, f.flat_number, f.block_id, f.apartment_id, c.email,
         a.name as apartment_name, b.name as block_name
    into v_flat
    from public.flats f
    join public.flat_owner_contacts c on c.flat_id = f.id
    join public.blocks b on b.id = f.block_id
    join public.apartments a on a.id = f.apartment_id
   where f.id = p_flat_id;

  if v_flat.id is null or not public.is_block_admin(v_flat.block_id) then
    perform public.raise_not_allowed();
  end if;
  if v_flat.email is null then
    perform public.raise_app_error('NO_EMAIL');
  end if;
  if exists (select 1 from public.owner_invitations i
              where i.flat_id = p_flat_id and i.status = 'pending'
                and i.sent_at > now() - interval '60 seconds') then
    perform public.raise_app_error('TOO_SOON');
  end if;

  update public.owner_invitations i
     set status = 'cancelled'
   where i.flat_id = p_flat_id and i.status = 'pending' and i.email <> v_flat.email;

  update public.owner_invitations i
     set sent_at = now(), expires_at = v_expires, invited_by = auth.uid()
   where i.flat_id = p_flat_id and i.status = 'pending'
  returning i.id into v_id;

  if v_id is null then
    insert into public.owner_invitations (flat_id, apartment_id, block_id, email, invited_by, sent_at, expires_at)
    values (p_flat_id, v_flat.apartment_id, v_flat.block_id, v_flat.email, auth.uid(), now(), v_expires)
    returning id into v_id;
  end if;

  return query
    select v_id, v_flat.email::text, v_expires, v_flat.flat_number::text,
           v_flat.apartment_name::text, v_flat.block_name::text;
end;
$$;

-- ---------------------------------------------------------------------------
-- claim_owner_invitations: run by the app after every sign-in. Joins the caller to every
-- flat with a pending, unexpired invitation for their CONFIRMED email. Idempotent.
-- SECURITY DEFINER because owners cannot write memberships or read invitations.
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
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- end_flat_owner_access: owner replacement effects (research R11). Ends active owner
-- memberships and cancels pending invitations for the flat. SECURITY DEFINER because admins
-- cannot write memberships directly; the caller must be an admin of the flat's block.
-- Extended in 0009 (block admin handover, US6).
-- ---------------------------------------------------------------------------
create or replace function public.end_flat_owner_access(p_flat_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_block uuid;
begin
  select f.block_id into v_block from public.flats f where f.id = p_flat_id;
  if v_block is null or not public.is_block_admin(v_block) then
    perform public.raise_not_allowed();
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
-- update_flat (replaces 0004): a changed or cleared email or mobile is an owner replacement.
-- Empty -> value is not a replacement; a name-only edit is a correction.
-- ---------------------------------------------------------------------------
create or replace function public.update_flat(
  p_flat_id uuid,
  p_flat_number text,
  p_owner_name text,
  p_email text,
  p_mobile text
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_block uuid;
  v_number text := btrim(coalesce(p_flat_number, ''));
  v_name text := btrim(coalesce(p_owner_name, ''));
  v_email text;
  v_mobile text;
  v_old_email text;
  v_old_mobile text;
begin
  select f.block_id into v_block from public.flats f where f.id = p_flat_id;
  if v_block is null or not public.is_block_admin(v_block) then
    perform public.raise_not_allowed();
  end if;

  perform public.check_flat_fields(v_number, v_name);
  if exists (select 1 from public.flats f
             where f.block_id = v_block and f.id <> p_flat_id and lower(f.flat_number) = lower(v_number)) then
    perform public.raise_app_error('FLAT_NUMBER_EXISTS', jsonb_build_object('flat_number', v_number));
  end if;
  v_email := public.normalize_email(p_email);
  v_mobile := public.normalize_mobile(p_mobile);

  select c.email, c.mobile into v_old_email, v_old_mobile
    from public.flat_owner_contacts c where c.flat_id = p_flat_id;

  update public.flats set flat_number = v_number, owner_name = v_name where id = p_flat_id;
  update public.flat_owner_contacts set email = v_email, mobile = v_mobile where flat_id = p_flat_id;

  if (v_old_email is not null and v_old_email is distinct from v_email)
     or (v_old_mobile is not null and v_old_mobile is distinct from v_mobile) then
    perform public.end_flat_owner_access(p_flat_id);
  end if;
exception
  when unique_violation then
    perform public.raise_app_error('FLAT_NUMBER_EXISTS', jsonb_build_object('flat_number', v_number));
end;
$$;

-- ---------------------------------------------------------------------------
-- flat_admin_list (replaces 0004): adds the derived invitation status.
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
  case when li.status = 'pending' then li.expires_at end as invitation_expires_at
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

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke execute on function
  public.prepare_owner_invitation(uuid),
  public.claim_owner_invitations(),
  public.end_flat_owner_access(uuid)
from public, anon;

grant execute on function
  public.prepare_owner_invitation(uuid),
  public.claim_owner_invitations(),
  public.end_flat_owner_access(uuid)
to authenticated;
