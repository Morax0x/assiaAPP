-- Plain transaction numbers (no TRX prefix) that the user can also type by hand, and a hand-picked invoice number.
alter table office_settings add column if not exists next_txn_no int not null default 1001;

create or replace function next_txn_ref() returns text
language plpgsql security definer set search_path = public as $$
declare n int; r text;
begin
  loop
    update office_settings set next_txn_no = next_txn_no + 1 returning next_txn_no - 1 into n;
    r := n::text;
    exit when not exists (select 1 from transactions where ref_no = r);
  end loop;
  return r;
end $$;
alter table transactions alter column ref_no set default next_txn_ref();

-- issue_invoice: optional hand-picked number (must be unused); without it the next automatic number is used
drop function if exists issue_invoice(uuid);
create or replace function issue_invoice(p_txn uuid, p_no int default null) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not has_perm('txn.write') then raise exception 'forbidden'; end if;
  select invoice_no into n from transactions where id = p_txn and deleted_at is null for update;
  if not found then raise exception 'المعاملة غير موجودة'; end if;
  if p_no is not null then
    if p_no < 1 then raise exception 'رقم الفاتورة غير صالح'; end if;
    if exists (select 1 from transactions where invoice_no = p_no and id <> p_txn) then
      raise exception 'رقم الفاتورة % مستخدم في فاتورة أخرى', p_no;
    end if;
    update transactions set invoice_no = p_no, invoice_date = coalesce(invoice_date, current_date) where id = p_txn;
    return p_no;
  end if;
  if n is null then
    loop
      update office_settings set next_invoice_no = next_invoice_no + 1 returning next_invoice_no - 1 into n;
      exit when not exists (select 1 from transactions where invoice_no = n);
    end loop;
    update transactions set invoice_no = n, invoice_date = current_date where id = p_txn;
  end if;
  return n;
end $$;
grant execute on function issue_invoice(uuid, int) to authenticated;
revoke execute on function issue_invoice(uuid, int) from anon;
