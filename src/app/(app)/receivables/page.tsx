import Link from "next/link";
import { Card, Empty, PageHeader } from "@/components/ui/card";
import { Badge, STATUS_TONE } from "@/components/ui/badge";
import { ExportButton } from "@/components/import-export/export-button";
import { createClient } from "@/lib/supabase/server";
import { requirePage } from "@/lib/auth";
import { PAY_STATUS_LABEL } from "@/lib/permissions";
import { fmtDate, money } from "@/lib/utils";
import { ownerName } from "@/lib/owner";

export const metadata = { title: "المستحقات" };

export default async function ReceivablesPage() {
  await requirePage("receivables.view");
  const supabase = await createClient();
  const [{ data: rows }, { data: cl }] = await Promise.all([
    supabase.from("transactions_list").select("*").neq("status", "cancelled").gt("remaining", 0).order("created_at"),
    supabase.from("clients").select("id,name,parent_id"),
  ]);
  const ids = (rows ?? []).map((r) => r.id as string);
  const { data: tdocs } = ids.length
    ? await supabase.from("documents").select("transaction_id,folder,created_at").in("transaction_id", ids).is("deleted_at", null).not("folder", "is", null).order("created_at")
    : { data: [] as { transaction_id: string; folder: string | null }[] };
  // the folder the transaction's own documents sit in = whose transaction it really is
  const folderOfTxn = new Map<string, string>();
  (tdocs ?? []).forEach((d) => { const n = ownerName(d.folder as string | null, ""); if (n && !folderOfTxn.has(d.transaction_id as string)) folderOfTxn.set(d.transaction_id as string, n); });
  // renewal transactions: the folder of the document being renewed
  const { data: rn } = ids.length ? await supabase.from("transactions").select("id,renewal_of_document").in("id", ids).not("renewal_of_document", "is", null) : { data: [] as { id: string; renewal_of_document: string }[] };
  const rdocIds = (rn ?? []).map((r) => r.renewal_of_document as string);
  const { data: rdocs } = rdocIds.length ? await supabase.from("documents").select("id,folder").in("id", rdocIds) : { data: [] as { id: string; folder: string | null }[] };
  const rfolder = new Map((rdocs ?? []).map((d) => [d.id as string, ownerName(d.folder as string | null, "")]));
  (rn ?? []).forEach((r) => { const n = rfolder.get(r.renewal_of_document as string); if (n) folderOfTxn.set(r.id as string, n); });
  const cname = new Map((cl ?? []).map((c) => [c.id as string, c.name as string]));
  const parentOf = new Map((cl ?? []).map((c) => [c.id as string, (c.parent_id ?? null) as string | null]));
  type TL = { id: string; ref_no: string; title: string; created_at: string; payment_status: string; remaining: number; client_id: string; client_name: string };
  const groups = new Map<string, { name: string; hint: string; id: string; key: string; total: number; items: TL[] }>();
  ((rows ?? []) as TL[]).forEach((r) => {
    const pid = parentOf.get(r.client_id);
    const own = folderOfTxn.get(r.id);
    const base = pid && cname.get(pid) ? `${r.client_name} — موظف في ${cname.get(pid)}` : r.client_name;
    const key = `${r.client_id}|${own ?? ""}`;
    const g = groups.get(key) ?? { name: own ?? base, hint: own && own !== r.client_name ? base : "", id: r.client_id, key, total: 0, items: [] };
    g.total += Number(r.remaining);
    g.items.push(r);
    groups.set(key, g);
  });
  const list = [...groups.values()].sort((a, b) => b.total - a.total);
  const grand = list.reduce((a, g) => a + g.total, 0);

  return (
    <>
      <PageHeader title="المبالغ المتبقية على العملاء" description="كل معاملة لم يدفع العميل ثمنها بالكامل، مرتبة حسب العميل. اضغط «تذكير» لإرسال رسالة واتساب جاهزة." actions={<ExportButton type="receivables" label="تصدير Excel" />} />
      <Card className="mb-4 p-4">
        <div className="text-xs text-ink-3">إجمالي المستحق لدى العملاء</div>
        <div className={`mt-1 text-2xl font-semibold ${grand > 0 ? "text-bad" : "text-ok"}`}><span className="num">{money(grand)}</span></div>
        <div className="mt-1 text-xs text-ink-3">{list.length} ملف · {rows?.length ?? 0} معاملة</div>
      </Card>
      {list.length === 0 ? (
        <Card><Empty title="لا توجد مستحقات" hint="كل المعاملات مسددة بالكامل" /></Card>
      ) : (
        <div className="space-y-3">
          {list.map((g) => {
            return (
              <Card key={g.key}>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
                  <Link href={`/clients/${g.id}`} className="text-sm font-semibold hover:text-navy">{g.name}{g.hint && <span className="ms-2 text-xs font-normal text-ink-3">· {g.hint}</span>}</Link>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-bad num">{money(g.total)}</span>
                  </div>
                </div>
                <ul className="divide-y divide-line">
                  {g.items.map((t) => (
                    <li key={t.id}>
                      <Link href={`/transactions/${t.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm hover:bg-bg">
                        <span className="min-w-0 flex-1 truncate">{t.title} <span className="text-xs text-ink-3 num">· {t.ref_no} · {fmtDate(t.created_at)}</span></span>
                        <Badge tone={STATUS_TONE[t.payment_status]}>{PAY_STATUS_LABEL[t.payment_status]}</Badge>
                        <span className="w-28 text-end num">{money(t.remaining)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
