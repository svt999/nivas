-- 0034_balance_and_close (008 foundational): starting balance, month closes, adjustments, and the
-- real month_is_closed() that switches on the closed-month guards of features 003–007.
-- research R2–R5; data-model.md.

create table public.block_balance_starts (
  block_id       uuid primary key,
  apartment_id   uuid not null,
  start_month    date not null check (extract(day from start_month) = 1),
  opening_paise  bigint not null,
  created_by     uuid references auth.users (id) on delete set null default auth.uid(),
  updated_by     uuid references auth.users (id) on delete set null default auth.uid(),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint block_balance_starts_block_fk
    foreign key (apartment_id, block_id) references public.blocks (apartment_id, id) on delete restrict
);

create table public.month_closes (
  block_id      uuid not null,
  month         date not null check (extract(day from month) = 1),
  apartment_id  uuid not null,
  snapshot      jsonb not null,
  closed_by     uuid not null references auth.users (id) on delete restrict,
  closed_at     timestamptz not null default now(),
  primary key (block_id, month),
  constraint month_closes_block_fk
    foreign key (apartment_id, block_id) references public.blocks (apartment_id, id) on delete restrict
);

create table public.balance_adjustments (
  id              uuid primary key default gen_random_uuid(),
  apartment_id    uuid not null,
  block_id        uuid not null,
  entry_month     date not null check (extract(day from entry_month) = 1),
  amount_paise    bigint not null check (amount_paise <> 0),
  reason          text not null check (reason = btrim(reason) and char_length(reason) between 1 and 300),
  corrects_month  date check (corrects_month is null or extract(day from corrects_month) = 1),
  created_by      uuid references auth.users (id) on delete set null default auth.uid(),
  created_at      timestamptz not null default clock_timestamp(),
  updated_at      timestamptz not null default now(),
  constraint balance_adjustments_corrects_before check (corrects_month is null or corrects_month < entry_month),
  constraint balance_adjustments_block_fk
    foreign key (apartment_id, block_id) references public.blocks (apartment_id, id) on delete restrict
);

create index balance_adjustments_block_month_idx on public.balance_adjustments (block_id, entry_month);

create trigger block_balance_starts_set_updated_at before update on public.block_balance_starts
  for each row execute function public.set_updated_at();
create trigger balance_adjustments_set_updated_at before update on public.balance_adjustments
  for each row execute function public.set_updated_at();
create trigger block_balance_starts_audit after insert or update or delete on public.block_balance_starts
  for each row execute function public.audit_row_change('block_id');
create trigger month_closes_audit after insert or update or delete on public.month_closes
  for each row execute function public.audit_row_change('block_id');
create trigger balance_adjustments_audit after insert or update or delete on public.balance_adjustments
  for each row execute function public.audit_row_change();

-- A close is final (FR-013): nobody updates or deletes a month_closes row.
create or replace function public.month_closes_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform public.raise_app_error('MONTH_CLOSED');
  return null;
end;
$$;

create trigger month_closes_no_change before update or delete on public.month_closes
  for each row execute function public.month_closes_immutable();

-- ---------------------------------------------------------------------------
-- The real closed-month check. SECURITY DEFINER so it answers the same for every caller, whatever
-- RLS lets them see. Every existing guard trigger calls this (research R3).
-- ---------------------------------------------------------------------------
create or replace function public.month_is_closed(p_block_id uuid, p_month date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.month_closes c
     where c.block_id = p_block_id and c.month = date_trunc('month', p_month)::date);
$$;

revoke execute on function public.month_is_closed(uuid, date) from public, anon;
grant execute on function public.month_is_closed(uuid, date) to authenticated;

create or replace function public.adjustment_guard_closed_month()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') and public.month_is_closed(old.block_id, old.entry_month) then
    perform public.raise_app_error('MONTH_CLOSED');
  end if;
  if tg_op in ('INSERT', 'UPDATE') and public.month_is_closed(new.block_id, new.entry_month) then
    perform public.raise_app_error('MONTH_CLOSED');
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

create trigger balance_adjustments_guard_closed_month
  before insert or update or delete on public.balance_adjustments
  for each row execute function public.adjustment_guard_closed_month();

-- Starting balance cannot change once its month is closed.
create or replace function public.balance_start_guard_closed_month()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') and public.month_is_closed(old.block_id, old.start_month) then
    perform public.raise_app_error('MONTH_CLOSED');
  end if;
  if tg_op in ('INSERT', 'UPDATE') and public.month_is_closed(new.block_id, new.start_month) then
    perform public.raise_app_error('MONTH_CLOSED');
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

create trigger block_balance_starts_guard_closed_month
  before insert or update or delete on public.block_balance_starts
  for each row execute function public.balance_start_guard_closed_month();

-- ---------------------------------------------------------------------------
-- RLS: admins read; all writes go through SECURITY DEFINER functions.
-- ---------------------------------------------------------------------------
alter table public.block_balance_starts enable row level security;
alter table public.month_closes enable row level security;
alter table public.balance_adjustments enable row level security;
revoke all on table public.block_balance_starts, public.month_closes, public.balance_adjustments from anon;
grant select on table public.block_balance_starts, public.month_closes, public.balance_adjustments to authenticated;
revoke insert, update, delete, truncate
  on table public.block_balance_starts, public.month_closes, public.balance_adjustments from authenticated;
grant all on table public.block_balance_starts, public.month_closes, public.balance_adjustments to service_role;

create policy block_balance_starts_select on public.block_balance_starts
  for select to authenticated using ((select public.is_block_admin(block_id)));
create policy month_closes_select on public.month_closes
  for select to authenticated using ((select public.is_block_admin(block_id)));
create policy balance_adjustments_select on public.balance_adjustments
  for select to authenticated using ((select public.is_block_admin(block_id)));
