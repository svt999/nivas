-- 0047_platform_audit_log (feature 012, US6/FR audit): append-only log of every super admin
-- view and change. specs/012-super-admin-control/data-model.md § platform_audit_log.

create table public.platform_audit_log (
  id            bigint generated always as identity primary key,
  actor_id      uuid,
  acting        boolean not null default false,
  apartment_id  uuid,
  block_id      uuid,
  action        text not null,
  entity        text,
  entity_id     uuid,
  old_values    jsonb,
  new_values    jsonb,
  created_at    timestamptz not null default now(),
  -- Length with char_length(); the pattern checks format only (constitution XII).
  constraint platform_audit_log_action_length check (char_length(action) between 1 and 64),
  constraint platform_audit_log_action_format
    check (action ~ '^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$'),
  constraint platform_audit_log_entity_length check (entity is null or char_length(entity) <= 64)
);

create index platform_audit_log_apartment_idx
  on public.platform_audit_log (apartment_id, created_at desc, id desc);
create index platform_audit_log_created_idx
  on public.platform_audit_log (created_at desc, id desc);

-- Nobody may change or remove an entry, including platform admins and SECURITY DEFINER code.
create or replace function public.platform_audit_log_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform public.raise_app_error('AUDIT_IMMUTABLE');
  return null;
end;
$$;

create trigger platform_audit_log_no_change
  before update or delete on public.platform_audit_log
  for each row execute function public.platform_audit_log_immutable();

alter table public.platform_audit_log enable row level security;
revoke all on table public.platform_audit_log from anon;
revoke insert, update, delete, truncate on table public.platform_audit_log from authenticated;

create policy platform_audit_log_select on public.platform_audit_log
  for select to authenticated using ((select public.is_platform_admin()));

-- The apartment the caller is acting in; replaced in 0048 once acting sessions exist.
create or replace function public.acting_apartment()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$ select null::uuid $$;

-- Internal writer. Not callable by app roles; SECURITY DEFINER callers use it.
create or replace function public.write_platform_audit(
  p_action text, p_entity text, p_entity_id uuid, p_apartment_id uuid, p_block_id uuid,
  p_old jsonb, p_new jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.platform_audit_log
    (actor_id, acting, apartment_id, block_id, action, entity, entity_id, old_values, new_values)
  values (auth.uid(), public.acting_apartment() is not null, p_apartment_id, p_block_id,
          p_action, p_entity, p_entity_id, p_old, p_new);
end;
$$;

revoke execute on function public.write_platform_audit(text, text, uuid, uuid, uuid, jsonb, jsonb)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- audit_row_change (replaces 0002): same body, plus a platform entry when the actor is a
-- platform admin, so every change a super admin makes is in the platform log.
-- ---------------------------------------------------------------------------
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
  v_apartment uuid;
  v_block uuid;
  v_row_id uuid;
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

  v_apartment := coalesce(
    (v_row ->> 'apartment_id')::uuid,
    case when tg_table_name = 'apartments' then (v_row ->> 'id')::uuid end);
  v_block := coalesce(
    (v_row ->> 'block_id')::uuid,
    case when tg_table_name = 'blocks' then (v_row ->> 'id')::uuid end);
  v_row_id := (v_row ->> v_pk)::uuid;

  insert into public.audit_log
    (apartment_id, block_id, table_name, row_id, action, actor_id, old_values, new_values)
  values (v_apartment, v_block, tg_table_name, v_row_id, lower(tg_op), auth.uid(), v_old, v_new);

  if public.is_platform_admin() then
    perform public.write_platform_audit(
      tg_table_name || '.' || lower(tg_op), tg_table_name, v_row_id, v_apartment, v_block,
      v_old, v_new);
  end if;
  return null;
end;
$$;

revoke execute on function public.audit_row_change() from public, anon, authenticated;
