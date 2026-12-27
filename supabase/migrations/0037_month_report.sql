-- 0037_month_report (008 US5): one row per month for a range, from the same summary as the dashboard
-- (closed months from their snapshot), plus whether the apartment may export (paid plan, research R7).

create or replace function public.block_month_report(p_block_id uuid, p_from_month date, p_to_month date)
returns table (
  month date, billed_paise bigint, collected_paise bigint, pending_paise bigint, spent_paise bigint,
  tanker_count bigint, avg_rate_paise bigint, cost_per_kl_paise bigint,
  opening_paise bigint, closing_paise bigint, is_closed boolean, can_export boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_apartment uuid := public.require_block_admin(p_block_id);
  v_from date;
  v_to date;
  v_paid boolean;
  v_m date;
  v_s jsonb;
begin
  if p_from_month is null or p_to_month is null then
    perform public.raise_app_error('INVALID_MONTH');
  end if;
  v_from := date_trunc('month', p_from_month)::date;
  v_to := date_trunc('month', p_to_month)::date;
  if v_from > v_to or v_to >= (v_from + interval '60 months')::date then
    perform public.raise_app_error('INVALID_MONTH');
  end if;
  select a.plan = 'paid' into v_paid from public.apartments a where a.id = v_apartment;

  v_m := v_from;
  while v_m <= v_to loop
    v_s := public.month_summary_any(p_block_id, v_m);
    month := v_m;
    billed_paise := (v_s ->> 'billed_paise')::bigint;
    collected_paise := (v_s ->> 'collected_paise')::bigint;
    pending_paise := (v_s ->> 'pending_paise')::bigint;
    spent_paise := (v_s ->> 'spent_paise')::bigint;
    tanker_count := (v_s ->> 'tanker_count')::bigint;
    avg_rate_paise := (v_s ->> 'avg_rate_paise')::bigint;
    cost_per_kl_paise := (v_s ->> 'cost_per_kl_paise')::bigint;
    opening_paise := (v_s ->> 'opening_paise')::bigint;
    closing_paise := (v_s ->> 'closing_paise')::bigint;
    is_closed := (v_s ->> 'is_closed')::boolean;
    can_export := coalesce(v_paid, false);
    return next;
    v_m := (v_m + interval '1 month')::date;
  end loop;
end;
$$;

revoke execute on function public.block_month_report(uuid, date, date) from public, anon;
grant execute on function public.block_month_report(uuid, date, date) to authenticated;
