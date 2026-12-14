"use client";
import { useId } from "react";
import { Area, Bar, CartesianGrid, ComposedChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { money } from "@/lib/utils";

type P = { month: string; income: number; outgoing: number; net: number };

const INCOME = "var(--color-navy)";
const OUTGOING = "#a9c1e3";
const NET = "var(--color-orange)";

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
  const sum = (k: "income" | "outgoing" | "net") => data.reduce((a, d) => a + d[k], 0);
  const totals: [string, number, string][] = [["الوارد", sum("income"), INCOME], ["المنصرف", sum("outgoing"), OUTGOING], ["صافي الأتعاب", sum("net"), NET]];
  const hasNeg = data.some((d) => d.net < 0);

  return (
    <div>
      <div className="mb-3 grid grid-cols-3 gap-2 sm:gap-3">
        {totals.map(([l, v, c]) => (
          <div key={l} className="rounded-xl border border-line bg-bg/60 px-3 py-2.5">
            <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-ink-3 sm:text-xs"><i className="size-2 shrink-0 rounded-full" style={{ background: c }} /><span className="truncate">{l}</span></div>
            <div className={`mt-1 truncate text-[13px] font-bold sm:text-base num ${l === "صافي الأتعاب" && v < 0 ? "text-bad" : "text-ink"}`} dir="ltr">{money(v, "")}</div>
          </div>
        ))}
      </div>
      <div className="h-60 w-full sm:h-64" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 10, right: 6, left: 0, bottom: 0 }} barGap={3} barCategoryGap="22%">
            <defs>
              <linearGradient id={`${uid}-in`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--color-navy)" stopOpacity={1} /><stop offset="100%" stopColor="var(--color-navy)" stopOpacity={0.72} /></linearGradient>
              <linearGradient id={`${uid}-out`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#a9c1e3" stopOpacity={1} /><stop offset="100%" stopColor="#a9c1e3" stopOpacity={0.6} /></linearGradient>
              <linearGradient id={`${uid}-net`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--color-orange)" stopOpacity={0.22} /><stop offset="100%" stopColor="var(--color-orange)" stopOpacity={0} /></linearGradient>
            </defs>
            <CartesianGrid stroke="var(--color-line)" strokeDasharray="3 4" vertical={false} />
            <XAxis dataKey="month" tickLine={false} axisLine={false} tickMargin={8} tick={{ fill: "var(--color-ink-3)", fontSize: 12 }} />
            <YAxis tickLine={false} axisLine={false} width={46} tick={{ fill: "var(--color-ink-3)", fontSize: 12 }} tickFormatter={compact} />
            <Tooltip cursor={{ fill: "var(--color-mute-soft)", opacity: 0.6, radius: 8 }} content={<Tip />} />
            {hasNeg && <ReferenceLine y={0} stroke="var(--color-line-strong)" />}
            <Bar dataKey="income" name="الوارد" fill={`url(#${uid}-in)`} radius={[6, 6, 0, 0]} maxBarSize={22} isAnimationActive={false} />
            <Bar dataKey="outgoing" name="المنصرف" fill={`url(#${uid}-out)`} radius={[6, 6, 0, 0]} maxBarSize={22} isAnimationActive={false} />
            <Area dataKey="net" name="صافي الأتعاب" type="monotone" stroke={NET} strokeWidth={2.5} fill={`url(#${uid}-net)`} dot={{ r: 4, fill: "var(--color-surface)", stroke: "var(--color-orange)", strokeWidth: 2 }} activeDot={{ r: 5.5, fill: "var(--color-orange)", stroke: "var(--color-surface)", strokeWidth: 2 }} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
