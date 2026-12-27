-- 0033_payment_notices (007 US5): owners see a notice after payment details change until they
-- dismiss it; admins see the change history. research R9; data-model.md § payment_detail_acks.

create table public.payment_detail_acks (
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  block_id      uuid not null,
  apartment_id  uuid not null,
  seen_at       timestamptz not null default now(),
  primary key (user_id, block_id),
  constraint payment_detail_acks_block_fk
    foreign key (apartment_id, block_id) references public.blocks (apartment_id, id) on delete cascade
);

alter table public.payment_detail_acks enable row level security;
revoke all on table public.payment_detail_acks from anon;
grant select on table public.payment_detail_acks to authenticated;
revoke insert, update, delete, truncate on table public.payment_detail_acks from authenticated;
grant all on table public.payment_detail_acks to service_role;

create policy payment_detail_acks_select on public.payment_detail_acks
  for select to authenticated using (user_id = (select auth.uid()));

-- The change time when the caller (a block member) has not seen the latest change, else no row.
-- The admin who made the change is never notified about it.
create or replace function public.payment_details_notice(p_block_id uuid)
returns table (changed_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select d.changed_at
    from public.block_payment_details d
   where d.block_id = p_block_id
     and public.is_block_member(p_block_id)
     and not public.is_block_admin(p_block_id)
     and d.changed_by is distinct from (select auth.uid())
     and not exists (
       select 1 from public.payment_detail_acks a
        where a.user_id = (select auth.uid()) and a.block_id = p_block_id and a.seen_at >= d.changed_at);
$$;

create or replace function public.ack_payment_details(p_block_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_apartment uuid;
begin
  if p_block_id is null or not public.is_block_member(p_block_id) then
    perform public.raise_not_allowed();
  end if;
  select b.apartment_id into v_apartment from public.blocks b where b.id = p_block_id;
  insert into public.payment_detail_acks (user_id, block_id, apartment_id, seen_at)
  values (auth.uid(), p_block_id, v_apartment, now())
  on conflict (user_id, block_id) do update set seen_at = excluded.seen_at;
end;
$$;

-- Change history for admins: who changed what, newest first.
create or replace function public.payment_details_history(p_block_id uuid, p_limit integer default 20)
returns table (changed_at timestamptz, actor_email text, action text, old_values jsonb, new_values jsonb)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_block_id is null or not public.is_block_admin(p_block_id) then
    perform public.raise_not_allowed();
  end if;
  return query
    select l.created_at, u.email::text, l.action,
           l.old_values - array['changed_at', 'changed_by', 'updated_at', 'created_at'],
           l.new_values - array['changed_at', 'changed_by', 'updated_at', 'created_at']
      from public.audit_log l
      left join auth.users u on u.id = l.actor_id
     where l.table_name = 'block_payment_details' and l.row_id = p_block_id
     order by l.created_at desc
     limit greatest(1, least(coalesce(p_limit, 20), 100));
end;
$$;

revoke execute on function public.payment_details_notice(uuid) from public, anon;
revoke execute on function public.ack_payment_details(uuid) from public, anon;
revoke execute on function public.payment_details_history(uuid, integer) from public, anon;
grant execute on function public.payment_details_notice(uuid) to authenticated;
grant execute on function public.ack_payment_details(uuid) to authenticated;
grant execute on function public.payment_details_history(uuid, integer) to authenticated;
