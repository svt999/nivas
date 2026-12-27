-- 0002_audit: append-only audit trail filled by triggers (research R16, Principle VIII).
-- See data-model.md § audit_log.

create table public.audit_log (
  id            bigint generated always as identity primary key,
  apartment_id  uuid,
  block_id      uuid,
  table_name    text not null,
  row_id        uuid not null,
  action        text not null check (action in ('insert', 'update', 'delete')),
  actor_id      uuid,
  old_values    jsonb,
  new_values    jsonb,
  created_at    timestamptz not null default now()
);

create index audit_log_row_idx on public.audit_log (table_name, row_id, created_at desc);
create index audit_log_apartment_idx on public.audit_log (apartment_id, created_at desc);
create index audit_log_block_idx on public.audit_log (block_id, created_at desc);

-- Generic row-change trigger. TG_ARGV[0] = primary-key column name (default 'id').
-- On UPDATE only changed columns are recorded (updated_at ignored); a no-op update writes nothing.
create or replace function public.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  v_row jsonb := coalesce(v_new, v_old);
  v_pk text := coalesce(tg_argv[0], 'id');
  v_old_changed jsonb := '{}'::jsonb;
  v_new_changed jsonb := '{}'::jsonb;
  v_key text;
begin
  if tg_op = 'UPDATE' then
    for v_key in select jsonb_object_keys(v_new) loop
      if v_key <> 'updated_at' and (v_old -> v_key) is distinct from (v_new -> v_key) then
        v_old_changed := v_old_changed || jsonb_build_object(v_key, v_old -> v_key);
        v_new_changed := v_new_changed || jsonb_build_object(v_key, v_new -> v_key);
      end if;
    end loop;
    if v_new_changed = '{}'::jsonb then
      return null;
    end if;
    v_old := v_old_changed;
    v_new := v_new_changed;
  end if;

  insert into public.audit_log
    (apartment_id, block_id, table_name, row_id, action, actor_id, old_values, new_values)
  values (
    coalesce(
      (v_row ->> 'apartment_id')::uuid,
      case when tg_table_name = 'apartments' then (v_row ->> 'id')::uuid end
    ),
    coalesce(
      (v_row ->> 'block_id')::uuid,
      case when tg_table_name = 'blocks' then (v_row ->> 'id')::uuid end
    ),
    tg_table_name,
    (v_row ->> v_pk)::uuid,
    lower(tg_op),
    auth.uid(),
    v_old,
    v_new
  );
  return null;
end;
$$;

revoke execute on function public.audit_row_change() from public, anon, authenticated;

alter table public.audit_log enable row level security;

-- Admins read the audit trail of their block / apartment. No write policies: only the
-- trigger (SECURITY DEFINER, table owner) inserts, and nobody can update or delete.
create policy audit_log_select_admins on public.audit_log
  for select to authenticated
  using (
    (block_id is not null and (select public.is_block_admin(block_id)))
    or (apartment_id is not null and (select public.is_apartment_admin(apartment_id)))
  );

revoke all on table public.audit_log from anon;
revoke insert, update, delete, truncate on table public.audit_log from authenticated;

create trigger apartments_audit
  after insert or update or delete on public.apartments
  for each row execute function public.audit_row_change();
create trigger blocks_audit
  after insert or update or delete on public.blocks
  for each row execute function public.audit_row_change();
create trigger memberships_audit
  after insert or update or delete on public.memberships
  for each row execute function public.audit_row_change();
