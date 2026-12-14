"use client";
import { useId } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { money } from "@/lib/utils";

type P = { month: string; income: number; outgoing: number; net: number };

const INCOME = "var(--color-navy)";
const OUTGOING = "var(--color-orange)";
const NET = "var(--color-ok)";

const compact = (v: number) => { const a = Math.abs(v); return a >= 1e6 ? `${+(v / 1e6).toFixed(1)}M` : a >= 1000 ? `${+(v / 1000).toFixed(1)}k` : String(Math.round(v)); };
const full = (v: number) => v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

type TipProps = { active?: boolean; payload?: { payload: P }[]; label?: string };
function Tip({ active, payload }: TipProps) {
  const p = active ? payload?.[0]?.payload : undefined;
  if (!p) return null;
  const rows: [string, number, string][] = [["الوارد", p.income, INCOME], ["المنصرف", p.outgoing, OUTGOING], ["صافي الأتعاب", p.net, NET]];
  return (
    <div className="min-w-44 rounded-xl border border-line bg-surface px-3.5 py-3 text-xs shadow-[var(--shadow-pop)]" dir="rtl">
      <div className="mb-2 text-[13px] font-bold text-ink">{p.month}</div>
      <ul className="space-y-1.5">
        {rows.map(([l, v, c]) => (
          <li key={l} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-2 text-ink-2"><i className="size-2 rounded-full" style={{ background: c }} />{l}</span>
            <b className={`num ${l === "صافي الأتعاب" && v < 0 ? "text-bad" : "text-ink"}`} dir="ltr">{full(v)}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CashflowChart({ data }: { data: P[] }) {
  const uid = useId().replace(/:/g, "");
  const last = data[data.length - 1];
  const prev = data.length > 1 ? data[data.length - 2] : undefined;
  const delta = last && prev && prev.net !== 0 ? Math.round(((last.net - prev.net) / Math.abs(prev.net)) * 100) : null;
  const up = (delta ?? 0) >= 0;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        {last && (
          <div>
            <div className="text-xs font-medium text-ink-3">صافي أتعاب {last.month}</div>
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
          <span className="flex items-center gap-2"><i className="h-[3px] w-4 rounded-full" style={{ background: INCOME }} />الوارد</span>
          <span className="flex items-center gap-2"><i className="h-[3px] w-4 rounded-full" style={{ background: OUTGOING }} />المنصرف</span>
        </div>
      </div>
      <div className="h-64 w-full sm:h-72" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id={`${uid}-in`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--color-navy)" stopOpacity={0.28} /><stop offset="100%" stopColor="var(--color-navy)" stopOpacity={0} /></linearGradient>
              <linearGradient id={`${uid}-out`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--color-orange)" stopOpacity={0.2} /><stop offset="100%" stopColor="var(--color-orange)" stopOpacity={0} /></linearGradient>
            </defs>
            <CartesianGrid stroke="var(--color-line)" strokeDasharray="2 5" vertical={false} />
            <XAxis dataKey="month" tickLine={false} axisLine={false} tickMargin={10} tick={{ fill: "var(--color-ink-3)", fontSize: 12 }} />
            <YAxis tickLine={false} axisLine={false} width={44} tickCount={4} tick={{ fill: "var(--color-ink-3)", fontSize: 12 }} tickFormatter={compact} />
            <Tooltip cursor={{ stroke: "var(--color-ink-3)", strokeDasharray: "3 4", strokeOpacity: 0.5 }} content={<Tip />} />
            <Area dataKey="outgoing" name="المنصرف" type="monotone" stroke={OUTGOING} strokeWidth={2.5} fill={`url(#${uid}-out)`} dot={false} activeDot={{ r: 5, fill: "var(--color-orange)", stroke: "var(--color-surface)", strokeWidth: 2.5 }} isAnimationActive={false} />
            <Area dataKey="income" name="الوارد" type="monotone" stroke={INCOME} strokeWidth={2.5} fill={`url(#${uid}-in)`} dot={false} activeDot={{ r: 5, fill: "var(--color-navy)", stroke: "var(--color-surface)", strokeWidth: 2.5 }} isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
