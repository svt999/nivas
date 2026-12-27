-- 0017_tanker_deliveries (003): one row per tanker delivery, RLS, closed-month guard, audit.
-- research R1, R4, R6, R7; data-model.md § tanker_deliveries.

create table public.tanker_deliveries (
  id               uuid primary key default gen_random_uuid(),
  apartment_id     uuid not null,
  block_id         uuid not null,
  delivery_date    date not null,
  tanker_count     integer not null check (tanker_count >= 1),
  rate_paise       bigint not null check (rate_paise >= 0),
  capacity_litres  integer not null check (capacity_litres between 1 and 50000),
  vendor           text not null check (vendor = btrim(vendor) and char_length(vendor) between 1 and 100),
  note             text check (note is null or (note = btrim(note) and char_length(note) between 1 and 500)),
  created_by       uuid references auth.users (id) on delete set null default auth.uid(),
  -- clock_timestamp so entries added in one transaction still have a stable creation order
  created_at       timestamptz not null default clock_timestamp(),
  updated_at       timestamptz not null default now(),
  constraint tanker_deliveries_block_fk
    foreign key (apartment_id, block_id) references public.blocks (apartment_id, id) on delete restrict
);

create index tanker_deliveries_block_date_idx
  on public.tanker_deliveries (block_id, delivery_date, created_at);

create trigger tanker_deliveries_set_updated_at before update on public.tanker_deliveries
  for each row execute function public.set_updated_at();
create trigger tanker_deliveries_audit after insert or update or delete on public.tanker_deliveries
  for each row execute function public.audit_row_change();

-- Closing months belongs to a later feature, which replaces this body. Until then every month is open.
create or replace function public.month_is_closed(p_block_id uuid, p_month date)
returns boolean
language sql
stable
set search_path = ''
as $$ select false $$;

-- Refuses any write that touches a closed month, even when the RPCs are bypassed (Principle VIII).
create or replace function public.tanker_guard_closed_month()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op in ('UPDATE', 'DELETE')
     and public.month_is_closed(old.block_id, date_trunc('month', old.delivery_date)::date) then
    perform public.raise_app_error('MONTH_CLOSED');
  end if;
  if tg_op in ('INSERT', 'UPDATE')
     and public.month_is_closed(new.block_id, date_trunc('month', new.delivery_date)::date) then
    perform public.raise_app_error('MONTH_CLOSED');
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

create trigger tanker_deliveries_guard_closed_month
  before insert or update or delete on public.tanker_deliveries
  for each row execute function public.tanker_guard_closed_month();

alter table public.tanker_deliveries enable row level security;
revoke all on table public.tanker_deliveries from anon;

-- Block members read; only the block admin (or the apartment admin) writes. No super admin policy.
create policy tanker_deliveries_select on public.tanker_deliveries
  for select to authenticated using ((select public.is_block_member(block_id)));
create policy tanker_deliveries_insert on public.tanker_deliveries
  for insert to authenticated with check ((select public.is_block_admin(block_id)));
create policy tanker_deliveries_update on public.tanker_deliveries
  for update to authenticated
  using ((select public.is_block_admin(block_id)))
  with check ((select public.is_block_admin(block_id)));
create policy tanker_deliveries_delete on public.tanker_deliveries
  for delete to authenticated using ((select public.is_block_admin(block_id)));
