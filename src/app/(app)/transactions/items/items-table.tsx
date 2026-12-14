"use client";
import * as React from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { Card, Empty } from "@/components/ui/card";
import { Badge, STATUS_TONE } from "@/components/ui/badge";
import { DateField } from "@/components/ui/date-field";
import { Input, Select } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { TXN_STATUS_LABEL } from "@/lib/permissions";
import { PERIOD_PRESETS, periodRange } from "@/lib/date-range";
import { cn, fmtDate, money } from "@/lib/utils";

export type ItemRow = { id: string; txnId: string; ref: string; status: string; person: string; description: string; qty: number; govt: number; fee: number; date: string };
type Group = "none" | "day" | "month" | "person";
const PAGE = 60;

export function ItemsTable({ rows, canFees }: { rows: ItemRow[]; canFees: boolean }) {
  const [q, setQ] = React.useState("");
  const [preset, setPreset] = React.useState("month");
  const [from, setFrom] = React.useState(() => periodRange("month")[0]);
  const [to, setTo] = React.useState(() => periodRange("month")[1]);
  const [person, setPerson] = React.useState("");
  const [status, setStatus] = React.useState("");
  const [group, setGroup] = React.useState<Group>("day");
  const [asc, setAsc] = React.useState(false);
  const [page, setPage] = React.useState(0);

  const pick = (k: string) => { setPreset(k); const [a, b] = periodRange(k); setFrom(a); setTo(b); setPage(0); };
  const people = React.useMemo(() => [...new Set(rows.map((r) => r.person))].sort((a, b) => a.localeCompare(b, "ar")), [rows]);
  const data = React.useMemo(() => {
    const t = q.trim().toLowerCase();
    return rows
      .filter((r) => (!from || r.date >= from) && (!to || r.date <= to) && (!person || r.person === person) && (!status || r.status === status)
        && (!t || r.description.toLowerCase().includes(t) || r.person.toLowerCase().includes(t) || r.ref.toLowerCase().includes(t)))
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.person.localeCompare(b.person, "ar")) * (asc ? 1 : -1));
  }, [rows, q, from, to, person, status, asc]);

  const sums = React.useMemo(() => ({
    items: data.length, txns: new Set(data.map((r) => r.txnId)).size, people: new Set(data.map((r) => r.person)).size,
    govt: data.reduce((a, r) => a + r.govt, 0), fee: data.reduce((a, r) => a + r.fee, 0),
  }), [data]);

  const keyOf = (r: ItemRow) => group === "day" ? r.date : group === "month" ? r.date.slice(0, 7) : group === "person" ? r.person : "";
  const labelOf = (k: string) => group === "day" ? fmtDate(k) : group === "month" ? new Intl.DateTimeFormat("ar-AE-u-nu-latn", { month: "long", year: "numeric" }).format(new Date(k + "-01")) : k;
  const pages = Math.max(1, Math.ceil(data.length / PAGE));
  const shown = data.slice(page * PAGE, page * PAGE + PAGE);
  const grouped = React.useMemo(() => {
    const out: { key: string; rows: ItemRow[] }[] = [];
    for (const r of shown) {
      const k = keyOf(r);
      const last = out[out.length - 1];
      if (last && last.key === k) last.rows.push(r); else out.push({ key: k, rows: [r] });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, group]);
  const active = !!(q || person || status || preset !== "month");

  const tiles: [string, string][] = [["عدد البنود", String(sums.items)], ["المعاملات", String(sums.txns)], ["الأشخاص", String(sums.people)], ...(canFees ? [["الرسوم الحكومية", money(sums.govt)], ["رسوم المكتب", money(sums.fee)]] as [string, string][] : [])];

  return (
    <div className="space-y-3">
      <div className="flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-full border border-line bg-surface p-1">
        {PERIOD_PRESETS.map(([k, label]) => (
          <button key={k} type="button" onClick={() => pick(k)} className={cn("h-9 shrink-0 rounded-full px-4 text-sm font-medium transition-colors", preset === k ? "bg-navy text-white shadow-sm" : "text-ink-2 hover:bg-bg")}>{label}</button>
        ))}
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" strokeWidth={1.75} />
          <Input value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder="بحث: بند، شخص، رقم معاملة" className="ps-9" />
        </div>
        <Select value={person} onChange={(e) => { setPerson(e.target.value); setPage(0); }} aria-label="الشخص">
          <option value="">كل الأشخاص</option>
          {people.map((p) => <option key={p} value={p}>{p}</option>)}
        </Select>
        <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(0); }} aria-label="حالة المعاملة">
          <option value="">كل الحالات</option>
          {Object.entries(TXN_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <label className="flex items-center gap-2 text-sm text-ink-3">من <DateField className="flex-1" value={from} onChange={(v) => { setFrom(v); setPreset("custom"); setPage(0); }} ariaLabel="من تاريخ" /></label>
        <label className="flex items-center gap-2 text-sm text-ink-3">إلى <DateField className="flex-1" value={to} onChange={(v) => { setTo(v); setPreset("custom"); setPage(0); }} ariaLabel="إلى تاريخ" /></label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-sm text-ink-3">
          تجميع حسب
          {([["day", "اليوم"], ["month", "الشهر"], ["person", "الشخص"], ["none", "بدون"]] as const).map(([k, l]) => (
            <button key={k} type="button" onClick={() => { setGroup(k); setPage(0); }} className={cn("h-8 rounded-full border px-3 text-xs font-medium", group === k ? "border-navy bg-navy-soft text-navy" : "border-line text-ink-2 hover:bg-bg")}>{l}</button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setAsc((v) => !v)} className="h-8 rounded-full border border-line px-3 text-xs font-medium text-ink-2 hover:bg-bg">{asc ? "الأقدم أولاً ↑" : "الأحدث أولاً ↓"}</button>
          {active && <button type="button" onClick={() => { setQ(""); setPerson(""); setStatus(""); pick("month"); }} className="h-8 rounded-full px-3 text-xs font-medium text-navy hover:underline">مسح</button>}
        </div>
      </div>

      <div className="flex overflow-x-auto rounded-card border border-line bg-surface [&>*]:min-w-28 [&>*]:flex-1 [&>*+*]:border-s [&>*]:border-line">
        {tiles.map(([l, v]) => <div key={l} className="px-4 py-2.5"><div className="text-xs text-ink-3">{l}</div><div className="mt-0.5 text-lg font-semibold num">{v}</div></div>)}
      </div>

      {data.length === 0 ? (
        <Card><Empty title="لا توجد بنود في هذه الفترة" hint="غيّر الفترة أو امسح البحث" /></Card>
      ) : (
        <>
          <div className="space-y-4">
            {grouped.map((g, gi) => (
              <Card key={gi} className="overflow-hidden">
                {group !== "none" && (
                  <div className="flex items-center justify-between border-b border-line bg-bg/70 px-4 py-2 text-sm font-semibold">
                    <span>{labelOf(g.key)}</span><span className="text-xs font-normal text-ink-3 num">{g.rows.length} بند</span>
                  </div>
                )}
                <ul className="divide-y divide-line">
                  {g.rows.map((r) => (
                    <li key={r.id}>
                      <Link href={`/transactions/${r.txnId}`} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-bg md:grid-cols-[7rem_minmax(0,1.2fr)_minmax(0,1.6fr)_auto_auto]">
                        <span className="hidden whitespace-nowrap text-sm text-ink-2 num md:block">{fmtDate(r.date)}</span>
                        <span className="truncate text-[15px] font-semibold md:text-sm" dir="auto">{r.person}</span>
                        <span className="col-span-2 truncate text-sm text-ink-2 md:col-span-1" dir="auto">{r.description}{r.qty !== 1 && <span className="num text-ink-3"> × {r.qty}</span>}</span>
                        <span className="row-start-1 col-start-2 flex items-center justify-end gap-2 md:row-auto md:col-auto">
                          <span className="text-xs text-ink-3 num">{r.ref}</span>
                          <Badge tone={STATUS_TONE[r.status]}>{TXN_STATUS_LABEL[r.status]}</Badge>
                        </span>
                        {canFees && <span className="col-span-2 text-end text-sm num md:col-span-1"><b>{money(r.govt + r.fee)}</b><span className="ms-2 text-xs text-ink-3">حكومي {money(r.govt, "")}</span></span>}
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
          </div>
          {pages > 1 && (
            <div className="flex items-center justify-between text-sm text-ink-3">
              <span className="num">{page + 1} / {pages} · {data.length} بند</span>
              <div className="flex gap-1.5">
                <Button variant="outline" onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0}>السابق</Button>
                <Button variant="outline" onClick={() => setPage((p) => Math.min(pages - 1, p + 1))} disabled={page >= pages - 1}>التالي</Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
