-- 0067_bill_payers: who pays each bill, fixed on the day the bill is made. Bill amounts are untouched.
-- Feature 017 (research R4; data-model.md § bill_payers).
create table public.bill_payers (
  bill_id uuid primary key references public.bills (id) on delete cascade,
  apartment_id uuid not null,
  block_id uuid not null,
  flat_id uuid not null,
  billing_month date not null,
  payer text not null default 'owner',
  tenancy_id uuid,
  owner_name text not null,
  tenant_name text,
  created_at timestamptz not null default now(),
  constraint bill_payers_block_fk foreign key (apartment_id, block_id)
    references public.blocks (apartment_id, id) on delete restrict,
  constraint bill_payers_flat_fk foreign key (block_id, flat_id)
    references public.flats (block_id, id) on delete restrict,
  constraint bill_payers_tenancy_fk foreign key (tenancy_id, flat_id)
    references public.tenancies (id, flat_id) on delete restrict,
  constraint bill_payers_payer_check check (payer in ('owner', 'tenant', 'split')),
  constraint bill_payers_owner_name_check check (char_length(owner_name) between 1 and 100),
  constraint bill_payers_tenant_name_check
    check (tenant_name is null or char_length(tenant_name) between 1 and 100),
  constraint bill_payers_tenant_set check ((tenancy_id is null) = (tenant_name is null)),
  constraint bill_payers_needs_tenancy check (payer = 'owner' or tenancy_id is not null)
);
create index bill_payers_tenancy_idx on public.bill_payers (tenancy_id) where tenancy_id is not null;
create index bill_payers_block_month_idx on public.bill_payers (block_id, billing_month);
create index bill_payers_flat_idx on public.bill_payers (flat_id);

-- Existing bills belong to the owner. The current owner name is the best record available. This runs
-- before the triggers below, so closed months can be filled and no audit rows are invented.
insert into public.bill_payers
  (bill_id, apartment_id, block_id, flat_id, billing_month, payer, owner_name)
select b.id, b.apartment_id, b.block_id, b.flat_id, b.billing_month, 'owner', f.owner_name
  from public.bills b join public.flats f on f.id = b.flat_id;

create trigger bill_payers_guard_closed_month before insert or update or delete on public.bill_payers
  for each row execute function public.billing_guard_closed_month();
create trigger bill_payers_audit after insert or update or delete on public.bill_payers
  for each row execute function public.audit_row_change('bill_id');

-- Regenerating a bill is an update, so this runs once per bill and the payer is kept.
create function public.record_bill_payer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.bill_payers
    (bill_id, apartment_id, block_id, flat_id, billing_month, payer, tenancy_id, owner_name, tenant_name)
  select new.id, new.apartment_id, new.block_id, new.flat_id, new.billing_month,
         coalesce(t.payer_setting, 'owner'), t.id, f.owner_name, t.tenant_name
    from public.flats f
    left join public.tenancies t on t.flat_id = f.id and t.ended_at is null
   where f.id = new.flat_id;
  return null;
end;
$$;

create trigger bills_record_payer after insert on public.bills
  for each row execute function public.record_bill_payer();

alter table public.bill_payers enable row level security;
revoke all on table public.bill_payers from public, anon, authenticated;
grant select on table public.bill_payers to authenticated;
grant all on table public.bill_payers to service_role;

-- Same readers as bills, plus the tenant of the bill's own tenancy. The table holds no amounts.
create policy bill_payers_select on public.bill_payers
  for select to authenticated
  using ((select public.can_block_task(block_id, 'bills'))
         or (select public.secretary_can(block_id, 'payments'))
         or (select public.is_flat_owner(flat_id))
         or (tenancy_id is not null and (select public.is_my_tenancy(tenancy_id))));

-- Admins may correct the payer of an open bill until a payment is waiting or verified (FR-014).
create function public.change_bill_payer(p_bill_id uuid, p_payer text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_bill public.bills;
  v_row public.bill_payers;
begin
  select * into v_bill from public.bills b where b.id = p_bill_id for update;
  if v_bill.id is null or not public.is_block_admin(v_bill.block_id) then
    perform public.raise_not_allowed();
  end if;
  if public.month_is_closed(v_bill.block_id, v_bill.billing_month) then
    perform public.raise_app_error('MONTH_CLOSED');
  end if;
  if exists (select 1 from public.payments p
              where p.bill_id = p_bill_id and p.status in ('waiting', 'verified')) then
    perform public.raise_app_error('PAYER_LOCKED');
  end if;
  select * into v_row from public.bill_payers x where x.bill_id = p_bill_id for update;
  if p_payer is null or p_payer not in ('owner', 'tenant', 'split')
     or (p_payer <> 'owner' and v_row.tenancy_id is null) then
    perform public.raise_app_error('INVALID_PAYER');
  end if;
  if p_payer <> 'owner' and not exists (
       select 1 from public.tenancies t where t.id = v_row.tenancy_id and t.ended_at is null) then
    perform public.raise_app_error('TENANCY_ENDED');
  end if;
  update public.bill_payers set payer = p_payer where bill_id = p_bill_id and payer <> p_payer;
end;
$$;

revoke all on function public.record_bill_payer() from public, anon, authenticated;
revoke all on function public.change_bill_payer(uuid, text) from public, anon;
grant execute on function public.change_bill_payer(uuid, text) to authenticated;
