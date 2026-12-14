-- =====================================================================
-- 0033: time series behind the report charts
--  period_series(from, to, bucket) returns one row per day / week / month in the period with
--    * income / govt_paid / expenses  — same definitions as period_report (all accounts, by kind)
--    * office_in / office_out         — real money in / out of the OFFICE cash + card (no transfers, no stock-take adjustments)
--    * closing                        — the office cash + card balance at the end of that bucket
--  so every chart agrees, to the dirham, with the numbers on the report and the treasury.
-- =====================================================================
create or replace function period_series(p_from date, p_to date, p_bucket text default 'day')
returns table(bucket date, income numeric, govt_paid numeric, expenses numeric, office_in numeric, office_out numeric, closing numeric)
language plpgsql stable security definer set search_path = public as $$
declare b text := case when p_bucket in ('day','week','month') then p_bucket else 'day' end;
begin
  if not has_perm('reports.view') then raise exception 'forbidden'; end if;
  if p_to < p_from or p_to - p_from > 1830 then raise exception 'bad range'; end if;
  return query
  with led as (
    select l.kind, l.direction, l.amount, l.occurred_at::date as d, a.is_external, l.account_id
    from ledger_entries l join accounts a on a.id = l.account_id
    where l.voided_at is null
  ),
  open_bal as (
    select coalesce((select sum(a.opening_balance) from accounts a
                      where not a.is_external and (a.is_active or exists (select 1 from ledger_entries x where x.account_id = a.id and x.voided_at is null))), 0)
         + coalesce((select sum(case when direction='in' then amount else -amount end) from led where not is_external and d < p_from), 0) as v
  ),
  per as (select date_trunc(b, d::timestamp)::date as bk, * from led where d between p_from and p_to),
  agg as (
    select bk,
      coalesce(sum(amount) filter (where kind='client_payment'), 0) as income,
      coalesce(sum(amount) filter (where kind='govt_fee'), 0)       as govt_paid,
      coalesce(sum(amount) filter (where kind='expense'), 0)        as expenses,
      coalesce(sum(amount) filter (where not is_external and direction='in'  and kind not in ('transfer','adjustment')), 0) as office_in,
      coalesce(sum(amount) filter (where not is_external and direction='out' and kind not in ('transfer','adjustment')), 0) as office_out,
      coalesce(sum(case when direction='in' then amount else -amount end) filter (where not is_external), 0) as net_move
    from per group by bk
  ),
  buckets as (select g::date as bk from generate_series(date_trunc(b, p_from::timestamp), p_to::timestamp, ('1 ' || b)::interval) g)
  select k.bk, coalesce(a.income,0), coalesce(a.govt_paid,0), coalesce(a.expenses,0), coalesce(a.office_in,0), coalesce(a.office_out,0),
         (select v from open_bal) + sum(coalesce(a.net_move,0)) over (order by k.bk)
  from buckets k left join agg a on a.bk = k.bk
  order by k.bk;
end $$;

grant execute on function period_series(date, date, text) to authenticated;
revoke execute on function period_series(date, date, text) from anon;
