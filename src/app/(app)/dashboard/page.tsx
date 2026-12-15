import { CountUp } from "@/components/ui/count-up";
import Image from "next/image";
import Link from "next/link";
import { StickyNote, BellRing, FileText, FolderOpen, Landmark, Users, ArrowLeft, Check, Circle, ChevronLeft, Banknote, CircleCheck, CreditCard, FilePlus2, Receipt, ScanSearch, Upload, UserPlus, WalletCards } from "lucide-react";
import { CashflowChart } from "./cashflow-chart";
import { DocAlertMenu } from "./doc-alert-menu";
import { monthlyBilled, type MonthPoint } from "@/lib/monthly-fees";
import { Card, CardHeader, Empty } from "@/components/ui/card";
import { Badge, STATUS_TONE } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { requirePage } from "@/lib/auth";
import { BUCKET_LABEL, LEDGER_KIND_LABEL, TXN_STATUS_LABEL } from "@/lib/permissions";
import { daysLabel, fmtDate, fmtDateTime, money } from "@/lib/utils";
import { ownerName } from "@/lib/owner";
import { LedgerHideButton } from "./ledger-hide-button";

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
    supabase.from("document_alerts").select("id,client_id,client_name,type_id,type_name,title,expiry_date,days_left,bucket,followup").in("bucket", ["expired", "critical", "upcoming"]).order("expiry_date").limit(5),
    supabase.from("transactions_list").select("id,ref_no,title,client_name,status,total,created_at").order("created_at", { ascending: false }).limit(5),
    canReports ? monthlyBilled(supabase) : Promise.resolve([] as MonthPoint[]),
    canTreasury
      ? supabase.from("ledger_entries").select("id,direction,kind,amount,occurred_at,description,accounts(name),expense_categories(name)").is("voided_at", null).eq("dashboard_hidden", false).order("occurred_at", { ascending: false }).limit(5)
      : Promise.resolve({ data: null }),
    supabase.from("transactions_list").select("id,ref_no,title,client_name,status,due_date,remaining")
      .in("status", ["new", "in_progress", "awaiting_docs"]).not("due_date", "is", null).lte("due_date", soon).order("due_date").limit(5),
  ]);
  const st = (stats ?? {}) as Stats;
  const isOwner = s.profile.role === "owner";
  // before the "hidden" column exists (older database) fall back to the plain list
  let ledgerRows = ledger.data;
  if (canTreasury && "error" in ledger && ledger.error) {
    ledgerRows = (await supabase.from("ledger_entries").select("id,direction,kind,amount,occurred_at,description,accounts(name),expense_categories(name)").is("voided_at", null).order("occurred_at", { ascending: false }).limit(5)).data;
  }
  // the right owner name for each expiring document (its sub-folder if any), same as the alerts page
  const { data: alertDocs } = alerts?.length ? await supabase.from("documents").select("id,folder").in("id", alerts.map((a) => a.id)) : { data: [] as { id: string; folder: string | null }[] };
  const folderOf = new Map((alertDocs ?? []).map((d) => [d.id as string, (d.folder as string | null) ?? ""]));
  const [{ count: clientCount }, { count: txnCount }, { data: owing }, { count: docCount }, { count: noteCount }, { data: statusRows }, { count: itemTotal }, { data: docTypes }] = await Promise.all([
    supabase.from("clients").select("id", { count: "exact", head: true }).is("deleted_at", null),
    supabase.from("transactions").select("id", { count: "exact", head: true }).is("deleted_at", null),
    supabase.from("transactions_list").select("remaining").neq("status", "cancelled").gt("remaining", 0),
    supabase.from("documents").select("id", { count: "exact", head: true }).is("deleted_at", null).eq("is_current", true),
    supabase.from("notes").select("id", { count: "exact", head: true }),
    supabase.from("transactions").select("status").is("deleted_at", null).limit(2000),
    supabase.from("transaction_items").select("id", { count: "exact", head: true }),
    supabase.from("document_types").select("id,name").order("sort_order"),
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
  const series = chart;

  const hour = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hour12: false, timeZone: "Asia/Dubai" }).format(new Date())) % 24;
  const greet = hour >= 5 && hour < 12 ? "صباح الخير" : hour >= 12 && hour < 16 ? "أهلاً بك" : hour >= 16 && hour < 20 ? "مساء الخير" : hour >= 20 ? "مساء النور" : "سهرة موفقة";
  const cash = st.cash_balance === null || st.cash_balance === undefined ? null : Number(st.cash_balance);
  const bank = st.bank_balance === null || st.bank_balance === undefined ? null : Number(st.bank_balance);
  const liquid = cash !== null && bank !== null ? cash + bank : null;
  const cashPct = liquid && liquid > 0 ? Math.max(0, Math.min(100, Math.round((cash! / liquid) * 100))) : 50;
  const BAR: Record<string, string> = { new: "bg-navy", in_progress: "bg-warn", awaiting_docs: "bg-orange", completed: "bg-ok", cancelled: "bg-mute" };
  const statusCount = (statusRows ?? []).reduce<Record<string, number>>((m, r) => { m[r.status as string] = (m[r.status as string] ?? 0) + 1; return m; }, {});
  const statusList = ["new", "in_progress", "awaiting_docs", "completed", "cancelled"].map((k) => ({ k, n: statusCount[k] ?? 0 })).filter((x) => x.n > 0);
  const statusTotal = statusList.reduce((a, x) => a + x.n, 0);
  const tiles = [
    { href: "/transactions?status=open", label: "معاملات قيد الإجراء", n: st.in_progress ?? 0, sub: `${txnCount ?? 0} معاملة · ${itemTotal ?? 0} بند`, icon: FileText, hot: false },
    { href: "/clients", label: "العملاء", n: clientCount ?? 0, sub: "عميل مسجّل", icon: Users, hot: false },
    { href: "/documents", label: "المستندات", n: docCount ?? 0, sub: "مستند محفوظ", icon: FolderOpen, hot: false },
    { href: "/notes", label: "الملاحظات", n: noteCount ?? 0, sub: "ملاحظة مدوّنة", icon: StickyNote, hot: false },
    { href: "/transactions", label: "معاملات اليوم", n: todayCount ?? 0, sub: "سُجّلت منذ الصباح", icon: FilePlus2, hot: false },
    { href: "/alerts", label: "التنبيهات", n: Number(st.urgent_docs ?? 0), sub: Number(st.urgent_docs) > 0 ? "تحتاج متابعة الآن" : nextLabel, icon: BellRing, hot: Number(st.urgent_docs) > 0 },
  ];
  const actions = [
    s.perms.has("clients.write") && { href: "/clients/new", label: "عميل جديد", icon: UserPlus },
    s.perms.has("docs.write") && { href: "/documents/new", label: "رفع مستند", icon: Upload },
    s.perms.has("treasury.write") && { href: "/treasury?new=expense", label: "تسجيل مصروف", icon: Banknote },
    s.perms.has("invoices.write") && { href: "/invoices/new", label: "فاتورة", icon: Receipt },
  ].filter(Boolean) as { href: string; label: string; icon: typeof Upload }[];

  return (
    <>
      {/* Masthead */}
      <header className="mb-9 flex flex-wrap items-end justify-between gap-x-6 gap-y-5">
        <div className="min-w-0">
          <div className="text-sm font-medium text-ink-3">{new Intl.DateTimeFormat("ar-AE", { dateStyle: "full" }).format(new Date())}</div>
          <h1 className="mt-2 text-[2.15rem] font-bold leading-[1.1] tracking-tight md:text-[3.1rem]">
            {greet}، <span className="text-navy">{s.profile.full_name.split(" ")[0]}</span>
          </h1>
          <p className="mt-3 max-w-lg text-[15px] leading-7 text-ink-3">
            {(todayCount ?? 0) > 0 ? `سُجّلت اليوم ${todayCount} معاملة` : "لم تُسجَّل معاملات اليوم بعد"}
            {Number(st.urgent_docs) > 0 ? ` · ${st.urgent_docs} تنبيه يحتاج متابعة` : " · لا تنبيهات عاجلة"}
          </p>
        </div>
        <div className="hidden flex-wrap items-center gap-2 md:flex">
          {actions.map((a) => (
            <Button key={a.href} asChild variant="outline" size="sm"><Link href={a.href}><a.icon className="text-navy" />{a.label}</Link></Button>
          ))}
          {s.perms.has("txn.write") && (
            <Button asChild variant="accent"><Link href="/transactions/new"><FilePlus2 /> معاملة جديدة</Link></Button>
          )}
        </div>
      </header>

      {/* Bento */}
      <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="hero flex flex-col rounded-[22px] p-6 md:p-8 lg:col-span-5">
          <Image src="/logo.png" alt="" width={96} height={100} className="hero-mark" />
          <div className="flex items-center justify-between text-sm text-white/65">
            <span>{liquid !== null ? "السيولة المتاحة" : "المتبقي على العملاء"}</span>
            {canTreasury && <Link href="/treasury" className="inline-flex items-center gap-1 text-white/65 transition-colors hover:text-white">الصندوق <ArrowLeft className="size-3.5" /></Link>}
          </div>
          <div className="mt-5 whitespace-nowrap text-[clamp(1.7rem,2.6vw,3.1rem)] font-semibold leading-none tracking-tight num">{money(liquid ?? owedTotal)}</div>

          {liquid !== null && (
            <div className="mt-8">
              <div className="flex h-2 overflow-hidden rounded-full bg-white/10">
                <span className="h-full bg-orange" style={{ width: `${cashPct}%` }} />
                <span className="h-full bg-[#6ea2e6]" style={{ width: `${100 - cashPct}%` }} />
              </div>
              <dl className="mt-5 grid grid-cols-2 gap-4">
                <div>
                  <dt className="flex items-center gap-2 text-xs text-white/60"><span className="size-2 rounded-full bg-orange" />الكاش</dt>
                  <dd className="mt-1.5 text-lg font-semibold num">{money(cash!)}</dd>
                </div>
                <div>
                  <dt className="flex items-center gap-2 text-xs text-white/60"><span className="size-2 rounded-full bg-[#6ea2e6]" />البطاقة</dt>
                  <dd className="mt-1.5 text-lg font-semibold num">{money(bank!)}</dd>
                </div>
              </dl>
            </div>
          )}

          {s.perms.has("receivables.view") && liquid !== null && (
            <Link href="/receivables" className="mt-auto flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3.5 transition-colors hover:bg-white/[0.1] max-lg:mt-8 lg:mt-8">
              <span className="flex items-center gap-2 text-sm text-white/70"><WalletCards className="size-4 text-orange" strokeWidth={1.75} />متبقٍ على العملاء</span>
              <span className="font-semibold num">{money(owedTotal)}</span>
            </Link>
          )}
        </section>

        <nav aria-label="الأقسام" className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:col-span-7 lg:grid-rows-2">
          {tiles.map((t, i) => (
            <Link
              key={t.label} href={t.href} style={{ animationDelay: `${120 + i * 70}ms` }}
              className={`tile-in group flex flex-col justify-between rounded-[18px] border p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_18px_36px_-22px_rgba(13,22,38,0.4)] ${t.hot ? "border-orange/30 bg-orange-soft" : "border-line bg-surface hover:border-ink/20"}`}
            >
              <div className={`flex items-start justify-between gap-2 ${t.hot ? "text-orange-hover" : "text-ink-3"}`}>
                <span className="min-w-0 text-[13px] font-medium leading-snug">{t.label}</span>
                <t.icon className="size-[18px] shrink-0" strokeWidth={1.6} />
              </div>
              <div className="mt-6">
                {/* a zero is quiet, so the counters that need attention stand out at a glance */}
                <div className={`text-[2.6rem] font-semibold leading-none tracking-tight num ${t.hot ? "text-orange-hover" : Number(t.n) === 0 ? "text-ink-3/60" : "text-ink"}`}><CountUp value={Number(t.n)} /></div>
                <div className={`mt-2.5 line-clamp-2 text-xs leading-5 ${t.hot ? "text-orange-hover/80" : "text-ink-3"}`}>{t.sub}</div>
              </div>
            </Link>
          ))}
        </nav>
      </div>

      {showStart && (
        <Card className="mb-6 border-navy/25 bg-navy-soft/60">
          <div className="p-5">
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

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {canReports && (
          <Card className="lg:col-span-8">
            <CardHeader title="أتعاب المكتب والرسوم الحكومية" action={<span className="text-xs text-ink-3">آخر 6 أشهر</span>} />
            <div className="px-4 pb-5 pt-1 md:px-6">{series.length ? <CashflowChart data={series} /> : <Empty title="لا توجد حركات بعد" />}</div>
          </Card>
        )}

        <Card className={canReports ? "lg:col-span-4" : "lg:col-span-12"}>
          <CardHeader title="تحتاج انتباهك اليوم" />
          {todo.length === 0 ? (
            <div className="flex items-start gap-3 px-6 pb-6 pt-2 text-[15px] text-ok"><CircleCheck className="mt-0.5 size-6 shrink-0" strokeWidth={1.75} /> كل شيء على ما يرام، لا يوجد شيء عاجل اليوم.</div>
          ) : (
            <ul className="space-y-1 px-3 pb-4">
              {todo.map((x) => (
                <li key={x.href + x.text}>
                  <Link href={x.href} className="flex items-start gap-3 rounded-xl px-3 py-3 text-[14.5px] leading-6 transition-colors hover:bg-bg">
                    <Circle className={`mt-2 size-2.5 shrink-0 fill-current ${x.tone === "bad" ? "text-bad" : x.tone === "warn" ? "text-warn" : "text-navy"}`} />
                    <span className="flex-1 font-medium">{x.text}</span>
                    <ChevronLeft className="mt-1 size-4 shrink-0 text-ink-3" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {statusTotal > 0 && (
          <Card className="lg:col-span-12">
            <CardHeader title="المعاملات حسب الحالة" action={<Button asChild variant="ghost" size="sm"><Link href="/transactions">عرض الكل <ArrowLeft /></Link></Button>} />
            <div className="px-6 pb-6">
              <div className="flex h-3 gap-[3px] overflow-hidden rounded-full">
                {statusList.map((x) => <span key={x.k} className={`${BAR[x.k]} first:rounded-s-full last:rounded-e-full`} style={{ width: `${(x.n / statusTotal) * 100}%` }} />)}
              </div>
              <ul className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-5">
                {statusList.map((x) => (
                  <li key={x.k}>
                    <Link href={`/transactions?status=${x.k}`} className="group block">
                      <div className="flex items-center gap-2 text-[13px] text-ink-3"><i className={`size-2.5 rounded-full ${BAR[x.k]}`} />{TXN_STATUS_LABEL[x.k]}</div>
                      <div className="mt-1.5 flex items-baseline gap-2"><span className="text-2xl font-semibold leading-none num group-hover:text-navy">{x.n}</span><span className="text-xs text-ink-3 num">{Math.round((x.n / statusTotal) * 100)}%</span></div>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </Card>
        )}

        <Card className="lg:col-span-7">
          <CardHeader title="آخر المعاملات" action={<Button asChild variant="ghost" size="sm"><Link href="/transactions">عرض الكل <ArrowLeft /></Link></Button>} />
          {!recentTxn?.length ? <Empty title="لا توجد معاملات" /> : (
            <ul className="px-3 pb-3">
              {recentTxn.map((t) => (
                <li key={t.id}>
                  <Link href={`/transactions/${t.id}`} className="flex items-center gap-4 rounded-xl px-3 py-3 transition-colors hover:bg-bg">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-navy-soft text-navy"><FileText className="size-[18px]" strokeWidth={1.7} /></span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[14.5px] font-semibold">{t.title}</div>
                      <div className="truncate text-xs text-ink-3">{t.client_name} · <span className="num">{t.ref_no}</span></div>
                    </div>
                    <div className="text-end">
                      <div className="text-sm font-semibold num">{money(t.total)}</div>
                      <Badge tone={STATUS_TONE[t.status]} className="mt-1">{TXN_STATUS_LABEL[t.status]}</Badge>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader title="مستندات تقترب من الانتهاء" action={<Button asChild variant="ghost" size="sm"><Link href="/alerts">عرض الكل <ArrowLeft /></Link></Button>} />
          {!alerts?.length ? (
            <Empty icon={<CircleCheck />} title="لا توجد تنبيهات حالياً" hint="كل المستندات سارية" />
          ) : (
            <ul className="px-3 pb-3">
              {alerts.map((a) => (
                <li key={a.id} className={`flex items-center gap-1 rounded-xl pe-1 transition-colors hover:bg-bg ${a.followup === "client_notified" ? "opacity-55" : ""}`}>
                  <Link href="/alerts" className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl px-3 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[14.5px] font-semibold">{ownerName(folderOf.get(a.id), a.client_name)}</div>
                      <div className="truncate text-xs text-ink-3">{a.type_name} · <span className="num">{fmtDate(a.expiry_date)}</span></div>
                    </div>
                    <Badge tone={STATUS_TONE[a.bucket]}>{BUCKET_LABEL[a.bucket]} · {daysLabel(a.days_left)}</Badge>
                  </Link>
                  <DocAlertMenu id={a.id} clientId={a.client_id} typeId={a.type_id} owner={ownerName(folderOf.get(a.id), a.client_name)} title={a.type_name}
                    types={docTypes ?? []} canWrite={s.perms.has("docs.write")} canTxn={s.perms.has("txn.write")} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        {(attention?.length ?? 0) > 0 && (
          <Card className="lg:col-span-12">
            <CardHeader title="معاملات تحتاج متابعة" action={<span className="text-xs text-ink-3">متأخرة أو يحين موعدها خلال 3 أيام</span>} />
            <ul className="px-3 pb-3">
              {attention!.map((t) => {
                const late = t.due_date < new Date().toISOString().slice(0, 10);
                return (
                  <li key={t.id}>
                    <Link href={`/transactions/${t.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-3 py-3 transition-colors hover:bg-bg">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[14.5px] font-semibold">{t.title}</div>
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

        {canTreasury && (
          <Card className="lg:col-span-12">
            <CardHeader title="آخر حركات الخزينة" action={<Button asChild variant="ghost" size="sm"><Link href="/treasury">عرض الكل <ArrowLeft /></Link></Button>} />
            {!ledgerRows?.length ? <Empty title="لا توجد حركات" /> : (
              <ul className="px-3 pb-3">
                {(ledgerRows as unknown as { id: string; direction: string; kind: string; amount: number; occurred_at: string; accounts: { name: string } | null; expense_categories: { name: string } | null }[]).map((l) => (
                  <li key={l.id} className="group flex items-center gap-4 rounded-xl px-3 py-3 text-sm transition-colors hover:bg-bg">
                    <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${l.kind === "transfer" ? "bg-mute-soft text-ink-2" : l.direction === "in" ? "bg-ok-soft text-ok" : "bg-bad-soft text-bad"}`}>
                      <Banknote className="size-[18px]" strokeWidth={1.7} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[14.5px] font-semibold">{l.kind === "expense" ? l.expense_categories?.name ?? "مصروف" : LEDGER_KIND_LABEL[l.kind]}</div>
                      <div className="truncate text-xs text-ink-3">{l.accounts?.name} · <span className="num">{fmtDateTime(l.occurred_at)}</span></div>
                    </div>
                    <span className={`text-[15px] font-semibold num ${l.kind === "transfer" ? "" : l.direction === "in" ? "text-ok" : "text-bad"}`}>{l.direction === "in" ? "+" : "−"}{money(l.amount)}</span>
                    {isOwner && <LedgerHideButton id={l.id} />}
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
