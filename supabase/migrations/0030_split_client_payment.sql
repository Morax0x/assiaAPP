-- =====================================================================
-- 0030: one payment can cover several transactions of the same client.
-- The part that fits goes on the chosen transaction; the rest is spread over the
-- client's other unpaid transactions, oldest first. Nothing is saved if the amount
-- is more than everything the client owes.
-- =====================================================================
create or replace function record_client_payment_split(
  p_txn uuid, p_account uuid, p_amount numeric, p_method pay_method, p_note text default null,
  p_occurred_at date default null, p_reference text default null, p_receipt text default null, p_paid_by text default null
) returns integer language plpgsql security definer set search_path = public as $$
declare cid uuid; st txn_status; rest numeric := p_amount; r record; take numeric; n int := 0; owed numeric;
begin
  if not (has_perm('txn.write') or has_perm('treasury.write')) then raise exception 'forbidden'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'المبلغ يجب أن يكون أكبر من صفر'; end if;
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
    owed := p_amount - rest;
    raise exception 'المبلغ أكبر من مجموع المتبقي على كل معاملات هذا العميل (%)', to_char(owed, 'FM999999990.00');
  end if;
  return n;
end $$;
