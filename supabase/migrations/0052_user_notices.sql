-- 0052_user_notices (feature 013): in-app notices for one person (reminders, transfer outcomes,
-- "new admin"). Written only by SECURITY DEFINER code; each user reads and dismisses their own.
-- specs/013-admin-role-transfer/data-model.md § user_notices.

create table public.user_notices (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  apartment_id  uuid not null references public.apartments (id) on delete cascade,
  block_id      uuid,
  kind          text not null,
  title         text not null,
  body          text not null,
  created_at    timestamptz not null default now(),
  dismissed_at  timestamptz,
  constraint user_notices_block_fk
    foreign key (apartment_id, block_id) references public.blocks (apartment_id, id) on delete cascade,
  constraint user_notices_kind_length check (char_length(kind) between 1 and 40),
  constraint user_notices_kind_known check (kind in (
    'transfer_request', 'transfer_reminder', 'transfer_declined', 'transfer_expired',
    'transfer_cancelled', 'transfer_superseded', 'transfer_accepted', 'new_admin')),
  constraint user_notices_title_length check (char_length(title) between 1 and 120),
  constraint user_notices_body_length check (char_length(body) between 1 and 500),
  constraint user_notices_dismissed check (dismissed_at is null or dismissed_at >= created_at)
);

create index user_notices_open_idx on public.user_notices (user_id, created_at desc)
  where dismissed_at is null;

alter table public.user_notices enable row level security;
revoke all on table public.user_notices from anon;
revoke insert, update, delete, truncate on table public.user_notices from authenticated;
create policy user_notices_own on public.user_notices
  for select to authenticated using (user_id = (select auth.uid()));

-- Internal: add one notice. Titles and bodies longer than allowed are cut to fit.
create or replace function public.add_notice(
  p_user_id uuid, p_apartment_id uuid, p_block_id uuid, p_kind text, p_title text, p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_user_id is null then
    return;
  end if;
  insert into public.user_notices (user_id, apartment_id, block_id, kind, title, body)
  values (p_user_id, p_apartment_id, p_block_id, p_kind, left(p_title, 120), left(p_body, 500));
end;
$$;
revoke execute on function public.add_notice(uuid, uuid, uuid, text, text, text)
  from public, anon, authenticated;

create or replace function public.my_notices()
returns table (id uuid, apartment_id uuid, block_id uuid, kind text, title text, body text,
               created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select n.id, n.apartment_id, n.block_id, n.kind, n.title, n.body, n.created_at
    from public.user_notices n
   where n.user_id = (select auth.uid()) and n.dismissed_at is null
   order by n.created_at desc
   limit 50;
$$;

create or replace function public.dismiss_notice(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.user_notices set dismissed_at = now()
   where id = p_id and user_id = auth.uid() and dismissed_at is null;
  if not found then
    perform public.raise_app_error('NOT_FOUND');
  end if;
end;
$$;

revoke execute on function public.my_notices() from public, anon;
revoke execute on function public.dismiss_notice(uuid) from public, anon;
grant execute on function public.my_notices() to authenticated;
grant execute on function public.dismiss_notice(uuid) to authenticated;
