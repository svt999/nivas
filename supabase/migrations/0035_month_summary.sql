-- 0035_month_summary (008 US1, US2): every dashboard figure for a block and month, calculated from
-- whole paise / litres, and the running balance. research R1, R2, R8; data-model.md § Month summary.

-- ---------------------------------------------------------------------------
-- Live figures for one month (no balance). Internal: callers check access first.
-- ---------------------------------------------------------------------------
create or replace function public.month_figures(p_block_id uuid, p_month date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_month date := date_trunc('month', p_month)::date;
  v_next date := (date_trunc('month', p_month) + interval '1 month')::date;
  v_t record;
  v_billed bigint;
  v_used bigint;
  v_collected bigint;
  v_pending bigint;
  v_unpaid jsonb;
  v_cats jsonb;
  v_other_spent bigint;
  v_adjust bigint;
  v_diff bigint;
begin
  select * into v_t from public.tanker_month_summary(p_block_id, v_month);

  select coalesce(sum(b.total_paise), 0)::bigint, coalesce(sum(b.litres_used), 0)::bigint
    into v_billed, v_used
    from public.bills b where b.block_id = p_block_id and b.billing_month = v_month;

  select coalesce(sum(p.amount_paise), 0)::bigint into v_collected
    from public.payments p
   where p.block_id = p_block_id and p.status = 'verified' and p.paid_on >= v_month and p.paid_on < v_next;

  select coalesce(sum(s.due_paise), 0)::bigint,
         coalesce(jsonb_agg(jsonb_build_object(
                    'flat_id', f.id, 'flat_number', f.flat_number, 'due_paise', s.due_paise,
                    'status', s.status) order by f.flat_number)
                  filter (where s.due_paise > 0), '[]'::jsonb)
    into v_pending, v_unpaid
    from public.bills b
    join public.flats f on f.id = b.flat_id
    cross join lateral public.bill_payment_state(b.id) s
   where b.block_id = p_block_id and b.billing_month = v_month;

  select coalesce(max(t.month_total_paise), 0)::bigint,
         jsonb_build_array(jsonb_build_object('category', 'tankers', 'total_paise', v_t.total_cost_paise))
           || coalesce(jsonb_agg(jsonb_build_object('category', t.category, 'total_paise', t.total_paise)), '[]'::jsonb)
    into v_other_spent, v_cats
    from public.block_month_spending_totals(p_block_id, v_month) t;

  select coalesce(sum(a.amount_paise), 0)::bigint into v_adjust
    from public.balance_adjustments a where a.block_id = p_block_id and a.entry_month = v_month;

  v_diff := v_t.total_litres - v_used;

  return jsonb_build_object(
    'month', v_month,
    'billed_paise', v_billed,
    'collected_paise', v_collected,
    'pending_paise', v_pending,
    'unpaid_flats', v_unpaid,
    'spent_by_category', v_cats,
    'spent_paise', v_t.total_cost_paise + v_other_spent,
    'tanker_count', v_t.total_tankers,
    'avg_rate_paise', v_t.avg_rate_paise,
    'cost_per_kl_paise', v_t.cost_per_kl_paise,
    'delivered_litres', v_t.total_litres,
    'used_litres', v_used,
    'water_difference_litres', v_diff,
    'water_difference_pct', case when v_t.total_litres > 0
                                 then round(v_diff::numeric * 100 / v_t.total_litres, 1) end,
    'adjustments_paise', v_adjust,
    'net_paise', v_collected - (v_t.total_cost_paise + v_other_spent) + v_adjust);
end;
$$;

revoke execute on function public.month_figures(uuid, date) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Opening balance (research R2): latest closed snapshot before the month (or the starting balance),
-- plus the net of every open month in between. Null before the starting month.
-- ---------------------------------------------------------------------------
create or replace function public.block_opening_balance(p_block_id uuid, p_month date)
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_month date := date_trunc('month', p_month)::date;
  v_start public.block_balance_starts;
  v_base bigint;
  v_from date;
  v_last record;
  v_m date;
begin
  select * into v_start from public.block_balance_starts s where s.block_id = p_block_id;
  if v_start.block_id is null or v_month < v_start.start_month then
    return null;
  end if;

  select c.month, (c.snapshot ->> 'closing_paise')::bigint as closing into v_last
    from public.month_closes c
   where c.block_id = p_block_id and c.month < v_month and c.month >= v_start.start_month
   order by c.month desc limit 1;

  if v_last.month is not null then
    v_base := v_last.closing;
    v_from := (v_last.month + interval '1 month')::date;
  else
    v_base := v_start.opening_paise;
    v_from := v_start.start_month;
  end if;

  v_m := v_from;
  while v_m < v_month loop
    v_base := v_base + (public.month_figures(p_block_id, v_m) ->> 'net_paise')::bigint;
    v_m := (v_m + interval '1 month')::date;
  end loop;
  return v_base;
end;
$$;

revoke execute on function public.block_opening_balance(uuid, date) from public, anon, authenticated;

-- Live summary incl. balance (internal; used by the summary, close and report).
create or replace function public.month_summary_live(p_block_id uuid, p_month date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_fig jsonb := public.month_figures(p_block_id, p_month);
  v_open bigint := public.block_opening_balance(p_block_id, p_month);
begin
  return v_fig || jsonb_build_object(
    'balance_started', v_open is not null,
    'opening_paise', v_open,
    'closing_paise', case when v_open is not null then v_open + (v_fig ->> 'net_paise')::bigint end);
end;
$$;

revoke execute on function public.month_summary_live(uuid, date) from public, anon, authenticated;

-- Closed months return the snapshot saved at closing; open months are live.
create or replace function public.month_summary_any(p_block_id uuid, p_month date)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select c.snapshot || jsonb_build_object(
              'is_closed', true, 'closed_at', c.closed_at,
              'closed_by_email', (select u.email from auth.users u where u.id = c.closed_by))
       from public.month_closes c
      where c.block_id = p_block_id and c.month = date_trunc('month', p_month)::date),
    public.month_summary_live(p_block_id, p_month)
      || jsonb_build_object('is_closed', false, 'closed_at', null, 'closed_by_email', null));
