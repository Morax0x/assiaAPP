-- =====================================================================
-- 0029: accounts held outside the office (e.g. the manager's account) + clearer period report
--  * An "external" account records money that was received but is NOT in the office cash / card.
--    It never counts in the office cash or bank totals, nor in the report's "net cash".
--  * period_report now returns per-account movement (opening → in → out → closing) and the
--    office net cash, so the report always agrees with the treasury balances.
--  * report_entries(...) returns the movements behind any report figure (tap-to-see-details).
-- =====================================================================

alter table accounts add column if not exists is_external boolean not null default false;

-- accounts offered when recording a payment: now also tells which are external
drop function if exists payable_accounts();
create or replace function payable_accounts()
returns table(id uuid, name text, kind account_kind, is_external boolean)
language sql stable security definer set search_path = public as $$
  select a.id, a.name, a.kind, a.is_external from accounts a
  where a.is_active and is_member()
  order by a.is_external, a.kind, a.name
$$;
grant execute on function payable_accounts() to authenticated;
revoke execute on function payable_accounts() from anon;

-- home-page totals: office accounts only
create or replace function dashboard_stats()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb; can_bal boolean := has_perm('treasury.view');
begin
  if not is_member() then raise exception 'forbidden'; end if;
  select jsonb_build_object(
    'cash_balance', case when can_bal then (select coalesce(sum(b.balance),0) from account_balances_all b join accounts a on a.id=b.account_id where b.kind='cash' and not a.is_external) end,
    'bank_balance', case when can_bal then (select coalesce(sum(b.balance),0) from account_balances_all b join accounts a on a.id=b.account_id where b.kind='bank' and not a.is_external) end,
    'in_progress',  (select count(*) from transactions where deleted_at is null and status in ('new','in_progress','awaiting_docs')),
    'completed_month', (select count(*) from transactions where deleted_at is null and status='completed'
                        and completed_at >= date_trunc('month', now())),
    'urgent_docs', (select count(*) from document_alerts_all where bucket in ('expired','critical'))
  ) into r;
  return r;
end $$;

-- ---------- Period report ---------------------------------------------
create or replace function period_report(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not has_perm('reports.view') then raise exception 'forbidden'; end if;
  with led as (
    select l.*, a.is_external, a.kind as acc_kind
    from ledger_entries l join accounts a on a.id = l.account_id
    where l.voided_at is null
  ),
  per as (select * from led where occurred_at::date between p_from and p_to),
  acc as (
    select a.id, a.name, a.kind, a.is_external, a.opening_balance
           + coalesce((select sum(case when l.direction='in' then l.amount else -l.amount end) from led l where l.account_id=a.id and l.occurred_at::date < p_from),0) as opening,
      coalesce((select sum(l.amount) from per l where l.account_id=a.id and l.direction='in'  and l.kind not in ('transfer','adjustment')),0) as money_in,
      coalesce((select sum(l.amount) from per l where l.account_id=a.id and l.direction='out' and l.kind not in ('transfer','adjustment')),0) as money_out,
      coalesce((select sum(case when l.direction='in' then l.amount else -l.amount end) from per l where l.account_id=a.id and l.kind='transfer'),0) as transfers,
      coalesce((select sum(case when l.direction='in' then l.amount else -l.amount end) from per l where l.account_id=a.id and l.kind='adjustment'),0) as adjust
    from accounts a where a.is_active or exists (select 1 from led l where l.account_id=a.id)
  )
  select jsonb_build_object(
    'income',    coalesce((select sum(amount) from per where kind='client_payment'),0),
    'income_external', coalesce((select sum(amount) from per where kind='client_payment' and is_external),0),
    'govt_paid', coalesce((select sum(amount) from per where kind='govt_fee'),0),
    'expenses',  coalesce((select sum(amount) from per where kind='expense'),0),
    'office_in',  coalesce((select sum(money_in)  from acc where not is_external),0),
    'office_out', coalesce((select sum(money_out) from acc where not is_external),0),
    'office_transfers', coalesce((select sum(transfers) from acc where not is_external),0),
    'office_adjust',    coalesce((select sum(adjust) from acc where not is_external),0),
    'office_opening', coalesce((select sum(opening) from acc where not is_external),0),
    'office_closing', coalesce((select sum(opening+money_in-money_out+transfers+adjust) from acc where not is_external),0),
    'office_now', coalesce((select sum(b.balance) from account_balances_all b join accounts a on a.id=b.account_id where not a.is_external and a.is_active),0),
    'accounts', coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'kind',kind,'external',is_external,'opening',opening,'in',money_in,'out',money_out,
                  'transfers',transfers,'adjust',adjust,'closing',opening+money_in-money_out+transfers+adjust) order by is_external, kind, name) from acc),'[]'::jsonb),
    'billed_fees', coalesce((select sum(t.office_fee - t.discount) from transactions t where t.deleted_at is null and t.status <> 'cancelled' and t.created_at::date between p_from and p_to),0),
    'billed_govt', coalesce((select sum(t.govt_fees) from transactions t where t.deleted_at is null and t.status <> 'cancelled' and t.created_at::date between p_from and p_to),0),
    'billed_total', coalesce((select sum(t.total) from transactions t where t.deleted_at is null and t.status <> 'cancelled' and t.created_at::date between p_from and p_to),0),
    'txn_count', (select count(*) from transactions t where t.deleted_at is null and t.created_at::date between p_from and p_to),
    'completed_count', (select count(*) from transactions t where t.deleted_at is null and t.status='completed' and t.completed_at::date between p_from and p_to),
    'expenses_by_category', coalesce((
      select jsonb_agg(jsonb_build_object('name', c.name, 'total', x.total) order by x.total desc)
      from (select l.category_id, sum(l.amount) total from per l where l.kind='expense' group by l.category_id) x
      join expense_categories c on c.id = x.category_id), '[]'::jsonb),
    'by_employee', coalesce((
      select jsonb_agg(jsonb_build_object('name', coalesce(p.full_name,'غير محدد'), 'count', x.cnt, 'fees', x.fees) order by x.fees desc)
      from (select t.assignee_id, count(*) cnt, sum(t.office_fee - t.discount) fees from transactions t
            where t.deleted_at is null and t.status <> 'cancelled' and t.created_at::date between p_from and p_to group by t.assignee_id) x
      left join profiles p on p.id = x.assignee_id), '[]'::jsonb),
    'top_clients', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'total', x.total, 'count', x.cnt) order by x.total desc)
      from (select t.client_id, sum(t.total) total, count(*) cnt from transactions t
            where t.deleted_at is null and t.status <> 'cancelled' and t.created_at::date between p_from and p_to
            group by t.client_id order by sum(t.total) desc limit 5) x
      join clients c on c.id = x.client_id), '[]'::jsonb),
    'by_method', coalesce((
      select jsonb_agg(jsonb_build_object('method', x.method, 'total', x.total))
      from (select l.method, sum(l.amount) total from per l where l.kind='client_payment' group by l.method) x), '[]'::jsonb),
    'aging', (
      select jsonb_build_object(
        'd0_30',  coalesce(sum(s.remaining) filter (where current_date - t.created_at::date <= 30),0),
        'd31_60', coalesce(sum(s.remaining) filter (where current_date - t.created_at::date between 31 and 60),0),
        'd61_90', coalesce(sum(s.remaining) filter (where current_date - t.created_at::date between 61 and 90),0),
        'd90p',   coalesce(sum(s.remaining) filter (where current_date - t.created_at::date > 90),0),
        'total',  coalesce(sum(s.remaining),0))
      from transaction_payment_summary s join transactions t on t.id = s.transaction_id
      where t.status <> 'cancelled' and s.remaining > 0)
  ) into r;
  return r;
