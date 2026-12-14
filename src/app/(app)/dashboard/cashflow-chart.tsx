"use client";
import { useId } from "react";
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { money } from "@/lib/utils";

type P = { month: string; income: number; outgoing: number; net: number; govt?: number };

const INCOME = "var(--color-navy)";
const GOVT = "#4f8fdc";
const FEES = "var(--color-orange)";

const compact = (v: number) => { const a = Math.abs(v); return a >= 1e6 ? `${+(v / 1e6).toFixed(1)}M` : a >= 1000 ? `${+(v / 1000).toFixed(1)}k` : String(Math.round(v)); };
const full = (v: number) => v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

type TipProps = { active?: boolean; payload?: { payload: P }[]; label?: string };
function Tip({ active, payload }: TipProps) {
  const p = active ? payload?.[0]?.payload : undefined;
  if (!p) return null;
  const rows: [string, number, string][] = [["أتعاب المكتب", p.net, FEES], ["الرسوم الحكومية", p.govt ?? p.outgoing, GOVT], ["إجمالي المفوتر", p.income, INCOME]];
  return (
    <div className="min-w-44 rounded-xl border border-line bg-surface px-3.5 py-3 text-xs shadow-[var(--shadow-pop)]" dir="rtl">
      <div className="mb-2 text-[13px] font-bold text-ink">{p.month}</div>
      <ul className="space-y-1.5">
        {rows.map(([l, v, c]) => (
          <li key={l} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-2 text-ink-2"><i className="size-2 rounded-full" style={{ background: c }} />{l}</span>
            <b className={`num ${l === "أتعاب المكتب" && v < 0 ? "text-bad" : "text-ink"}`} dir="ltr">{full(v)}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CashflowChart({ data }: { data: P[] }) {
  const uid = useId().replace(/:/g, "");
  // the headline is the latest month that has any activity, so an empty new month does not show 0
  let li = data.length - 1;
  while (li > 0 && data[li].income === 0) li--;
  const last = data[li];
  const prev = li > 0 ? data[li - 1] : undefined;
  const delta = last && prev && prev.net !== 0 ? Math.round(((last.net - prev.net) / Math.abs(prev.net)) * 100) : null;
  const up = (delta ?? 0) >= 0;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        {last && (
          <div>
            <div className="text-xs font-medium text-ink-3">أتعاب المكتب · {last.month}</div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className={`text-[1.9rem] font-bold leading-none tracking-tight num ${last.net < 0 ? "text-bad" : "text-ink"}`} dir="ltr">{money(last.net, "")}</span>
              {delta !== null && (
                <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${up ? "bg-ok-soft text-ok" : "bg-bad-soft text-bad"}`}>
                  {up ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}<span className="num">{Math.abs(delta)}%</span> عن الشهر السابق
                </span>
              )}
            </div>
          </div>
        )}
        <div className="flex items-center gap-4 text-xs text-ink-2">
          <span className="flex items-center gap-2"><i className="h-[3px] w-4 rounded-full" style={{ background: FEES }} />أتعاب المكتب</span>
          <span className="flex items-center gap-2"><i className="size-2.5 rounded-sm opacity-50" style={{ background: GOVT }} />رسوم حكومية</span>
        </div>
      </div>
      <div className="h-64 w-full sm:h-72" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id={`${uid}-fee`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--color-orange)" stopOpacity={0.3} /><stop offset="100%" stopColor="var(--color-orange)" stopOpacity={0.02} /></linearGradient>
              <linearGradient id={`${uid}-gov`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#4f8fdc" stopOpacity={0.28} /><stop offset="100%" stopColor="#4f8fdc" stopOpacity={0.04} /></linearGradient>
            </defs>
            <CartesianGrid stroke="var(--color-line)" strokeDasharray="2 5" vertical={false} />
            <XAxis dataKey="month" tickLine={false} axisLine={false} tickMargin={10} tick={{ fill: "var(--color-ink-3)", fontSize: 12 }} />
            <YAxis tickLine={false} axisLine={false} width={44} tickCount={4} tick={{ fill: "var(--color-ink-3)", fontSize: 12 }} tickFormatter={compact} />
            <Tooltip cursor={{ stroke: "var(--color-ink-3)", strokeDasharray: "3 4", strokeOpacity: 0.5 }} content={<Tip />} />
            <ReferenceLine y={0} stroke="var(--color-line-strong)" />
            <Area dataKey="govt" name="الرسوم الحكومية" type="monotone" stroke="#4f8fdc" strokeOpacity={0.55} strokeWidth={1.5} fill={`url(#${uid}-gov)`} dot={false} activeDot={{ r: 4.5, fill: "#4f8fdc", stroke: "var(--color-surface)", strokeWidth: 2 }} animationDuration={1100} />
            <Area dataKey="net" name="أتعاب المكتب" type="monotone" stroke={FEES} strokeWidth={3} fill={`url(#${uid}-fee)`} dot={false} activeDot={{ r: 5.5, fill: "var(--color-orange)", stroke: "var(--color-surface)", strokeWidth: 2.5 }} animationDuration={1300} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