$$;

revoke execute on function public.month_summary_any(uuid, date) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Public entry points
-- ---------------------------------------------------------------------------
create or replace function public.block_month_summary(p_block_id uuid, p_month date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_block_id is null or not public.is_block_admin(p_block_id) then
    perform public.raise_not_allowed();
  end if;
  if p_month is null then
    perform public.raise_app_error('INVALID_MONTH');
  end if;
  return public.month_summary_any(p_block_id, p_month);
end;
$$;

create or replace function public.support_read_block_summary(p_block_id uuid, p_month date)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_apartment uuid;
  v_grant uuid;
begin
  select b.apartment_id into v_apartment from public.blocks b where b.id = p_block_id;
  if v_apartment is null or not public.has_support_access(v_apartment) then
    perform public.raise_not_allowed();
  end if;
  select s.id into v_grant from public.support_access s
   where s.apartment_id = v_apartment and s.revoked_at is null and now() < s.expires_at
   limit 1;
  insert into public.support_access_log (apartment_id, support_access_id, event, actor_id, detail)
  values (v_apartment, v_grant, 'used', auth.uid(),
          jsonb_build_object('read', 'month_summary', 'block_id', p_block_id, 'month', p_month));
  return public.month_summary_any(p_block_id, p_month);
end;
$$;

revoke execute on function public.block_month_summary(uuid, date) from public, anon;
revoke execute on function public.support_read_block_summary(uuid, date) from public, anon;
grant execute on function public.block_month_summary(uuid, date) to authenticated;
grant execute on function public.support_read_block_summary(uuid, date) to authenticated;
