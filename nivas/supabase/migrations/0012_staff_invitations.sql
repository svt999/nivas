-- 0012_staff_invitations (US1, US5): apartment-admin and block-admin invitations and claiming.
-- research R3; data-model.md § staff_invitations; contracts/database-api.md.

create table public.staff_invitations (
  id            uuid primary key default gen_random_uuid(),
  apartment_id  uuid not null references public.apartments (id) on delete restrict,
  block_id      uuid,
  role          text not null check (role in ('apartment_admin', 'block_admin')),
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
  constraint staff_invitations_block_fk
    foreign key (apartment_id, block_id) references public.blocks (apartment_id, id) on delete restrict,
  constraint staff_invitations_role_scope check (
    (role = 'apartment_admin' and block_id is null) or (role = 'block_admin' and block_id is not null)),
  constraint staff_invitations_accepted check ((status = 'accepted') = (accepted_at is not null))
);

create unique index staff_invitations_pending_apartment_key
  on public.staff_invitations (apartment_id) where status = 'pending' and role = 'apartment_admin';
create unique index staff_invitations_pending_block_key
  on public.staff_invitations (block_id) where status = 'pending' and role = 'block_admin';
create index staff_invitations_email_pending_idx on public.staff_invitations (email) where status = 'pending';

create trigger staff_invitations_set_updated_at before update on public.staff_invitations
  for each row execute function public.set_updated_at();
create trigger staff_invitations_audit after insert or update or delete on public.staff_invitations
  for each row execute function public.audit_row_change();

alter table public.staff_invitations enable row level security;
revoke all on table public.staff_invitations from anon;
revoke insert, update, delete on table public.staff_invitations from authenticated;

-- Apartment admins read their own apartment's invitations. Writes go through the RPCs only.
create policy staff_invitations_select_admins on public.staff_invitations
  for select to authenticated using ((select public.is_apartment_admin(apartment_id)));

-- ---------------------------------------------------------------------------
-- assign_apartment_admin: super admin invites (or re-invites) the apartment admin by email.
-- ---------------------------------------------------------------------------
create or replace function public.assign_apartment_admin(p_apartment_id uuid, p_email text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := public.normalize_email(p_email);
  v_id uuid;
begin
  if not public.is_platform_admin() then
    perform public.raise_not_allowed();
  end if;
  if v_email is null then
    perform public.raise_app_error('INVALID_EMAIL');
  end if;
  if not exists (select 1 from public.apartments a where a.id = p_apartment_id) then
    perform public.raise_app_error('NOT_FOUND');
  end if;

  update public.staff_invitations
     set status = 'cancelled'
   where apartment_id = p_apartment_id and role = 'apartment_admin' and status = 'pending';

  insert into public.staff_invitations (apartment_id, role, email, invited_by)
  values (p_apartment_id, 'apartment_admin', v_email, auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- claim_staff_invitations: run after every sign-in. Matches the caller's CONFIRMED email.
-- A new apartment admin / block admin replaces the previous one. Idempotent.
-- ---------------------------------------------------------------------------
create or replace function public.claim_staff_invitations()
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

  update public.staff_invitations
     set status = 'expired'
   where email = v_email and status = 'pending' and expires_at <= now();

  for r in
    select i.id, i.apartment_id, i.block_id, i.role
      from public.staff_invitations i
     where i.email = v_email and i.status = 'pending' and i.expires_at > now()
     for update
  loop
    if r.role = 'apartment_admin' then
      update public.memberships
         set ended_at = now()
       where apartment_id = r.apartment_id and role = 'apartment_admin'
         and ended_at is null and user_id <> v_uid;
      insert into public.memberships (user_id, apartment_id, role)
      select v_uid, r.apartment_id, 'apartment_admin'
       where not exists (
         select 1 from public.memberships m
          where m.user_id = v_uid and m.apartment_id = r.apartment_id
            and m.role = 'apartment_admin' and m.ended_at is null);
    else
      update public.memberships
         set ended_at = now()
       where block_id = r.block_id and role = 'block_admin'
         and ended_at is null and user_id <> v_uid;
      insert into public.memberships (user_id, apartment_id, block_id, role)
      select v_uid, r.apartment_id, r.block_id, 'block_admin'
       where not exists (
         select 1 from public.memberships m
          where m.user_id = v_uid and m.block_id = r.block_id
            and m.role = 'block_admin' and m.ended_at is null);
    end if;

    update public.staff_invitations
       set status = 'accepted', accepted_by = v_uid, accepted_at = now()
     where id = r.id;
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- prepare_staff_invitation: called by the send-staff-invite Edge Function as the caller.
-- Super admin may send apartment-admin invitations; the apartment admin may send block-admin ones.
-- Refuses resends within 60 s and refreshes the expiry.
-- ---------------------------------------------------------------------------
create or replace function public.prepare_staff_invitation(p_invitation_id uuid)
returns table (
  invitation_id uuid,
  email text,
  expires_at timestamptz,
  role text,
  apartment_name text,
  block_name text
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v record;
  v_expires timestamptz := now() + interval '7 days';
begin
  select i.id, i.email, i.role, i.apartment_id, i.status, i.sent_at,
         a.name as apartment_name, b.name as block_name
    into v
    from public.staff_invitations i
    join public.apartments a on a.id = i.apartment_id
    left join public.blocks b on b.id = i.block_id
   where i.id = p_invitation_id;

  if v.id is null
     or v.status <> 'pending'
     or not (
       (v.role = 'apartment_admin' and public.is_platform_admin())
       or (v.role = 'block_admin' and public.is_apartment_admin(v.apartment_id))
     ) then
    perform public.raise_not_allowed();
  end if;
  if v.sent_at > now() - interval '60 seconds' and v.sent_at <> (
       select s.created_at from public.staff_invitations s where s.id = v.id) then
    perform public.raise_app_error('TOO_SOON');
  end if;

  update public.staff_invitations s
     set sent_at = now(), expires_at = v_expires, invited_by = auth.uid()
   where s.id = p_invitation_id;

  return query
    select v.id, v.email::text, v_expires, v.role::text, v.apartment_name::text, v.block_name::text;
end;
$$;

revoke execute on function public.prepare_staff_invitation(uuid) from public, anon;
grant execute on function public.prepare_staff_invitation(uuid) to authenticated;

revoke execute on function public.assign_apartment_admin(uuid, text) from public, anon;
revoke execute on function public.claim_staff_invitations() from public, anon;
grant execute on function public.assign_apartment_admin(uuid, text) to authenticated;
grant execute on function public.claim_staff_invitations() to authenticated;
