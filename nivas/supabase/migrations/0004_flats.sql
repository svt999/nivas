-- 0004_flats (US1): flats, owner contacts (admin-only), meters, validation helpers and flat RPCs.
-- research R7, R8, R12–R14; data-model.md § flats, § flat_owner_contacts, § meters;
-- contracts/database-api.md. Errors: SQLSTATE P0001 with a stable code in MESSAGE and JSON DETAIL.

-- ---------------------------------------------------------------------------
-- Error helpers
-- ---------------------------------------------------------------------------
create or replace function public.raise_app_error(p_code text, p_details jsonb default null)
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception using
    errcode = 'P0001',
    message = p_code,
    detail = coalesce(p_details::text, '');
end;
$$;

create or replace function public.raise_not_allowed()
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception using errcode = '42501', message = 'NOT_ALLOWED';
end;
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.flats (
  id                      uuid primary key default gen_random_uuid(),
  apartment_id            uuid not null,
  block_id                uuid not null,
  flat_number             text not null
                            check (flat_number = btrim(flat_number) and char_length(flat_number) between 1 and 20),
  owner_name              text not null
                            check (owner_name = btrim(owner_name) and char_length(owner_name) between 1 and 100),
  is_active               boolean not null default true,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  constraint flats_block_fk
    foreign key (apartment_id, block_id) references public.blocks (apartment_id, id) on delete restrict,
  -- target of the composite FK from memberships (block_id, flat_id)
  constraint flats_block_id_id_key unique (block_id, id)
);

-- FR-006: unique per block, ignoring case and surrounding spaces.
create unique index flats_block_number_key on public.flats (block_id, lower(btrim(flat_number)));
create index flats_apartment_idx on public.flats (apartment_id);

