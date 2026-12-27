-- 0019_meter_readings (004): monthly meter readings and bills. Derived values (litres, money) are
-- written only by the SECURITY DEFINER functions in 0020, so these tables have no write policies.
-- research R1, R7, R8; data-model.md § meter_readings, § bills.

create table public.meter_readings (
  id                 uuid primary key default gen_random_uuid(),
  apartment_id       uuid not null,
  block_id           uuid not null,
  flat_id            uuid not null,
  billing_month      date not null check (extract(day from billing_month) = 1),
  previous_reading   integer not null check (previous_reading >= 0),
  current_reading    integer not null check (current_reading >= 0),
  handling           text not null default 'none' check (handling in ('none', 'rollover', 'replaced')),
  new_start_reading  integer check (new_start_reading is null or new_start_reading >= 0),
  note               text check (note is null or (note = btrim(note) and char_length(note) between 1 and 500)),
  litres_used        integer not null check (litres_used >= 0),
  warning            text check (warning in ('high', 'low')),
  warning_confirmed  boolean not null default false,
  photo_path         text,
  entered_by         uuid references auth.users (id) on delete set null default auth.uid(),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint meter_readings_flat_fk
    foreign key (block_id, flat_id) references public.flats (block_id, id) on delete restrict,
  constraint meter_readings_block_fk
    foreign key (apartment_id, block_id) references public.blocks (apartment_id, id) on delete restrict,
  constraint meter_readings_flat_month_key unique (flat_id, billing_month),
  constraint meter_readings_id_flat_key unique (id, flat_id),
  constraint meter_readings_replaced check ((handling = 'replaced') = (new_start_reading is not null)),
  constraint meter_readings_replaced_note check (handling <> 'replaced' or note is not null),
  constraint meter_readings_warning_confirmed check (warning is null or warning_confirmed)
);

create index meter_readings_block_month_idx on public.meter_readings (block_id, billing_month);

create table public.bills (
  id                       uuid primary key default gen_random_uuid(),
  apartment_id             uuid not null,
  block_id                 uuid not null,
  flat_id                  uuid not null,
  billing_month            date not null check (extract(day from billing_month) = 1),
  reading_id               uuid not null,
  litres_used              integer not null check (litres_used >= 0),
  tanker_cost_paise        bigint not null check (tanker_cost_paise >= 0),
  tanker_litres            bigint not null check (tanker_litres > 0),
  fixed_maintenance_paise  bigint not null check (fixed_maintenance_paise >= 0),
  water_charge_paise       bigint not null check (water_charge_paise >= 0 and water_charge_paise % 100 = 0),
  total_paise              bigint not null,
  generated_at             timestamptz not null default now(),
  generated_by             uuid references auth.users (id) on delete set null default auth.uid(),
  created_at               timestamptz not null default now(),
  constraint bills_flat_fk
    foreign key (block_id, flat_id) references public.flats (block_id, id) on delete restrict,
  constraint bills_block_fk
    foreign key (apartment_id, block_id) references public.blocks (apartment_id, id) on delete restrict,
  constraint bills_reading_fk
    foreign key (reading_id, flat_id) references public.meter_readings (id, flat_id) on delete restrict,
  constraint bills_flat_month_key unique (flat_id, billing_month),
  constraint bills_total check (total_paise = fixed_maintenance_paise + water_charge_paise)
);

create index bills_block_month_idx on public.bills (block_id, billing_month);

create trigger meter_readings_set_updated_at before update on public.meter_readings
  for each row execute function public.set_updated_at();
create trigger meter_readings_audit after insert or update or delete on public.meter_readings
  for each row execute function public.audit_row_change();
create trigger bills_audit after insert or update or delete on public.bills
  for each row execute function public.audit_row_change();

-- Closed months cannot change, even through direct writes (Principle VIII). month_is_closed() is
-- the single hook defined in 0017.
create or replace function public.billing_guard_closed_month()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') and public.month_is_closed(old.block_id, old.billing_month) then
    perform public.raise_app_error('MONTH_CLOSED');
  end if;
  if tg_op in ('INSERT', 'UPDATE') and public.month_is_closed(new.block_id, new.billing_month) then
    perform public.raise_app_error('MONTH_CLOSED');
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

create trigger meter_readings_guard_closed_month
  before insert or update or delete on public.meter_readings
  for each row execute function public.billing_guard_closed_month();
create trigger bills_guard_closed_month
  before insert or update or delete on public.bills
  for each row execute function public.billing_guard_closed_month();

-- True for the caller's active owner membership of the flat (apartment must be active).
create or replace function public.is_flat_owner(p_flat_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    join public.apartments a on a.id = m.apartment_id and a.status = 'active'
    where m.user_id = (select auth.uid())
      and m.flat_id = p_flat_id
      and m.role = 'owner'
      and m.ended_at is null
  );
$$;

revoke execute on function public.is_flat_owner(uuid) from public, anon;
grant execute on function public.is_flat_owner(uuid) to authenticated;

alter table public.meter_readings enable row level security;
alter table public.bills enable row level security;
revoke all on table public.meter_readings, public.bills from anon;
revoke insert, update, delete, truncate on table public.meter_readings, public.bills from authenticated;

-- Admins read the whole block; an owner reads only their own flat. No write policies, no super admin.
create policy meter_readings_select on public.meter_readings
  for select to authenticated
  using ((select public.is_block_admin(block_id)) or (select public.is_flat_owner(flat_id)));
create policy bills_select on public.bills
  for select to authenticated
  using ((select public.is_block_admin(block_id)) or (select public.is_flat_owner(flat_id)));
