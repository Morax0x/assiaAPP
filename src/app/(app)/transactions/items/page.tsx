import { PageHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requirePage } from "@/lib/auth";
import { ItemsTable, type ItemRow } from "./items-table";

export const metadata = { title: "جدول البنود" };

type Raw = {
  id: string; description: string; qty: number; govt_unit: number; fee_unit: number; item_date: string | null;
  transactions: { id: string; ref_no: string; status: string; created_at: string; deleted_at: string | null; clients: { name: string } | null } | null;
};

export default async function ItemsPage() {
  const s = await requirePage();
  const supabase = await createClient();
  const { data } = await supabase.from("transaction_items")
    .select("id,description,qty,govt_unit,fee_unit,item_date,transactions!inner(id,ref_no,status,created_at,deleted_at,clients(name))")
    .limit(10000);
  const canFees = s.perms.has("txn.fees");
  const rows: ItemRow[] = ((data ?? []) as unknown as Raw[])
    .filter((r) => r.transactions && !r.transactions.deleted_at)
    .map((r) => {
      const t = r.transactions!;
      const qty = Number(r.qty);
      return {
        id: r.id, txnId: t.id, ref: t.ref_no, status: t.status, person: t.clients?.name ?? "—", description: r.description, qty,
        govt: canFees ? qty * Number(r.govt_unit) : 0, fee: canFees ? qty * Number(r.fee_unit) : 0,
        date: r.item_date ?? t.created_at.slice(0, 10),
      };
    });
  return (
    <>
      <PageHeader
        title="جدول البنود"
        description="كل بنود المعاملات مع صاحب كل بند وتاريخه، مرتبة حسب الفترة التي تحددها."
        actions={<Button asChild variant="outline"><Link href="/transactions"><ArrowRight /> المعاملات</Link></Button>}
      />
      <ItemsTable rows={rows} canFees={canFees} />
    </>
  );
}
