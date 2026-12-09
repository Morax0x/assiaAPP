-- =====================================================================
-- 0031: a payment bigger than everything the client owes is no longer refused.
-- The part that fits is spread over the client's unpaid transactions (as in 0030);
-- what is left over is kept on the chosen transaction as an advance (the balance of
-- that transaction goes below zero = money the client paid in advance).
-- =====================================================================
create or replace function record_client_payment_split(
  p_txn uuid, p_account uuid, p_amount numeric, p_method pay_method, p_note text default null,
  p_occurred_at date default null, p_reference text default null, p_receipt text default null, p_paid_by text default null
) returns integer language plpgsql security definer set search_path = public as $$
declare cid uuid; st txn_status; rest numeric := p_amount; r record; take numeric; n int := 0;
        d date := coalesce(p_occurred_at, current_date);
begin
  if not (has_perm('txn.write') or has_perm('treasury.write')) then raise exception 'forbidden'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'المبلغ يجب أن يكون أكبر من صفر'; end if;
  if d > current_date + 1 then raise exception 'تاريخ الدفعة لا يمكن أن يكون في المستقبل'; end if;
  if p_receipt is not null and p_receipt <> '' and p_receipt not like 'receipts/%' then raise exception 'مسار الإيصال غير صالح'; end if;
  select client_id, status into cid, st from transactions where id = p_txn and deleted_at is null;
  if cid is null then raise exception 'المعاملة غير موجودة'; end if;
  if st = 'cancelled' then raise exception 'لا يمكن تسجيل دفعة على معاملة ملغاة'; end if;

  for r in
    select t.id, s.remaining
      from transactions t join transaction_payment_summary s on s.transaction_id = t.id
     where t.client_id = cid and t.deleted_at is null and t.status <> 'cancelled' and s.remaining > 0.005
     order by (t.id = p_txn) desc, t.created_at, t.id
  loop
    exit when rest <= 0.005;
    take := least(rest, r.remaining);
    perform record_client_payment(
      r.id, p_account, take, p_method,
      case when r.id = p_txn then p_note else coalesce(nullif(p_note, '') || ' — ', '') || 'جزء من دفعة موزعة على عدة معاملات' end,
      p_occurred_at, p_reference, p_receipt, p_paid_by);
    rest := rest - take; n := n + 1;
  end loop;

  if rest > 0.005 then
    insert into ledger_entries(account_id,direction,kind,amount,method,transaction_id,client_id,description,
                               occurred_at,reference_no,receipt_path,paid_by,created_by)
    values (p_account,'in','client_payment',rest,p_method,p_txn,cid,
            coalesce(nullif(p_note, '') || ' — ', '') || 'مبلغ زائد عن المستحق (رصيد مقدم للعميل)',
            d::timestamptz + (now()::time)::interval, nullif(p_reference,''), nullif(p_receipt,''), nullif(p_paid_by,''), auth.uid());
    n := n + 1;
  end if;
  return n;
end $$;
