-- 1) An optional ready-made quotation file (PDF or image) attached to a quote.
alter table quotes add column if not exists attachment_path text;
alter table quotes add column if not exists attachment_name text;

-- 2) Editing a payment (e.g. recorded as cash by mistake, it was a card) must work even when the transaction
--    is already fully paid or over-paid: the remaining-balance check now applies only when the amount goes UP.
create or replace function update_client_payment(
  p_id uuid, p_account uuid, p_amount numeric, p_method pay_method, p_note text default null,
  p_occurred_at date default null, p_reference text default null, p_paid_by text default null
) returns void language plpgsql security definer set search_path = public as $$
declare e ledger_entries; rem numeric; d date;
begin
  if not (has_perm('txn.write') or has_perm('treasury.write')) then raise exception 'forbidden'; end if;
  select * into e from ledger_entries where id = p_id and kind = 'client_payment' and voided_at is null for update;
  if not found then raise exception 'الدفعة غير موجودة أو ملغاة'; end if;
  if p_amount <= 0 then raise exception 'المبلغ يجب أن يكون أكبر من صفر'; end if;
  d := coalesce(p_occurred_at, e.occurred_at::date);
  if d > current_date + 1 then raise exception 'تاريخ الدفعة لا يمكن أن يكون في المستقبل'; end if;
  if p_amount > e.amount + 0.005 then
    select s.remaining into rem from transaction_payment_summary s where s.transaction_id = e.transaction_id;
    if p_amount > coalesce(rem, 0) + e.amount + 0.005 then
      raise exception 'المبلغ أكبر من المتبقي على المعاملة (%)', to_char(greatest(coalesce(rem, 0) + e.amount, 0), 'FM999999990.00');
    end if;
  end if;
  update ledger_entries set
    account_id = p_account, amount = p_amount, method = p_method, description = nullif(p_note, ''),
    occurred_at = case when d = e.occurred_at::date then e.occurred_at else d::timestamptz + (now()::time)::interval end,
    reference_no = nullif(p_reference, ''), paid_by = nullif(p_paid_by, '')
  where id = p_id;
end $$;
