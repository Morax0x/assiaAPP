import Link from "next/link";
import { StickyNote, BellRing, FileText, FolderOpen, Landmark, Users, ArrowLeft, Check, Circle, ChevronLeft, Banknote, CircleCheck, CreditCard, FilePlus2, Receipt, ScanSearch, Upload, UserPlus, WalletCards } from "lucide-react";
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
  const [{ count: clientCount }, { count: txnCount }, { data: owing }, { count: docCount }, { count: noteCount }] = await Promise.all([
    supabase.from("clients").select("id", { count: "exact", head: true }).is("deleted_at", null),
    supabase.from("transactions").select("id", { count: "exact", head: true }).is("deleted_at", null),
    supabase.from("transactions_list").select("remaining").neq("status", "cancelled").gt("remaining", 0),
    supabase.from("documents").select("id", { count: "exact", head: true }).is("deleted_at", null).eq("is_current", true),
    supabase.from("notes").select("id", { count: "exact", head: true }),
  ]);
  const todayIso = new Date().toISOString().slice(0, 10);
  const { count: todayCount } = await supabase.from("transactions").select("id", { count: "exact", head: true }).is("deleted_at", null).gte("created_at", todayIso);
  const owedTotal = (owing ?? []).reduce((a, r) => a + Number(r.remaining), 0);
  const todo: { text: string; href: string; tone: "bad" | "warn" | "navy" }[] = [];
  if (Number(st.urgent_docs) > 0) todo.push({ text: `${st.urgent_docs} مستند منتهٍ أو على وشك الانتهاء ويحتاج تجديداً`, href: "/alerts", tone: "bad" });
  if ((attention?.length ?? 0) > 0) todo.push({ text: `${attention!.length} معاملة متأخرة أو موعد تسليمها قريب`, href: "/transactions", tone: "warn" });
  if (owedTotal > 0) todo.push({ text: `على العملاء مبلغ متبقٍ ${money(owedTotal)} (${owing!.length} معاملة)`, href: "/receivables", tone: "navy" });
  const { data: dueNotes } = await supabase.from("notes").select("id,visibility,assigned_to,created_by").not("remind_date", "is", null).eq("done", false).lte("remind_date", todayIso);
  // the nearest upcoming reminder of any kind, shown on the alerts tile
  const [{ data: nextDoc }, { data: nextRem }, { data: nextNotes }] = await Promise.all([
    supabase.from("documents").select("expiry_date").eq("is_current", true).is("deleted_at", null).gte("expiry_date", todayIso).order("expiry_date").limit(1),
    supabase.from("reminders").select("remind_date").eq("done", false).gte("remind_date", todayIso).order("remind_date").limit(1),
    supabase.from("notes").select("remind_date,visibility,assigned_to,created_by").eq("done", false).gte("remind_date", todayIso).order("remind_date").limit(20),
  ]);
  const candidates = [
    (nextDoc?.[0] as { expiry_date?: string } | undefined)?.expiry_date,
    (nextRem?.[0] as { remind_date?: string } | undefined)?.remind_date,
    ...((nextNotes ?? []) as { remind_date: string; visibility: string; assigned_to: string | null; created_by: string | null }[])
      .filter((n) => n.visibility === "public" || n.created_by === s.userId || n.assigned_to === s.userId).map((n) => n.remind_date),
  ].filter((d): d is string => !!d).sort();
  const nextDays = candidates.length ? Math.round((new Date(candidates[0] + "T00:00:00").getTime() - new Date(todayIso + "T00:00:00").getTime()) / 86400000) : null;
  const nextLabel = nextDays === null ? "لا تذكيرات قادمة" : nextDays === 0 ? "أقرب تذكير: اليوم" : nextDays === 1 ? "أقرب تذكير: غداً" : nextDays === 2 ? "أقرب تذكير: بعد يومين" : nextDays <= 10 ? `أقرب تذكير: بعد ${nextDays} أيام` : `أقرب تذكير: بعد ${nextDays} يوماً`;
  const myDue = (dueNotes ?? []).filter((n) => n.visibility === "public" || n.created_by === s.userId || n.assigned_to === s.userId).length;
  if (myDue > 0) todo.push({ text: `${myDue} تذكير من ملاحظاتك حان موعده`, href: "/alerts", tone: "warn" });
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
      <section className="relative mb-6 overflow-hidden rounded-[22px] bg-[#0f2a4d] text-white shadow-[0_24px_48px_-28px_rgba(15,42,77,0.7)]">
        <svg aria-hidden className="pointer-events-none absolute inset-y-0 start-0 h-full w-[58%] text-white/[0.07]" viewBox="0 0 400 260" preserveAspectRatio="xMinYMid slice" fill="none" stroke="currentColor" strokeWidth="1.2">
          {Array.from({ length: 9 }).map((_, i) => (
            <path key={i} d={`M${-20 + i * 52} 280 L${-20 + i * 52} ${220 - i * 16} L${24 + i * 52} ${190 - i * 16} L${24 + i * 52} 280`} />
          ))}
          <circle cx="330" cy="40" r="90" /><circle cx="330" cy="40" r="60" /><circle cx="330" cy="40" r="30" />
        </svg>
        <div className="pointer-events-none absolute -end-24 -top-24 size-72 rounded-full bg-orange/25 blur-3xl" />
        <div className="relative grid gap-6 p-5 md:p-8 lg:grid-cols-[1.1fr_1fr] lg:items-end">
          <div className="min-w-0">
            <div className="text-sm text-white/65">{new Intl.DateTimeFormat("ar-AE", { dateStyle: "full" }).format(new Date())}</div>
            <h1 className="mt-2 text-[1.9rem] font-bold leading-tight tracking-tight md:text-[2.5rem]">مرحباً {s.profile.full_name.split(" ")[0]}</h1>
            <p className="mt-2 max-w-md text-[15px] leading-7 text-white/75">
              {(todayCount ?? 0) > 0 ? `سُجّلت اليوم ${todayCount} معاملة` : "لم تُسجَّل معاملات اليوم بعد"}
              {Number(st.urgent_docs) > 0 ? ` · ${st.urgent_docs} تنبيه يحتاج متابعة` : " · لا تنبيهات عاجلة"}
            </p>
            {s.perms.has("txn.write") && (
              <Button asChild variant="accent" size="lg" className="mt-5 max-md:hidden"><Link href="/transactions/new"><FilePlus2 /> معاملة جديدة</Link></Button>
            )}
          </div>
          <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-2xl bg-white/15 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
            {([
              st.cash_balance !== null && st.cash_balance !== undefined && ["الكاش", money(st.cash_balance), Banknote, "/treasury"],
              st.bank_balance !== null && st.bank_balance !== undefined && ["البطاقة", money(st.bank_balance), CreditCard, "/treasury"],
              s.perms.has("receivables.view") && ["متبقٍ على العملاء", money(owedTotal), WalletCards, "/receivables"],
            ].filter(Boolean) as unknown as [string, string, typeof Banknote, string][]).map(([l, v, Icon, href]) => (
              <Link key={l} href={href} className="block bg-[#12335d]/90 px-4 py-3.5 transition-colors hover:bg-[#173d6e]">
                <dt className="flex items-center gap-1.5 text-xs text-white/65"><Icon className="size-3.5" strokeWidth={1.75} />{l}</dt>
                <dd className="mt-1 whitespace-nowrap text-xl font-semibold num">{v}</dd>
              </Link>
            ))}
          </dl>
        </div>
      </section>

      <nav aria-label="الأقسام" className="mb-6 grid grid-cols-2 gap-3 max-md:[&>*:last-child:nth-child(odd)]:col-span-2 md:grid-cols-3 xl:grid-cols-6">
        {([
          { href: "/transactions", label: "المعاملات", n: st.in_progress ?? 0, sub: "قيد الإجراء", icon: FileText, c: "#204f89" },
          { href: "/clients", label: "العملاء", n: clientCount ?? 0, sub: "عميل مسجّل", icon: Users, c: "#166534" },
          { href: "/documents", label: "المستندات", n: docCount ?? 0, sub: "مستند محفوظ", icon: FolderOpen, c: "#b7791f" },
          s.perms.has("treasury.view") && { href: "/treasury", label: "الصندوق", n: null, sub: "الكاش والبطاقة", icon: Landmark, c: "#f15a27" },
          { href: "/notes", label: "الملاحظات", n: noteCount ?? 0, sub: "ملاحظة مدوّنة", icon: StickyNote, c: "#7c5cc4" },
          { href: "/alerts", label: "التنبيهات", n: Number(st.urgent_docs ?? 0), sub: Number(st.urgent_docs) > 0 ? "تحتاج متابعة" : nextLabel, icon: BellRing, c: Number(st.urgent_docs) > 0 ? "#a32a2a" : "#166534" },
        ].filter(Boolean) as { href: string; label: string; n: number | null; sub: string; icon: typeof Users; c: string }[]).map((t) => (
          <Link
            key={t.href} href={t.href} style={{ "--c": t.c } as React.CSSProperties}
            className="group relative overflow-hidden rounded-card border border-line bg-surface p-4 pt-5 shadow-[0_1px_3px_rgba(18,26,43,0.04)] transition-all hover:-translate-y-0.5 hover:shadow-[0_14px_30px_-16px_rgba(18,26,43,0.3)]"
          >
            <span className="absolute inset-x-0 top-0 h-1 bg-[var(--c)] opacity-80" />
            <div className="flex items-start justify-between">
              <t.icon className="size-6 text-[var(--c)]" strokeWidth={1.6} />
              <ArrowLeft className="size-4 text-ink-3 opacity-0 transition-all group-hover:-translate-x-1 group-hover:opacity-100" />
            </div>
            <div className="mt-3 text-[2rem] font-bold leading-none tracking-tight num">{t.n === null ? "—" : t.n}</div>
            <div className="mt-2 text-[15px] font-semibold">{t.label}</div>
            <div className="text-xs text-ink-3">{t.sub}</div>
          </Link>
        ))}
      </nav>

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
