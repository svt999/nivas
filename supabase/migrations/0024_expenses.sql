-- 0024_expenses (006): block expenses, RLS, closed-month guard, audit.
-- research R1, R4, R8; data-model.md § expenses.

-- "Today" for reminders and contract status is the India calendar date, not the server's UTC date.
create or replace function public.today_ist()
returns date
language sql
stable
set search_path = ''
as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

revoke execute on function public.today_ist() from public, anon;
grant execute on function public.today_ist() to authenticated;

create table public.expenses (
  id            uuid primary key default gen_random_uuid(),
  apartment_id  uuid not null,
  block_id      uuid not null,
  category      text not null check (category in
                  ('common_electricity', 'watchman_salary', 'mops', 'phenyl', 'repairs', 'other')),
  amount_paise  bigint not null check (amount_paise > 0),
  expense_date  date not null,
  note          text check (note is null or (note = btrim(note) and char_length(note) between 1 and 500)),
  receipt_path  text check (receipt_path is null or char_length(receipt_path) between 1 and 300),
  created_by    uuid references auth.users (id) on delete set null default auth.uid(),
  created_at    timestamptz not null default clock_timestamp(),
  updated_at    timestamptz not null default now(),
  constraint expenses_other_needs_note check (category <> 'other' or note is not null),
  constraint expenses_block_fk
    foreign key (apartment_id, block_id) references public.blocks (apartment_id, id) on delete restrict
);

create index expenses_block_date_idx on public.expenses (block_id, expense_date, created_at);

create trigger expenses_set_updated_at before update on public.expenses
  for each row execute function public.set_updated_at();
create trigger expenses_audit after insert or update or delete on public.expenses
  for each row execute function public.audit_row_change();

-- Refuses any write that touches a closed month, even when the RPCs are bypassed (Principle VIII).
create or replace function public.expense_guard_closed_month()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op in ('UPDATE', 'DELETE')
     and public.month_is_closed(old.block_id, date_trunc('month', old.expense_date)::date) then
    perform public.raise_app_error('MONTH_CLOSED');
  end if;
  if tg_op in ('INSERT', 'UPDATE')
     and public.month_is_closed(new.block_id, date_trunc('month', new.expense_date)::date) then
    perform public.raise_app_error('MONTH_CLOSED');
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

create trigger expenses_guard_closed_month
  before insert or update or delete on public.expenses
  for each row execute function public.expense_guard_closed_month();

alter table public.expenses enable row level security;
revoke all on table public.expenses from anon;
grant select, insert, update, delete on table public.expenses to authenticated;
grant all on table public.expenses to service_role;

-- Block members read; only the block admin (or the apartment admin) writes. No super admin policy.
create policy expenses_select on public.expenses
  for select to authenticated using ((select public.is_block_member(block_id)));
create policy expenses_insert on public.expenses
  for insert to authenticated with check ((select public.is_block_admin(block_id)));
create policy expenses_update on public.expenses
  for update to authenticated
  using ((select public.is_block_admin(block_id)))
  with check ((select public.is_block_admin(block_id)));
create policy expenses_delete on public.expenses
  for delete to authenticated using ((select public.is_block_admin(block_id)));
