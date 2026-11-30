import Link from "next/link";
import { BellRing, FileText, FolderOpen, Landmark, Users, ArrowLeft, Check, Circle, ChevronLeft, Banknote, CircleCheck, CreditCard, FileClock, FilePlus2, Receipt, ScanSearch, Upload, UserPlus, WalletCards } from "lucide-react";
import { Card, CardHeader, Empty } from "@/components/ui/card";
import { Badge, STATUS_TONE } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { requirePage } from "@/lib/auth";
import { BUCKET_LABEL, LEDGER_KIND_LABEL, TXN_STATUS_LABEL } from "@/lib/permissions";
import { daysLabel, fmtDate, fmtDateTime, money } from "@/lib/utils";
import { CashflowChart } from "./cashflow-chart";

export const metadata = { title: "لوحة التحكم" };

type Stats = { cash_balance: number | null; bank_balance: number | null; in_progress: number; completed_month: number; urgent_docs: number };

export default async function DashboardPage() {
  const s = await requirePage();
  const supabase = await createClient();
  const canReports = s.perms.has("reports.view");
  const canTreasury = s.perms.has("treasury.view");

  const soon = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
  const [{ data: stats }, { data: alerts }, { data: recentTxn }, chart, ledger, { data: attention }] = await Promise.all([
    supabase.rpc("dashboard_stats"),
    supabase.from("document_alerts").select("id,client_id,client_name,type_name,title,expiry_date,days_left,bucket").in("bucket", ["expired", "critical", "upcoming"]).order("expiry_date").limit(5),
    supabase.from("transactions_list").select("id,ref_no,title,client_name,status,total,created_at").order("created_at", { ascending: false }).limit(5),
    canReports ? supabase.rpc("monthly_summary", { p_months: 6 }) : Promise.resolve({ data: null }),
    canTreasury
      ? supabase.from("ledger_entries").select("id,direction,kind,amount,occurred_at,description,accounts(name),expense_categories(name)").is("voided_at", null).order("occurred_at", { ascending: false }).limit(5)
      : Promise.resolve({ data: null }),
    supabase.from("transactions_list").select("id,ref_no,title,client_name,status,due_date,remaining")
      .in("status", ["new", "in_progress", "awaiting_docs"]).not("due_date", "is", null).lte("due_date", soon).order("due_date").limit(5),
  ]);
  const st = (stats ?? {}) as Stats;
  const [{ count: clientCount }, { count: txnCount }, { data: owing }, { count: docCount }] = await Promise.all([
    supabase.from("clients").select("id", { count: "exact", head: true }).is("deleted_at", null),
    supabase.from("transactions").select("id", { count: "exact", head: true }).is("deleted_at", null),
    supabase.from("transactions_list").select("remaining").neq("status", "cancelled").gt("remaining", 0),
    supabase.from("documents").select("id", { count: "exact", head: true }).is("deleted_at", null).eq("is_current", true),
  ]);
  const todayIso = new Date().toISOString().slice(0, 10);
  const { count: todayCount } = await supabase.from("transactions").select("id", { count: "exact", head: true }).is("deleted_at", null).gte("created_at", todayIso);
  const owedTotal = (owing ?? []).reduce((a, r) => a + Number(r.remaining), 0);
  const todo: { text: string; href: string; tone: "bad" | "warn" | "navy" }[] = [];
  if (Number(st.urgent_docs) > 0) todo.push({ text: `${st.urgent_docs} مستند منتهٍ أو على وشك الانتهاء ويحتاج تجديداً`, href: "/alerts", tone: "bad" });
  if ((attention?.length ?? 0) > 0) todo.push({ text: `${attention!.length} معاملة متأخرة أو موعد تسليمها قريب`, href: "/transactions", tone: "warn" });
  if (owedTotal > 0) todo.push({ text: `على العملاء مبلغ متبقٍ ${money(owedTotal)} (${owing!.length} معاملة)`, href: "/receivables", tone: "navy" });
  const canStart = s.perms.has("clients.write") || s.perms.has("txn.write");
  const steps = [
    { done: (clientCount ?? 0) > 0, text: "أضف أول عميل", href: "/clients/new", show: s.perms.has("clients.write") },
    { done: (txnCount ?? 0) > 0, text: "أنشئ أول معاملة", href: "/transactions/new", show: s.perms.has("txn.write") },
    { done: false, text: "ارفع مستنداً وحدّد تاريخ انتهائه ليصلك تنبيه التجديد", href: "/documents/new", show: s.perms.has("docs.write") },
    { done: false, text: "اقرأ الشرح المبسّط لأهم المهام", href: "/help", show: true },
  ].filter((x) => x.show);
  const showStart = canStart && ((clientCount ?? 0) === 0 || (txnCount ?? 0) === 0);
  const series = ((chart.data ?? []) as { month: string; income: number; govt_paid: number; expenses: number; office_net: number }[]).map((m) => ({
    month: new Intl.DateTimeFormat("ar-AE-u-nu-latn", { month: "short" }).format(new Date(m.month)),
    income: Number(m.income), outgoing: Number(m.govt_paid) + Number(m.expenses), net: Number(m.office_net),
  }));

  return (
    <>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="text-sm text-ink-3">{new Intl.DateTimeFormat("ar-AE", { dateStyle: "full" }).format(new Date())}</div>
          <h1 className="mt-1 text-[1.6rem] font-bold tracking-tight md:text-[2rem]">مرحباً {s.profile.full_name.split(" ")[0]}</h1>
          <p className="mt-1 text-[15px] text-ink-2">
            {(todayCount ?? 0) > 0 ? `سُجّلت اليوم ${todayCount} معاملة` : "لم تُسجَّل معاملات اليوم بعد"}
            {Number(st.urgent_docs) > 0 ? ` · ${st.urgent_docs} تنبيه يحتاج متابعة` : ""}
          </p>
        </div>
        {s.perms.has("txn.write") && (
          <Button asChild variant="accent" size="lg" className="max-md:hidden"><Link href="/transactions/new"><FilePlus2 /> معاملة جديدة</Link></Button>
        )}
      </header>

      <nav aria-label="الأقسام" className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {([
          { href: "/transactions", label: "المعاملات", sub: `${st.in_progress ?? 0} قيد الإجراء`, icon: FileText, tint: "bg-navy-soft text-navy" },
          { href: "/clients", label: "العملاء", sub: `${clientCount ?? 0} عميل`, icon: Users, tint: "bg-ok-soft text-ok" },
          { href: "/documents", label: "المستندات", sub: `${docCount ?? 0} مستند`, icon: FolderOpen, tint: "bg-warn-soft text-warn" },
          s.perms.has("treasury.view") && { href: "/treasury", label: "الصندوق", sub: "الكاش والبطاقة", icon: Landmark, tint: "bg-orange-soft text-orange" },
          s.perms.has("invoices.write") && { href: "/invoices", label: "الفواتير", sub: "إصدار وطباعة", icon: Receipt, tint: "bg-mute-soft text-mute" },
          { href: "/alerts", label: "التنبيهات", sub: Number(st.urgent_docs) > 0 ? `${st.urgent_docs} عاجل` : "لا شيء عاجل", icon: BellRing, tint: Number(st.urgent_docs) > 0 ? "bg-bad-soft text-bad" : "bg-ok-soft text-ok" },
        ].filter(Boolean) as { href: string; label: string; sub: string; icon: typeof Users; tint: string }[]).map((t) => (
          <Link key={t.href} href={t.href} className="group flex items-center gap-3.5 rounded-card border border-line bg-surface p-4 shadow-[0_1px_3px_rgba(18,26,43,0.04)] transition-all hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[0_10px_28px_-14px_rgba(18,26,43,0.25)]">
            <span className={`flex size-12 shrink-0 items-center justify-center rounded-2xl ${t.tint}`}><t.icon className="size-6" strokeWidth={1.7} /></span>
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-semibold">{t.label}</span>
              <span className="block truncate text-xs text-ink-3">{t.sub}</span>
            </span>
          </Link>
        ))}
      </nav>

      <div className="mb-6 grid overflow-hidden rounded-card border border-line bg-surface shadow-[0_1px_2px_rgba(16,24,40,0.04)] sm:grid-cols-2 lg:grid-cols-4 [&>*]:border-line max-sm:[&>*+*]:border-t sm:[&>*:nth-child(n+3)]:border-t lg:[&>*:nth-child(n+3)]:border-t-0 lg:[&>*+*]:border-s sm:max-lg:[&>*:nth-child(even)]:border-s">
        {st.cash_balance !== null && st.cash_balance !== undefined && <Stat icon={Banknote} label="رصيد الكاش" value={money(st.cash_balance)} />}
        {st.bank_balance !== null && st.bank_balance !== undefined && <Stat icon={CreditCard} label="رصيد البطاقة" value={money(st.bank_balance)} />}
        {s.perms.has("receivables.view") && <Stat icon={WalletCards} label="متبقٍ على العملاء" value={money(owedTotal)} sub={`${owing?.length ?? 0} معاملة`} href="/receivables" tone={owedTotal > 0 ? "warn" : undefined} />}
        <Stat icon={FileClock} label="قيد الإجراء" value={String(st.in_progress ?? 0)} sub={`${st.completed_month ?? 0} مكتملة هذا الشهر`} href="/transactions" />
      </div>

      <nav aria-label="إجراءات سريعة" className="mb-6 hidden flex-wrap gap-2 md:flex">
        {([
          s.perms.has("clients.write") && { href: "/clients/new", label: "عميل جديد", icon: UserPlus },
          s.perms.has("docs.write") && { href: "/documents/new", label: "رفع مستند", icon: Upload },
          s.perms.has("treasury.write") && { href: "/treasury?new=expense", label: "تسجيل مصروف", icon: Banknote },
          s.perms.has("invoices.write") && { href: "/invoices/new", label: "فاتورة جديدة", icon: Receipt },
          { href: "/search", label: "بحث بالصوت", icon: ScanSearch },
        ].filter(Boolean) as { href: string; label: string; icon: typeof Upload }[]).map((a) => (
          <Link
            key={a.href} href={a.href}
            className="flex h-10 shrink-0 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-medium text-ink-2 transition-colors hover:border-navy/50 hover:text-navy"
          >
            <a.icon className="size-4 text-navy" strokeWidth={1.75} />
            {a.label}
          </Link>
        ))}
      </nav>

      {showStart && (
        <Card className="mb-5 border-navy/40 bg-navy-soft/60">
          <div className="p-4">
            <h2 className="text-base font-bold text-navy">ابدأ من هنا</h2>
            <p className="mt-1 text-sm text-ink-2">أربع خطوات بسيطة وتصبح جاهزاً للعمل.</p>
            <ol className="mt-3 space-y-2">
              {steps.map((x, i) => (
                <li key={x.text}>
                  <Link href={x.href} className="flex min-h-12 items-center gap-3 rounded-ctl bg-surface px-3 py-2 text-[15px] hover:border-navy">
                    <span className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${x.done ? "bg-ok text-white" : "border border-line-strong text-ink-3"}`}>
                      {x.done ? <Check className="size-4" strokeWidth={3} /> : i + 1}
                    </span>
                    <span className={`flex-1 ${x.done ? "text-ink-3 line-through" : "font-medium"}`}>{x.text}</span>
                    <ChevronLeft className="size-4 text-ink-3" />
                  </Link>
                </li>
              ))}
            </ol>
          </div>
        </Card>
      )}

      <Card className="mb-5">
        <CardHeader title="تحتاج انتباهك اليوم" />
        {todo.length === 0 ? (
          <div className="flex items-center gap-3 px-4 py-4 text-[15px] text-ok"><CircleCheck className="size-6 shrink-0" strokeWidth={1.75} /> كل شيء على ما يرام، لا يوجد شيء عاجل اليوم.</div>
        ) : (
          <ul className="divide-y divide-line">
            {todo.map((x) => (
              <li key={x.href}>
                <Link href={x.href} className="flex min-h-14 items-center gap-3 px-4 py-3 text-[15px] hover:bg-bg">
                  <Circle className={`size-3 shrink-0 fill-current ${x.tone === "bad" ? "text-bad" : x.tone === "warn" ? "text-warn" : "text-navy"}`} />
                  <span className="flex-1 font-medium">{x.text}</span>
                  <span className="flex items-center gap-1 text-sm font-medium text-navy">افتح <ChevronLeft className="size-4" /></span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader title="مستندات تقترب من الانتهاء" action={<Button asChild variant="ghost" size="sm"><Link href="/alerts">عرض الكل <ArrowLeft /></Link></Button>} />
          {!alerts?.length ? (
            <Empty icon={<CircleCheck />} title="لا توجد تنبيهات حالياً" hint="كل المستندات سارية" />
          ) : (
            <ul className="divide-y divide-line">
              {alerts.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{a.client_name}</div>
                    <div className="truncate text-xs text-ink-3">{a.type_name} · <span className="num">{fmtDate(a.expiry_date)}</span></div>
                  </div>
                  <Badge tone={STATUS_TONE[a.bucket]}>{BUCKET_LABEL[a.bucket]} · {daysLabel(a.days_left)}</Badge>
                  <Button asChild size="sm" variant="outline"><Link href="/alerts">إجراء</Link></Button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="آخر المعاملات" action={<Button asChild variant="ghost" size="sm"><Link href="/transactions">الكل <ArrowLeft /></Link></Button>} />
          {!recentTxn?.length ? <Empty title="لا توجد معاملات" /> : (
            <ul className="divide-y divide-line">
              {recentTxn.map((t) => (
                <li key={t.id}>
                  <Link href={`/transactions/${t.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-bg">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{t.title}</div>
                      <div className="truncate text-xs text-ink-3">{t.client_name} · <span className="num">{t.ref_no}</span></div>
                    </div>
                    <div className="text-end">
                      <div className="text-sm font-medium num">{money(t.total)}</div>
                      <Badge tone={STATUS_TONE[t.status]} className="mt-0.5">{TXN_STATUS_LABEL[t.status]}</Badge>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {(attention?.length ?? 0) > 0 && (
          <Card className="lg:col-span-5">
            <CardHeader title="معاملات تحتاج متابعة (متأخرة أو يحين موعدها خلال 3 أيام)" />
            <ul className="divide-y divide-line">
              {attention!.map((t) => {
                const late = t.due_date < new Date().toISOString().slice(0, 10);
                return (
                  <li key={t.id}>
                    <Link href={`/transactions/${t.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 hover:bg-bg">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">{t.title}</div>
                        <div className="truncate text-xs text-ink-3">{t.client_name} · <span className="num">{t.ref_no}</span></div>
                      </div>
                      <Badge tone={late ? "bad" : "warn"}>{late ? "متأخرة" : "قريبة"} · <span className="num">{fmtDate(t.due_date)}</span></Badge>
                      <Badge tone={STATUS_TONE[t.status]}>{TXN_STATUS_LABEL[t.status]}</Badge>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>
        )}

        {canReports && (
          <Card className="lg:col-span-3">
            <CardHeader title="الوارد والمنصرف وصافي الأتعاب — آخر 6 أشهر" />
            <div className="p-4">{series.length ? <CashflowChart data={series} /> : <Empty title="لا توجد حركات بعد" />}</div>
          </Card>
        )}

        {canTreasury && (
          <Card className={canReports ? "lg:col-span-2" : "lg:col-span-5"}>
            <CardHeader title="آخر حركات الخزينة" action={<Button asChild variant="ghost" size="sm"><Link href="/treasury">الكل <ArrowLeft /></Link></Button>} />
            {!ledger.data?.length ? <Empty title="لا توجد حركات" /> : (
              <ul className="divide-y divide-line">
                {(ledger.data as unknown as { id: string; direction: string; kind: string; amount: number; occurred_at: string; accounts: { name: string } | null; expense_categories: { name: string } | null }[]).map((l) => (
                  <li key={l.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                    <div className="min-w-0">
                      <div className="truncate font-medium">{l.kind === "expense" ? l.expense_categories?.name ?? "مصروف" : LEDGER_KIND_LABEL[l.kind]}</div>
                      <div className="truncate text-xs text-ink-3">{l.accounts?.name} · <span className="num">{fmtDateTime(l.occurred_at)}</span></div>
                    </div>
                    <span className={`font-semibold num ${l.kind === "transfer" ? "" : l.direction === "in" ? "text-ok" : "text-bad"}`}>{l.direction === "in" ? "+" : "−"}{money(l.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </div>
    </>
  );
}

function Stat({ icon: Icon, label, value, sub, href, tone }: { icon: typeof Banknote; label: string; value: string | null; sub?: string; href?: string; tone?: "warn" }) {
  const body = (
    <div className="flex h-full items-start gap-3.5 px-5 py-5 transition-colors hover:bg-bg/70">
      <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${tone === "warn" ? "bg-orange-soft text-orange" : "bg-navy-soft text-navy"}`}>
        <Icon className="size-5" strokeWidth={1.75} />
      </span>
      <div className="min-w-0">
        <div className="text-[13px] text-ink-3">{label}</div>
        {value === null ? (
          <div className="mt-1 text-sm text-ink-3">غير متاح لحسابك</div>
        ) : (
          <div className="mt-0.5 whitespace-nowrap text-[1.35rem] font-semibold tracking-tight md:text-[1.55rem]"><span className="num">{value}</span></div>
        )}
        {sub && <div className="mt-0.5 text-xs text-ink-3">{sub}</div>}
      </div>
    </div>
  );
  return href ? <Link href={href} className="block">{body}</Link> : body;
}