end $$;

-- ---------- The movements behind a figure ------------------------------
-- p_view: income | govt | expenses | office (all office-account movements) | external | account (needs p_account)
create or replace function report_entries(p_from date, p_to date, p_view text, p_account uuid default null)
returns table(id uuid, occurred_at timestamptz, kind text, direction text, amount numeric, method text, account_name text, is_external boolean,
              description text, category text, txn_id uuid, txn_ref text, client_id uuid, client_name text, by_name text)
language sql stable security definer set search_path = public as $$
  select l.id, l.occurred_at, l.kind::text, l.direction::text, l.amount, l.method::text, a.name, a.is_external,
         l.description, ec.name, t.id, t.ref_no, c.id, c.name, p.full_name
  from ledger_entries l
  join accounts a on a.id = l.account_id
  left join expense_categories ec on ec.id = l.category_id
  left join transactions t on t.id = l.transaction_id
  left join clients c on c.id = coalesce(l.client_id, t.client_id)
  left join profiles p on p.id = l.created_by
  where has_perm('reports.view') and l.voided_at is null and l.occurred_at::date between p_from and p_to
    and case p_view
      when 'income'   then l.kind = 'client_payment'
      when 'govt'     then l.kind = 'govt_fee'
      when 'expenses' then l.kind = 'expense'
      when 'office'   then not a.is_external
      when 'external' then a.is_external
      when 'account'  then l.account_id = p_account
      else false end
  order by l.occurred_at desc, l.created_at desc
  limit 500
$$;

grant execute on function period_report(date, date), report_entries(date, date, text, uuid) to authenticated;
revoke execute on function report_entries(date, date, text, uuid) from anon;
