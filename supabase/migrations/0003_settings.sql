-- 0003_settings: apartment defaults, per-block overrides and the effective view
-- (research R4, R5, R15). Write RPCs come in 0006 (US3) and 0007 (US4).
-- See data-model.md § apartment_settings, § block_settings.

create table public.apartment_settings (
  apartment_id             uuid primary key references public.apartments (id) on delete cascade,
  fixed_maintenance_paise  bigint not null default 100000 check (fixed_maintenance_paise >= 0),
  tanker_capacity_litres   integer not null default 10000
                             check (tanker_capacity_litres between 1 and 50000),
  tanker_rate_paise        bigint check (tanker_rate_paise >= 0),
  meter_digits             smallint not null default 5 check (meter_digits between 4 and 8),
  billing_day              smallint not null default 1 check (billing_day between 1 and 28),
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);

-- Every column nullable: null = inherit the apartment value.
create table public.block_settings (
  block_id                 uuid primary key,
  apartment_id             uuid not null,
  fixed_maintenance_paise  bigint check (fixed_maintenance_paise >= 0),
  tanker_capacity_litres   integer check (tanker_capacity_litres between 1 and 50000),
  tanker_rate_paise        bigint check (tanker_rate_paise >= 0),
  meter_digits             smallint check (meter_digits between 4 and 8),
  billing_day              smallint check (billing_day between 1 and 28),
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  constraint block_settings_block_fk
    foreign key (apartment_id, block_id) references public.blocks (apartment_id, id) on delete cascade
);

create trigger apartment_settings_set_updated_at
  before update on public.apartment_settings
  for each row execute function public.set_updated_at();
create trigger block_settings_set_updated_at
  before update on public.block_settings
  for each row execute function public.set_updated_at();

-- Create the settings row whenever an apartment or block is created (FR-018).
create or replace function public.create_apartment_settings_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.apartment_settings (apartment_id) values (new.id)
  on conflict (apartment_id) do nothing;
  return null;
end;
$$;

create or replace function public.create_block_settings_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.block_settings (block_id, apartment_id) values (new.id, new.apartment_id)
  on conflict (block_id) do nothing;
  return null;
end;
$$;

revoke execute on function public.create_apartment_settings_row() from public, anon, authenticated;
revoke execute on function public.create_block_settings_row() from public, anon, authenticated;

create trigger apartments_create_settings
  after insert on public.apartments
  for each row execute function public.create_apartment_settings_row();
create trigger blocks_create_settings
  after insert on public.blocks
  for each row execute function public.create_block_settings_row();

-- Effective settings per block: override if set, else apartment value (FR-020, FR-022).
create view public.effective_block_settings
with (security_invoker = true)
as
select
  b.apartment_id,
  b.id as block_id,
  coalesce(bs.fixed_maintenance_paise, s.fixed_maintenance_paise) as fixed_maintenance_paise,
  coalesce(bs.tanker_capacity_litres, s.tanker_capacity_litres)   as tanker_capacity_litres,
  coalesce(bs.tanker_rate_paise, s.tanker_rate_paise)             as tanker_rate_paise,
  coalesce(bs.meter_digits, s.meter_digits)                       as meter_digits,
  coalesce(bs.billing_day, s.billing_day)                         as billing_day,
  (bs.fixed_maintenance_paise is not null) as fixed_maintenance_overridden,
  (bs.tanker_capacity_litres is not null)  as tanker_capacity_overridden,
  (bs.tanker_rate_paise is not null)       as tanker_rate_overridden,
  (bs.meter_digits is not null)            as meter_digits_overridden,
  (bs.billing_day is not null)             as billing_day_overridden
from public.blocks b
join public.apartment_settings s on s.apartment_id = b.apartment_id
left join public.block_settings bs on bs.block_id = b.id;

alter table public.apartment_settings enable row level security;
alter table public.block_settings enable row level security;
revoke all on table public.apartment_settings, public.block_settings from anon;
revoke all on table public.effective_block_settings from anon;

-- Read only here; no super admin access (research R17).
create policy apartment_settings_select_members on public.apartment_settings
  for select to authenticated
  using ((select public.is_apartment_member(apartment_id)));

create policy block_settings_select_members on public.block_settings
  for select to authenticated
  using ((select public.is_block_member(block_id)));

create trigger apartment_settings_audit
  after insert or update or delete on public.apartment_settings
  for each row execute function public.audit_row_change('apartment_id');
create trigger block_settings_audit
  after insert or update or delete on public.block_settings
  for each row execute function public.audit_row_change('block_id');
