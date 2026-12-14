import Link from "next/link";
import { Banknote, CreditCard, Landmark } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, PageHeader } from "@/components/ui/card";
import { ReconChart } from "@/components/charts/charts";
import { chartLabel } from "@/components/charts/labels";
import { createClient } from "@/lib/supabase/server";
import { requirePage } from "@/lib/auth";
import { BalancesDialog, ExpenseDialog, ReconcileDialog, TransferDialog } from "@/components/treasury/treasury-dialogs";
import { LedgerList, type LedgerRow } from "./ledger-list";
import { ExportButton } from "@/components/import-export/export-button";
import { fmtDateTime, money } from "@/lib/utils";

export const metadata = { title: "الخزينة" };

export default async function TreasuryPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const s = await requirePage("treasury.view");
  const { new: neu } = await searchParams;
  const supabase = await createClient();
  const [{ data: bal }, { data: extAcc }, { data: cats }, { data: entries }, { data: recs }] = await Promise.all([
    supabase.from("account_balances").select("*").order("kind"),
    supabase.from("accounts").select("id,is_external"),
    supabase.from("expense_categories").select("id,name").eq("is_active", true).order("name"),
    supabase.from("ledger_entries")
      .select("id,account_id,category_id,direction,kind,amount,method,occurred_at,description,receipt_path,voided_at,reference_no,paid_by,dashboard_hidden,accounts(name),expense_categories(name),transactions(id,ref_no,title),clients(id,name),profiles(full_name)")
      .order("occurred_at", { ascending: false }).limit(500),
    supabase.from("reconciliations").select("id,system_balance,actual_balance,difference,reconciled_at,note,accounts(name),profiles(full_name)").order("reconciled_at", { ascending: false }).limit(30),
  ]);
  // before the "hidden" column exists (older database) load the list without it
  let entryRows = entries;
  if (!entryRows) {
    entryRows = (await supabase.from("ledger_entries")
      .select("id,account_id,category_id,direction,kind,amount,method,occurred_at,description,receipt_path,voided_at,reference_no,paid_by,accounts(name),expense_categories(name),transactions(id,ref_no,title),clients(id,name),profiles(full_name)")
      .order("occurred_at", { ascending: false }).limit(500)).data as typeof entries;
  }
  const accounts = (bal ?? []).map((b) => ({ id: b.account_id as string, name: b.name as string, kind: b.kind as string, balance: Number(b.balance), external: !!(extAcc ?? []).find((x) => x.id === b.account_id)?.is_external }));
  const canWrite = s.perms.has("treasury.write");
  // stock-take history, oldest first, for the chart and the summary tiles
  const reconPts = [...(recs ?? [])].reverse().map((r) => {
    const x = r as unknown as { accounts: { name: string } | null };
    return { label: chartLabel(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dubai" }).format(new Date(r.reconciled_at)), "day"), difference: Number(r.difference), account: x.accounts?.name ?? "", system: Number(r.system_balance), actual: Number(r.actual_balance) };
  });
  const matched = reconPts.filter((p) => p.difference === 0).length;
  const shortage = reconPts.filter((p) => p.difference < 0).reduce((a, p) => a + p.difference, 0);
  const surplus = reconPts.filter((p) => p.difference > 0).reduce((a, p) => a + p.difference, 0);
  const ICON = { cash: Banknote, bank: CreditCard, other: Landmark } as const;

  return (
    <>
      <PageHeader
        title="الصندوق والبطاقة"
        description="رصيد الكاش والبطاقة وكل الحركات. الأرصدة تُحسب تلقائياً من الدفعات والمصاريف."
        actions={
          <>
            {canWrite && <ExpenseDialog accounts={accounts} categories={cats ?? []} defaultOpen={neu === "expense"} />}
            {canWrite && accounts.length > 1 && <TransferDialog accounts={accounts} />}
            {canWrite && <BalancesDialog accounts={accounts.filter((a) => !a.external)} />}
            {canWrite && <ReconcileDialog accounts={accounts.filter((a) => !a.external)} />}
            <Button asChild variant="outline"><Link href="/treasury/statement">كشف حساب</Link></Button>
            <ExportButton type="ledger" label="تصدير الحركات" />
          </>
        }
      />
      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {accounts.filter((a) => !a.external).map((a) => {
          const Icon = ICON[a.kind as keyof typeof ICON] ?? Landmark;
          return (
            <Card key={a.id} className="p-4">
              <div className="flex items-center gap-2 text-sm text-ink-2"><Icon className="size-4 text-navy" strokeWidth={1.75} />{a.name}</div>
              <div className={`mt-2 text-2xl font-semibold ${a.balance < 0 ? "text-bad" : ""}`}><span className="num">{money(a.balance)}</span></div>
            </Card>
          );
        })}
      </div>
      {accounts.some((a) => a.external) && (
        <div className="mb-5">
          <div className="mb-2 text-sm font-semibold text-ink-2">حسابات خارج المكتب <span className="font-normal text-ink-3">— لا تدخل في كاش المكتب ولا في التقارير</span></div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {accounts.filter((a) => a.external).map((a) => (
              <Card key={a.id} className="border-dashed p-4">
                <div className="flex items-center gap-2 text-sm text-ink-2"><Landmark className="size-4 text-warn" strokeWidth={1.75} />{a.name}</div>
                <div className="mt-1 text-xs text-ink-3">تُسجَّل فيه الدفعات فقط، دون رصيد</div>
              </Card>
            ))}
          </div>
        </div>
      )}
      <LedgerList isOwner={s.profile.role === "owner"} rows={(entryRows ?? []) as unknown as LedgerRow[]} accounts={accounts.map((a) => ({ id: a.id, name: a.name }))} categories={cats ?? []} canWrite={canWrite} />
      {reconPts.length > 0 && (
        <Card className="mt-5">
          <CardHeader title="دقة الجرد" action={<span className="text-xs text-ink-3">آخر {reconPts.length} عملية جرد</span>} />
          <div className="grid grid-cols-2 gap-3 px-5 pb-3 sm:grid-cols-4">
            <div><div className="text-xs text-ink-3">نسبة المطابقة</div><div className={`mt-1 text-lg font-semibold num ${matched === reconPts.length ? "text-ok" : ""}`}>{Math.round((matched / reconPts.length) * 100)}%</div><div className="text-xs text-ink-3 num">{matched} من {reconPts.length}</div></div>
            <div><div className="text-xs text-ink-3">عجز مجمّع</div><div className={`mt-1 text-lg font-semibold num ${shortage < 0 ? "text-bad" : ""}`} dir="ltr">{money(shortage, "")}</div></div>
            <div><div className="text-xs text-ink-3">زيادة مجمّعة</div><div className={`mt-1 text-lg font-semibold num ${surplus > 0 ? "text-warn" : ""}`} dir="ltr">{surplus > 0 ? "+" : ""}{money(surplus, "")}</div></div>
            <div><div className="text-xs text-ink-3">صافي الفروقات</div><div className="mt-1 text-lg font-semibold num" dir="ltr">{shortage + surplus > 0 ? "+" : ""}{money(shortage + surplus, "")}</div></div>
          </div>
          <div className="px-3 pb-4 md:px-5">
            <ReconChart data={reconPts} />
            <div className="mt-1 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-ink-3">
              <span className="flex items-center gap-1.5"><i className="size-2 rounded-full bg-ok opacity-40" />مطابق</span>
              <span className="flex items-center gap-1.5"><i className="size-2 rounded-full bg-orange" />زيادة عن النظام</span>
              <span className="flex items-center gap-1.5"><i className="size-2 rounded-full bg-bad" />عجز عن النظام</span>
            </div>
          </div>
        </Card>
      )}
      <Card className="mt-5">
        <div className="border-b border-line px-4 py-3 text-base font-semibold">سجل جرد الصندوق</div>
        {!(recs?.length) ? (
          <p className="px-4 py-8 text-center text-sm text-ink-3">لم يُجرَ أي جرد بعد. اضغط «جرد الصندوق» لعدّ الفلوس ومطابقتها مع النظام.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="border-b border-line bg-bg text-xs text-ink-3">
                <tr>
                  <th className="px-3 py-2.5 text-start font-medium">التاريخ</th><th className="px-3 py-2.5 text-start font-medium">الحساب</th>
                  <th className="px-3 py-2.5 text-end font-medium">في النظام</th><th className="px-3 py-2.5 text-end font-medium">الفعلي</th>
                  <th className="px-3 py-2.5 text-end font-medium">الفرق</th><th className="px-3 py-2.5 text-start font-medium">أجراه</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {(recs ?? []).map((r) => {
                  const x = r as unknown as { accounts: { name: string } | null; profiles: { full_name: string } | null };
                  const d = Number(r.difference);
                  return (
                    <tr key={r.id}>
                      <td className="px-3 py-3 num">{fmtDateTime(r.reconciled_at)}</td>
                      <td className="px-3 py-3">{x.accounts?.name}</td>
                      <td className="px-3 py-3 text-end num">{money(r.system_balance, "")}</td>
                      <td className="px-3 py-3 text-end num">{money(r.actual_balance, "")}</td>
                      <td className={`px-3 py-3 text-end font-semibold num ${d === 0 ? "text-ok" : "text-warn"}`}>{d === 0 ? "مطابق" : (d > 0 ? "+" : "") + money(d, "")}</td>
                      <td className="px-3 py-3">{x.profiles?.full_name ?? "—"}{r.note ? <span className="text-ink-3"> · {r.note}</span> : null}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