create table public.flat_owner_contacts (
  flat_id       uuid primary key,
  apartment_id  uuid not null,
  block_id      uuid not null,
  email         text check (
                  email is null
                  or (email = lower(btrim(email)) and char_length(email) <= 254
                      and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')),
  mobile        text check (mobile is null or mobile ~ '^\+91[6-9][0-9]{9}$'),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint flat_owner_contacts_flat_fk
    foreign key (block_id, flat_id) references public.flats (block_id, id) on delete cascade,
  constraint flat_owner_contacts_block_fk
    foreign key (apartment_id, block_id) references public.blocks (apartment_id, id) on delete restrict
);

create table public.meters (
  id                uuid primary key default gen_random_uuid(),
  flat_id           uuid not null,
  apartment_id      uuid not null,
  block_id          uuid not null,
  digits            smallint not null check (digits between 4 and 8),
  starting_reading  integer not null,
  locked_at         timestamptz,
  replaced_at       timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint meters_reading_range check (starting_reading >= 0 and starting_reading < (10::numeric ^ digits)),
  constraint meters_flat_fk
    foreign key (block_id, flat_id) references public.flats (block_id, id) on delete cascade,
  constraint meters_block_fk
    foreign key (apartment_id, block_id) references public.blocks (apartment_id, id) on delete restrict
);

create unique index meters_current_key on public.meters (flat_id) where replaced_at is null;

-- Deferred from 0001: owner memberships point at a flat in the same block.
alter table public.memberships
  add constraint memberships_flat_fk
  foreign key (block_id, flat_id) references public.flats (block_id, id) on delete restrict;

create trigger flats_set_updated_at before update on public.flats
  for each row execute function public.set_updated_at();
create trigger flat_owner_contacts_set_updated_at before update on public.flat_owner_contacts
  for each row execute function public.set_updated_at();
create trigger meters_set_updated_at before update on public.meters
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Free-plan limit: 30 flats per apartment (FR-011, research R13). The apartment row is
-- locked first so concurrent inserts are counted one at a time.
-- ---------------------------------------------------------------------------
create or replace function public.enforce_free_plan_flat_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan text;
  v_count integer;
begin
  select a.plan into v_plan from public.apartments a where a.id = new.apartment_id for update;
  if v_plan = 'free' then
    select count(*) into v_count from public.flats f where f.apartment_id = new.apartment_id;
    if v_count >= 30 then
      perform public.raise_app_error('FREE_PLAN_FLAT_LIMIT', jsonb_build_object('limit', 30));
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function public.enforce_free_plan_flat_limit() from public, anon, authenticated;

create trigger flats_free_plan_limit
  before insert on public.flats
  for each row execute function public.enforce_free_plan_flat_limit();

-- ---------------------------------------------------------------------------
-- Validation / normalisation helpers (research R12)
-- ---------------------------------------------------------------------------
create or replace function public.normalize_email(p_email text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := lower(btrim(coalesce(p_email, '')));
begin
  if v = '' then
    return null;
  end if;
  if char_length(v) > 254 or v !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    perform public.raise_app_error('INVALID_EMAIL');
  end if;
  return v;
end;
$$;

-- Accepts +91 / 91 / 0 / no prefix, ignores spaces, hyphens, dots and brackets; first digit 6–9.
create or replace function public.normalize_mobile(p_mobile text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := regexp_replace(coalesce(p_mobile, ''), '[[:space:]().-]', '', 'g');
begin
  if v = '' then
    return null;
  end if;
  if v ~ '^\+91' then
    v := substr(v, 4);
  elsif v ~ '^91[0-9]{10}$' then
    v := substr(v, 3);
  elsif v ~ '^0[0-9]{10}$' then
    v := substr(v, 2);
  end if;
  if v !~ '^[6-9][0-9]{9}$' then
    perform public.raise_app_error('INVALID_MOBILE');
  end if;
  return '+91' || v;
end;
$$;

create or replace function public.check_flat_fields(p_flat_number text, p_owner_name text)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_flat_number is null or char_length(p_flat_number) not between 1 and 20 then
    perform public.raise_app_error('INVALID_FLAT_NUMBER');
  end if;
  if p_owner_name is null or char_length(p_owner_name) not between 1 and 100 then
    perform public.raise_app_error('INVALID_OWNER_NAME');
  end if;
end;
$$;

create or replace function public.check_meter(p_digits integer, p_reading integer)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_digits is null or p_digits not between 4 and 8 then
    perform public.raise_app_error('INVALID_METER_DIGITS');
  end if;
  if p_reading is null or p_reading < 0 then
    perform public.raise_app_error('INVALID_READING');
  end if;
  if p_reading >= (10::numeric ^ p_digits) then
    perform public.raise_app_error('READING_TOO_LARGE', jsonb_build_object('digits', p_digits));
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Row-Level Security (contracts/access-matrix.md). No super admin policies (research R17).
-- ---------------------------------------------------------------------------
alter table public.flats enable row level security;
alter table public.flat_owner_contacts enable row level security;
alter table public.meters enable row level security;
revoke all on table public.flats, public.flat_owner_contacts, public.meters from anon;

create policy flats_select_members on public.flats
  for select to authenticated using ((select public.is_block_member(block_id)));
create policy flats_insert_admins on public.flats
  for insert to authenticated with check ((select public.is_block_admin(block_id)));
create policy flats_update_admins on public.flats
  for update to authenticated
  using ((select public.is_block_admin(block_id)))
  with check ((select public.is_block_admin(block_id)));
create policy flats_delete_admins on public.flats
  for delete to authenticated using ((select public.is_block_admin(block_id)));

-- FR-004: contacts are readable and writable by admins only.
create policy flat_owner_contacts_admins on public.flat_owner_contacts
  for all to authenticated
  using ((select public.is_block_admin(block_id)))
  with check ((select public.is_block_admin(block_id)));

create policy meters_select_members on public.meters
  for select to authenticated using ((select public.is_block_member(block_id)));
create policy meters_insert_admins on public.meters
  for insert to authenticated with check ((select public.is_block_admin(block_id)));
create policy meters_update_admins on public.meters
  for update to authenticated
  using ((select public.is_block_admin(block_id)))
  with check ((select public.is_block_admin(block_id)));
create policy meters_delete_admins on public.meters
  for delete to authenticated using ((select public.is_block_admin(block_id)));

create trigger flats_audit after insert or update or delete on public.flats
  for each row execute function public.audit_row_change();
create trigger flat_owner_contacts_audit after insert or update or delete on public.flat_owner_contacts
  for each row execute function public.audit_row_change('flat_id');
create trigger meters_audit after insert or update or delete on public.meters
  for each row execute function public.audit_row_change();

-- ---------------------------------------------------------------------------
-- Admin flat list (security_invoker): inner join to contacts, so non-admins get 0 rows.
-- Replaced in 0005 (invitation status) and 0009 (block admin flag).
-- ---------------------------------------------------------------------------
create view public.flat_admin_list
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
  (m.locked_at is not null) as meter_locked
from public.flats f
join public.flat_owner_contacts c on c.flat_id = f.id
left join public.meters m on m.flat_id = f.id and m.replaced_at is null;

revoke all on table public.flat_admin_list from anon;

-- ---------------------------------------------------------------------------
-- RPCs (SECURITY INVOKER: RLS still applies; explicit checks give clear errors)
-- ---------------------------------------------------------------------------
create or replace function public.create_flat(
  p_block_id uuid,
  p_flat_number text,
  p_owner_name text,
  p_email text default null,
  p_mobile text default null,
  p_meter_digits integer default null,
  p_starting_reading integer default 0
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_apartment uuid;
  v_number text := btrim(coalesce(p_flat_number, ''));
  v_name text := btrim(coalesce(p_owner_name, ''));
  v_email text;
  v_mobile text;
  v_digits integer;
  v_flat uuid;
begin
  if p_block_id is null or not public.is_block_admin(p_block_id) then
    perform public.raise_not_allowed();
  end if;
  select b.apartment_id into v_apartment from public.blocks b where b.id = p_block_id;

  perform public.check_flat_fields(v_number, v_name);
  if exists (select 1 from public.flats f
             where f.block_id = p_block_id and lower(f.flat_number) = lower(v_number)) then
    perform public.raise_app_error('FLAT_NUMBER_EXISTS', jsonb_build_object('flat_number', v_number));
  end if;
  v_email := public.normalize_email(p_email);
  v_mobile := public.normalize_mobile(p_mobile);
  v_digits := coalesce(
    p_meter_digits,
    (select e.meter_digits from public.effective_block_settings e where e.block_id = p_block_id));
  perform public.check_meter(v_digits, p_starting_reading);

  insert into public.flats (apartment_id, block_id, flat_number, owner_name)
  values (v_apartment, p_block_id, v_number, v_name)
  returning id into v_flat;
  insert into public.flat_owner_contacts (flat_id, apartment_id, block_id, email, mobile)
  values (v_flat, v_apartment, p_block_id, v_email, v_mobile);
  insert into public.meters (flat_id, apartment_id, block_id, digits, starting_reading)
  values (v_flat, v_apartment, p_block_id, v_digits, p_starting_reading);
  return v_flat;
exception
  when unique_violation then
    perform public.raise_app_error('FLAT_NUMBER_EXISTS', jsonb_build_object('flat_number', v_number));
end;
$$;

-- Edits number, name and contact. Owner-replacement effects are added in 0005 (US2).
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

  update public.flats set flat_number = v_number, owner_name = v_name where id = p_flat_id;
  update public.flat_owner_contacts set email = v_email, mobile = v_mobile where flat_id = p_flat_id;
exception
  when unique_violation then
    perform public.raise_app_error('FLAT_NUMBER_EXISTS', jsonb_build_object('flat_number', v_number));
end;
$$;

create or replace function public.set_flat_active(p_flat_id uuid, p_active boolean)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_block uuid;
begin
  select f.block_id into v_block from public.flats f where f.id = p_flat_id;
  if v_block is null or not public.is_block_admin(v_block) then
    perform public.raise_not_allowed();
  end if;
  update public.flats set is_active = coalesce(p_active, true) where id = p_flat_id;
end;
$$;

-- Only flats without history can be deleted (FR-009, research R14).
create or replace function public.delete_flat(p_flat_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_block uuid;
begin
  select f.block_id into v_block from public.flats f where f.id = p_flat_id;
  if v_block is null or not public.is_block_admin(v_block) then
    perform public.raise_not_allowed();
  end if;
  if exists (select 1 from public.meters m where m.flat_id = p_flat_id and m.locked_at is not null)
     or exists (select 1 from public.memberships ms where ms.flat_id = p_flat_id) then
    perform public.raise_app_error('FLAT_HAS_HISTORY');
  end if;
  delete from public.flats where id = p_flat_id;
exception
  when foreign_key_violation then
    perform public.raise_app_error('FLAT_HAS_HISTORY');
end;
$$;

revoke execute on function
  public.raise_app_error(text, jsonb),
  public.raise_not_allowed(),
  public.normalize_email(text),
  public.normalize_mobile(text),
  public.check_flat_fields(text, text),
  public.check_meter(integer, integer),
  public.create_flat(uuid, text, text, text, text, integer, integer),
  public.update_flat(uuid, text, text, text, text),
  public.set_flat_active(uuid, boolean),
  public.delete_flat(uuid)
from public, anon;

grant execute on function
  public.raise_app_error(text, jsonb),
  public.raise_not_allowed(),
  public.normalize_email(text),
  public.normalize_mobile(text),
  public.check_flat_fields(text, text),
  public.check_meter(integer, integer),
  public.create_flat(uuid, text, text, text, text, integer, integer),
  public.update_flat(uuid, text, text, text, text),
  public.set_flat_active(uuid, boolean),
  public.delete_flat(uuid)
to authenticated;
