import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, Banknote, ChevronLeft, CreditCard, Landmark, X } from "lucide-react";
import { Card, CardHeader, Empty, PageHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { createClient } from "@/lib/supabase/server";
import { requirePage } from "@/lib/auth";
import { ExportButton } from "@/components/import-export/export-button";
import { LEDGER_KIND_LABEL, METHOD_LABEL, TXN_STATUS_LABEL } from "@/lib/permissions";
import { cn, fmtDate, money } from "@/lib/utils";
import { RangePicker } from "./range-picker";
import { CashflowChart } from "../dashboard/cashflow-chart";
import { BalanceTrend, Donut, FlowBars } from "@/components/charts/charts";
import { CHART } from "@/components/charts/palette";
import { chartLabel } from "@/components/charts/labels";
import { RankBars } from "@/components/charts/rank-bars";

export const metadata = { title: "التقارير" };

type Acc = { id: string; name: string; kind: string; external: boolean; opening: number; in: number; out: number; transfers: number; adjust: number; closing: number };
type Rep = {
  income: number; income_external: number; govt_paid: number; expenses: number;
  office_in: number; office_out: number; office_transfers: number; office_adjust: number; office_opening: number; office_closing: number; office_now: number;
  accounts: Acc[];
  billed_fees: number; billed_govt: number; billed_total: number; txn_count: number; completed_count: number;
  expenses_by_category: { name: string; total: number }[];
  by_employee: { name: string; count: number; fees: number }[];
  top_clients: { id: string; name: string; total: number; count: number }[];
  by_method: { method: string | null; total: number }[];
  aging: { d0_30: number; d31_60: number; d61_90: number; d90p: number; total: number };
};
type Entry = {
  id: string; occurred_at: string; kind: string; direction: "in" | "out"; amount: number; method: string | null; account_name: string; is_external: boolean;
  description: string | null; category: string | null; txn_id: string | null; txn_ref: string | null; client_id: string | null; client_name: string | null; by_name: string | null;
};

const iso = (d: Date) => d.toISOString().slice(0, 10);
const n = (v: unknown) => Number(v ?? 0);

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; show?: string }> }) {
  await requirePage("reports.view");
  const sp = await searchParams;
  const now = new Date();
  const from = /^\d{4}-\d{2}-\d{2}$/.test(sp.from ?? "") ? sp.from! : iso(new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1)));
  const to = /^\d{4}-\d{2}-\d{2}$/.test(sp.to ?? "") ? sp.to! : iso(now);
  const show = sp.show ?? "";

  const supabase = await createClient();
  // chart granularity follows the length of the period so the picture is never too crowded or too sparse
  const spanDays = Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 86400000));
  const bucket = spanDays <= 45 ? "day" : spanDays <= 200 ? "week" : "month";
  const [{ data }, { data: monthly }, { data: seriesRaw }] = await Promise.all([
    supabase.rpc("period_report", { p_from: from, p_to: to }),
    supabase.rpc("monthly_summary", { p_months: 6 }),
    supabase.rpc("period_series", { p_from: from, p_to: to, p_bucket: bucket }),
  ]);
  const r = (data ?? {}) as Rep;
  const accounts = (r.accounts ?? []).map((a) => ({ ...a, opening: n(a.opening), in: n(a.in), out: n(a.out), transfers: n(a.transfers), adjust: n(a.adjust), closing: n(a.closing) }));
  const office = accounts.filter((a) => !a.external);
  const external = accounts.filter((a) => a.external && (a.in || a.out));

  // movements / invoices behind the figure the user tapped
  const accountId = show.startsWith("account:") ? show.slice(8) : null;
  const ledgerView = accountId ? "account" : ["income", "govt", "expenses", "office", "external"].includes(show) ? show : null;
  let entries: Entry[] = [];
  let txns: { id: string; ref_no: string; client_name: string; title: string; status: string; office_fee: number; discount: number; govt_fees: number; total: number; created_at: string }[] = [];
  if (ledgerView) {
    const res = await supabase.rpc("report_entries", { p_from: from, p_to: to, p_view: ledgerView, p_account: accountId });
    entries = (res.data ?? []) as Entry[];
  } else if (show === "billed") {
    const res = await supabase.from("transactions_list").select("id,ref_no,client_name,title,status,office_fee,discount,govt_fees,total,created_at")
      .neq("status", "cancelled").gte("created_at", `${from}T00:00:00`).lte("created_at", `${to}T23:59:59`).order("created_at", { ascending: false }).limit(500);
    txns = (res.data ?? []) as typeof txns;
  }
  const accName = accountId ? accounts.find((a) => a.id === accountId)?.name : "";
  const TITLES: Record<string, string> = {
    income: "الدفعات المستلمة من العملاء", govt: "الرسوم الحكومية المدفوعة", expenses: "المصاريف التشغيلية",
    office: "كل حركات كاش وبطاقة المكتب", external: "الدفعات المستلمة في حسابات خارج المكتب", billed: "المعاملات المفوترة في الفترة",
  };
  const detailTitle = accountId ? `حركات «${accName}»` : TITLES[show];

  const series = ((monthly ?? []) as { month: string; income: number; govt_paid: number; expenses: number; office_net: number }[]).map((m) => ({
    month: new Intl.DateTimeFormat("ar-AE-u-nu-latn", { month: "short" }).format(new Date(m.month)),
    income: Number(m.income), outgoing: Number(m.govt_paid) + Number(m.expenses), net: Number(m.office_net),
  }));

  const bucketLabel = (d: string) => chartLabel(d, bucket);
  const pts = ((seriesRaw ?? []) as { bucket: string; income: number; govt_paid: number; expenses: number; office_in: number; office_out: number; closing: number }[]).map((p) => ({
    label: bucketLabel(p.bucket), income: n(p.income), govt: n(p.govt_paid), expenses: n(p.expenses), office_in: n(p.office_in), office_out: n(p.office_out), balance: n(p.closing),
  }));
  const hasMoves = pts.some((p) => p.income || p.govt || p.expenses || p.office_in || p.office_out);
  const bucketName = bucket === "day" ? "يومياً" : bucket === "week" ? "أسبوعياً" : "شهرياً";
  const outTotal = n(r.govt_paid) + n(r.expenses);
  const aging = [
    { label: "0 - 30 يوم", value: n(r.aging?.d0_30), color: "var(--color-ok)" },
    { label: "31 - 60 يوم", value: n(r.aging?.d31_60), color: "var(--color-warn)" },
    { label: "61 - 90 يوم", value: n(r.aging?.d61_90), color: "var(--color-orange)" },
    { label: "أكثر من 90 يوم", value: n(r.aging?.d90p), color: "var(--color-bad)" },
  ];

  const base = `from=${from}&to=${to}`;
  const href = (s: string) => `/reports?${base}&show=${encodeURIComponent(s)}#details`;
  const periodNet = n(r.office_closing) - n(r.office_opening);
  const profit = n(r.billed_fees) - n(r.expenses);
  const ICON = { cash: Banknote, bank: CreditCard, other: Landmark } as const;

  return (
    <>
      <PageHeader title="التقارير والأرباح" description="اختر الفترة ثم اضغط على أي رقم لترى الحركات التي كوّنته." actions={<ExportButton type="report" label="تصدير Excel" />} />
      <RangePicker from={from} to={to} />

      {/* 1 — money the office really has */}
      <Section n={1} title="الكاش والرصيد" hint="الرصيد الحقيقي في الصندوق والبطاقة، وكيف تغيّر خلال الفترة المختارة.">
        <div className="mb-3 grid gap-3 sm:grid-cols-2">
          <Card className="p-4">
            <div className="text-[13px] text-ink-2">المتاح الآن (كاش + بطاقة المكتب)</div>
            <div className="mt-2 text-2xl font-bold"><span className="num">{money(r.office_now)}</span></div>
            <div className="mt-1 text-xs text-ink-3">رصيد اليوم، لا يتأثر باختيار الفترة.</div>
          </Card>
          <Link href={href("office")} className="block">
            <Card className="h-full p-4 transition-colors hover:border-navy/40">
              <div className="flex items-center justify-between text-[13px] text-ink-2">صافي حركة الفترة <ChevronLeft className="size-4 text-ink-3" /></div>
              <div className={cn("mt-2 text-2xl font-bold", periodNet < 0 ? "text-bad" : "text-ok")}><span className="num" dir="ltr">{periodNet > 0 ? "+" : ""}{money(periodNet)}</span></div>
              <div className="mt-1 text-xs text-ink-3">الفرق بين رصيد أول الفترة (<span className="num">{money(r.office_opening)}</span>) وآخرها (<span className="num">{money(r.office_closing)}</span>).</div>
            </Card>
          </Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {office.map((a) => {
            const Icon = ICON[a.kind as keyof typeof ICON] ?? Landmark;
            return (
              <Link key={a.id} href={href(`account:${a.id}`)} className="block">
                <Card className={cn("p-4 transition-colors hover:border-navy/40", show === `account:${a.id}` && "border-navy")}>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-sm font-semibold"><Icon className="size-4 text-navy" strokeWidth={1.75} />{a.name}</span>
                    <ChevronLeft className="size-4 text-ink-3" />
                  </div>
                  <dl className="mt-3 space-y-1.5 text-sm">
                    <Row l="رصيد أول الفترة" v={money(a.opening)} />
                    <Row l="دخل" v={`+ ${money(a.in)}`} tone="ok" />
                    <Row l="خرج" v={`− ${money(a.out)}`} tone="bad" />
                    {a.transfers !== 0 && <Row l="تحويلات بين الحسابات" v={`${a.transfers > 0 ? "+" : "−"} ${money(Math.abs(a.transfers))}`} />}
                    {a.adjust !== 0 && <Row l="تسوية جرد" v={`${a.adjust > 0 ? "+" : "−"} ${money(Math.abs(a.adjust))}`} />}
                    <div className="border-t border-line pt-1.5"><Row l="رصيد آخر الفترة" v={money(a.closing)} strong /></div>
                  </dl>
                </Card>
              </Link>
            );
          })}
        </div>
        {external.length > 0 && (
          <Card className="mt-3 border-dashed p-4">
            <div className="mb-2 text-sm font-semibold">حسابات خارج المكتب <span className="font-normal text-ink-3">— غير محسوبة في كاش المكتب</span></div>
            <ul className="divide-y divide-line text-sm">
              {external.map((a) => (
                <li key={a.id}><Link href={href(`account:${a.id}`)} className="flex items-center justify-between py-2 hover:text-navy"><span>{a.name}</span><span className="num">دخل {money(a.in)}</span></Link></li>
              ))}
            </ul>
          </Card>
        )}
      </Section>

      {/* 2 — what came in and went out */}
      <Section n={2} title="الوارد والمصروف" hint="كل ما دخل وخرج في الفترة حسب نوعه.">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tile label="دفعات العملاء" value={money(r.income)} tone="ok" to={href("income")} active={show === "income"} />
          <Tile label="رسوم حكومية مدفوعة" value={money(r.govt_paid)} to={href("govt")} active={show === "govt"} />
          <Tile label="مصاريف تشغيلية" value={money(r.expenses)} to={href("expenses")} active={show === "expenses"} />
          {n(r.income_external) > 0
            ? <Tile label="مستلم خارج المكتب" value={money(r.income_external)} hint="لم يدخل كاش المكتب" to={href("external")} active={show === "external"} />
            : <Tile label="عدد المعاملات" value={String(r.txn_count ?? 0)} hint={`${r.completed_count ?? 0} مكتملة`} to={href("billed")} active={show === "billed"} />}
        </div>
      </Section>

      {/* 3 — office profit */}
      <Section n={3} title="ربح المكتب" hint="الأتعاب هي ربحك، أما الرسوم الحكومية فهي مبالغ تمر عبرك للجهات.">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tile label="أتعاب المعاملات" value={money(r.billed_fees)} hint="بعد الخصم، حسب تاريخ المعاملة" tone="ok" to={href("billed")} active={show === "billed"} />
          <Tile label="الربح بعد المصاريف" value={money(profit)} hint="الأتعاب − المصاريف التشغيلية" tone={profit < 0 ? "bad" : "ok"} strong />
          <Tile label="رسوم حكومية على العملاء" value={money(r.billed_govt)} hint="ضمن إجمالي الفواتير" />
          <Tile label="إجمالي الفواتير" value={money(r.billed_total)} hint={`${r.txn_count ?? 0} معاملة`} to={href("billed")} />
        </div>
      </Section>

      {/* 4 — the picture of the period */}
      <Section n={4} title="الرسوم البيانية" hint={`حركة الفترة المختارة ${bucketName}، وكلها من نفس أرقام التقرير.`}>
        {!hasMoves ? <Card><Empty title="لا توجد حركات في هذه الفترة" hint="اختر فترة أخرى لرؤية الرسوم." /></Card> : (
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="lg:col-span-2">
              <CardHeader title="رصيد الصندوق والبطاقة" action={<span className="text-xs text-ink-3">من <span className="num">{money(r.office_opening, "")}</span> إلى <span className="num">{money(r.office_closing, "")}</span></span>} />
              <div className="px-3 pb-4 md:px-5"><BalanceTrend data={pts.map((p) => ({ label: p.label, balance: p.balance }))} name="رصيد المكتب" /></div>
            </Card>
            <Card className="lg:col-span-2">
              <CardHeader title="الداخل والخارج" action={<span className="text-xs text-ink-3">{bucketName}</span>} />
              <div className="px-3 pb-4 md:px-5">
                <FlowBars data={pts} series={[
                  { key: "income", name: "دفعات العملاء", color: CHART.in, stack: "in" },
                  { key: "govt", name: "رسوم حكومية", color: CHART.navy, stack: "out" },
                  { key: "expenses", name: "مصاريف تشغيلية", color: CHART.orange, stack: "out" },
                ]} />
              </div>
            </Card>
            <Card>
              <CardHeader title="أين ذهب المنصرف؟" action={<span className="text-xs text-ink-3">إجمالي <span className="num">{money(outTotal, "")}</span></span>} />
              {outTotal > 0 ? <Donut centerLabel="المنصرف" data={[{ name: "رسوم حكومية", value: n(r.govt_paid) }, ...(r.expenses_by_category ?? []).map((x) => ({ name: x.name, value: n(x.total) }))]} colors={[CHART.navy, ...CHART.cats.slice(1)]} /> : <Empty title="لا يوجد منصرف في هذه الفترة" />}
            </Card>
            <Card>
              <CardHeader title="من أين دخلت الدفعات؟" action={<span className="text-xs text-ink-3">إجمالي <span className="num">{money(r.income, "")}</span></span>} />
              {n(r.income) > 0 ? <Donut centerLabel="المستلم" data={(r.by_method ?? []).map((x) => ({ name: x.method ? METHOD_LABEL[x.method] ?? x.method : "غير محدد", value: n(x.total) }))} /> : <Empty title="لا توجد دفعات في هذه الفترة" />}
            </Card>
          </div>
        )}
      </Section>

      {show && detailTitle && (
        <Card id="details" className="mb-5 scroll-mt-20 border-navy/30">
          <CardHeader title={detailTitle} action={<Link href={`/reports?${base}`} className="flex items-center gap-1 rounded-ctl px-2 py-1 text-sm text-ink-3 hover:bg-mute-soft"><X className="size-4" /> إغلاق</Link>} />
          {show === "billed" ? (
            txns.length === 0 ? <Empty title="لا توجد معاملات في هذه الفترة" /> : (
              <>
                <ul className="divide-y divide-line text-sm">
                  {txns.map((t) => (
                    <li key={t.id}>
                      <Link href={`/transactions/${t.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-bg">
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-semibold" dir="auto">{t.client_name}</div>
                          <div className="truncate text-xs text-ink-3" dir="auto"><span className="num">{t.ref_no}</span> · {t.title} · <span className="num">{fmtDate(t.created_at)}</span></div>
                        </div>
                        <Badge tone="mute">{TXN_STATUS_LABEL[t.status]}</Badge>
                        <div className="text-end"><div className="font-semibold num">{money(t.total)}</div><div className="text-xs text-ok num">أتعاب {money(n(t.office_fee) - n(t.discount))}</div></div>
                      </Link>
                    </li>
                  ))}
                </ul>
                {txns.length >= 500 && <p className="px-4 py-2 text-xs text-ink-3">يُعرض أول 500 معاملة فقط.</p>}
              </>
            )
          ) : entries.length === 0 ? <Empty title="لا توجد حركات في هذه الفترة" /> : (
            <>
              <ul className="divide-y divide-line text-sm">
                {entries.map((e) => {
                  const isIn = e.direction === "in";
                  const label = e.kind === "expense" ? e.category ?? "مصروف" : LEDGER_KIND_LABEL[e.kind] ?? e.kind;
                  const who = e.client_name;
                  return (
                    <li key={e.id} className="flex items-center gap-3 px-4 py-3">
                      <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full", e.kind === "transfer" || e.kind === "adjustment" ? "bg-navy-soft text-navy" : isIn ? "bg-ok-soft text-ok" : "bg-bad-soft text-bad")}>
                        {isIn ? <ArrowDownLeft className="size-4" strokeWidth={1.75} /> : <ArrowUpRight className="size-4" strokeWidth={1.75} />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 font-semibold">
                          {label}
                          {who && <span className="font-normal text-ink-2" dir="auto">— {who}</span>}
                          {e.is_external && <Badge tone="warn">خارج المكتب</Badge>}
                        </div>
                        <div className="truncate text-xs text-ink-3">
                          {e.account_name} · <span className="num">{fmtDate(e.occurred_at)}</span>
                          {e.method && <> · {METHOD_LABEL[e.method] ?? e.method}</>}
                          {e.txn_id && <> · <Link href={`/transactions/${e.txn_id}`} className="text-navy hover:underline num">{e.txn_ref}</Link></>}
                          {e.by_name && <> · سجّلها {e.by_name}</>}
                          {e.description && <> · {e.description}</>}
                        </div>
                      </div>
                      <span className={cn("shrink-0 font-semibold num", e.kind === "transfer" ? "" : isIn ? "text-ok" : "text-bad")} dir="ltr">{isIn ? "+" : "−"}{money(e.amount)}</span>
                    </li>
                  );
                })}
              </ul>
              {entries.length >= 500 && <p className="px-4 py-2 text-xs text-ink-3">يُعرض آخر 500 حركة فقط، ضيّق الفترة لرؤية الباقي.</p>}
            </>
          )}
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="أداء الموظفين" action={<span className="text-xs text-ink-3">أتعاب مفوترة</span>} />
          {(r.by_employee ?? []).some((x) => n(x.fees) > 0)
            ? <RankBars items={(r.by_employee ?? []).map((x) => ({ label: x.name, sub: `${x.count} معاملة`, value: n(x.fees) }))} />
            : <Empty title="لا توجد بيانات" />}
        </Card>
        <Card>
          <CardHeader title="أعلى العملاء" action={<span className="text-xs text-ink-3">حسب إجمالي الفواتير</span>} />
          {(r.top_clients ?? []).length
            ? <RankBars color="var(--color-orange)" items={r.top_clients.map((c) => ({ label: c.name, sub: `${c.count} معاملة`, value: n(c.total), href: `/clients/${c.id}` }))} />
            : <Empty title="لا توجد بيانات" />}
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="المبالغ المستحقة على العملاء حسب عمرها" action={<Link href="/receivables" className="text-sm text-navy hover:underline">عرض التفاصيل</Link>} />
          {n(r.aging?.total) > 0 ? (
            <>
              <div className="mx-5 mb-4 flex h-3 overflow-hidden rounded-full bg-mute-soft" role="img" aria-label="توزيع المستحقات حسب العمر">
                {aging.filter((a) => a.value > 0).map((a) => <div key={a.label} style={{ width: `${(a.value / n(r.aging?.total)) * 100}%`, background: a.color }} title={`${a.label}: ${money(a.value)}`} />)}
              </div>
              <RankBars items={aging} />
            </>
          ) : <Empty title="لا توجد مبالغ مستحقة" hint="كل المعاملات مسدّدة." />}
          <div className="border-t border-line px-4 py-2.5 text-sm text-ink-2">الإجمالي المستحق حالياً: <b className={cn("num", n(r.aging?.total) > 0 && "text-bad")}>{money(r.aging?.total)}</b></div>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="الوارد والمنصرف وصافي الأتعاب" action={<span className="text-xs text-ink-3">آخر 6 أشهر</span>} />
          <div className="px-3 pb-4 md:px-5">{series.length ? <CashflowChart data={series} /> : <Empty title="لا توجد حركات" />}</div>
        </Card>
      </div>
    </>
  );
}

function Section({ n: num, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="mb-6">
      <div className="mb-2.5 flex items-start gap-2.5">
        <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-navy text-xs font-bold text-white">{num}</span>
        <div><h2 className="text-base font-semibold">{title}</h2>{hint && <p className="text-xs text-ink-3">{hint}</p>}</div>
      </div>
      {children}
    </section>
  );
}

function Row({ l, v, tone, strong }: { l: string; v: string; tone?: "ok" | "bad"; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <dt className={cn("text-ink-2", strong && "font-semibold text-ink")}>{l}</dt>
      <dd dir="ltr" className={cn("num", strong && "text-base font-bold", tone === "ok" && "text-ok", tone === "bad" && "text-bad")}>{v}</dd>
    </div>
  );
}

function Tile({ label, value, hint, tone, strong, to, active }: { label: string; value: string; hint?: string; tone?: "ok" | "bad"; strong?: boolean; to?: string; active?: boolean }) {
  const body = (
    <Card className={cn("h-full p-4 transition-colors", to && "hover:border-navy/40", active && "border-navy")}>
      <div className="flex items-center justify-between text-[13px] text-ink-2">{label}{to && <ChevronLeft className="size-4 text-ink-3" />}</div>
      <div className={cn("mt-2 whitespace-nowrap text-[17px] sm:text-xl", strong ? "font-bold" : "font-semibold", tone === "bad" ? "text-bad" : tone === "ok" ? "text-ok" : "")}><span className="num">{value}</span></div>
      {hint && <div className="mt-1 text-xs text-ink-3">{hint}</div>}
    </Card>
  );
  return to ? <Link href={to} scroll={false} className="block">{body}</Link> : body;
}

