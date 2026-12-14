"use client";
import { Area, AreaChart, Bar, CartesianGrid, Cell, ComposedChart, Legend, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { money } from "@/lib/utils";
import { CHART } from "./palette";

const axis = { tickLine: false, axisLine: false, tick: { fill: "var(--color-ink-3)", fontSize: 12 } } as const;
const compact = (v: number) => { const a = Math.abs(v); return a >= 1e6 ? `${+(v / 1e6).toFixed(1)}M` : a >= 1000 ? `${+(v / 1000).toFixed(1)}k` : String(Math.round(v)); };
const full = (v: unknown) => Number(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const tip = { border: "1px solid var(--color-line)", background: "var(--color-surface)", color: "var(--color-ink)", borderRadius: 8, boxShadow: "none", fontSize: 12, direction: "rtl" as const };
const legend = { fontSize: 12, direction: "rtl" as const, paddingTop: 6 };

/** The balance over time — filled area with a zero line when it goes negative. */
export function BalanceTrend({ data, step = false, height = 240, name = "الرصيد" }: { data: { label: string; balance: number }[]; step?: boolean; height?: number; name?: string }) {
  const id = "bal-grad";
  const neg = data.some((d) => d.balance < 0);
  return (
    <div className="w-full" style={{ height }} dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-navy)" stopOpacity={0.28} />
              <stop offset="100%" stopColor="var(--color-navy)" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="var(--color-line)" vertical={false} />
          <XAxis dataKey="label" {...axis} minTickGap={24} />
          <YAxis {...axis} width={52} tickFormatter={compact} domain={["auto", "auto"]} />
          <Tooltip contentStyle={tip} formatter={(v) => [full(v), name]} />
          {neg && <ReferenceLine y={0} stroke="var(--color-bad)" strokeDasharray="4 3" />}
          <Area dataKey="balance" name={name} type={step ? "stepAfter" : "monotone"} stroke="var(--color-navy)" strokeWidth={2} fill={`url(#${id})`} dot={data.length <= 31 ? { r: 2.5, fill: "var(--color-navy)", strokeWidth: 0 } : false} activeDot={{ r: 4 }} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export type BarSeries = { key: string; name: string; color: string; stack?: string };

/** Grouped / stacked columns: e.g. money in beside money out (itself stacked by type). */
export function FlowBars({ data, series, height = 240 }: { data: Record<string, number | string>[]; series: BarSeries[]; height?: number }) {
  return (
    <div className="w-full" style={{ height }} dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={2}>
          <CartesianGrid stroke="var(--color-line)" vertical={false} />
          <XAxis dataKey="label" {...axis} minTickGap={16} />
          <YAxis {...axis} width={52} tickFormatter={compact} />
          <Tooltip cursor={{ fill: "var(--color-mute-soft)" }} contentStyle={tip} formatter={(v) => full(v)} />
          <Legend iconType="circle" iconSize={8} wrapperStyle={legend} />
          {series.map((s) => <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color} stackId={s.stack} maxBarSize={26} radius={s.stack ? 0 : [4, 4, 0, 0]} isAnimationActive={false} />)}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Share of a total, with the ranked legend beside it (names stay real HTML so Arabic reads correctly). */
export function Donut({ data, centerLabel = "الإجمالي", colors = CHART.cats }: { data: { name: string; value: number }[]; centerLabel?: string; colors?: string[] }) {
  const rows = data.filter((d) => d.value > 0);
  const total = rows.reduce((a, d) => a + d.value, 0);
  if (!total) return null;
  return (
    <div className="flex flex-col items-center gap-5 px-5 pb-5 pt-2">
      <div className="relative size-48 shrink-0" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Tooltip contentStyle={tip} formatter={(v, n) => [`${full(v)}  (${((Number(v) / total) * 100).toFixed(1)}%)`, n]} />
            <Pie data={rows} dataKey="value" nameKey="name" innerRadius="64%" outerRadius="100%" paddingAngle={rows.length > 1 ? 2 : 0} stroke="var(--color-surface)" strokeWidth={2} isAnimationActive={false}>
              {rows.map((_, i) => <Cell key={i} fill={colors[i % colors.length]} />)}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[11px] text-ink-3">{centerLabel}</span>
          <span className="num text-sm font-bold">{money(total, "")}</span>
        </div>
      </div>
      <ul className="w-full min-w-0 space-y-2.5 text-sm">
        {rows.map((d, i) => (
          <li key={d.name} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: colors[i % colors.length] }} />
            <span className="min-w-0 flex-1 truncate" dir="auto">{d.name}</span>
            <span className="num text-xs text-ink-3">{((d.value / total) * 100).toFixed(1)}%</span>
            <span className="num w-24 text-end font-medium">{money(d.value, "")}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export type ReconPoint = { label: string; difference: number; account: string; system: number; actual: number };

/** Stock-take differences over time: green = matched, orange = surplus, red = shortage. */
export function ReconChart({ data, height = 220 }: { data: ReconPoint[]; height?: number }) {
  const raw = Math.max(1, ...data.map((d) => Math.abs(d.difference)));
  const pow = 10 ** Math.floor(Math.log10(raw));
  const max = ([1, 2, 5, 10].map((m) => m * pow).find((v) => v >= raw) ?? raw);   // round axis limits (±1, 2, 5, 10 × 10ⁿ)
  const bars = data.map((d) => ({ ...d, bar: d.difference === 0 ? max * 0.05 : d.difference }));   // a matched count still shows as a small green bar
  return (
    <div className="w-full" style={{ height }} dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={bars} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="var(--color-line)" vertical={false} />
          <XAxis dataKey="label" {...axis} minTickGap={12} />
          <YAxis {...axis} width={48} tickFormatter={compact} domain={[-max, max]} ticks={[-max, -max / 2, 0, max / 2, max]} />
          <ReferenceLine y={0} stroke="var(--color-ok)" strokeWidth={1.5} />
          <Tooltip
            cursor={{ fill: "var(--color-mute-soft)" }}
            contentStyle={tip}
            content={({ active, payload }) => {
              const p = active ? (payload?.[0]?.payload as ReconPoint | undefined) : undefined;
              if (!p) return null;
              return (
                <div style={tip} className="space-y-0.5 px-3 py-2">
                  <div className="font-semibold">{p.account} · <span className="num">{p.label}</span></div>
                  <div>في النظام: <span className="num">{full(p.system)}</span></div>
                  <div>الفعلي: <span className="num">{full(p.actual)}</span></div>
                  <div>الفرق: <b className="num" dir="ltr">{p.difference > 0 ? "+" : ""}{full(p.difference)}</b></div>
                </div>
              );
            }}
          />
          <Bar dataKey="bar" name="الفرق" maxBarSize={28} radius={[4, 4, 4, 4]} isAnimationActive={false}>
            {data.map((d, i) => <Cell key={i} fill={d.difference === 0 ? CHART.in : d.difference > 0 ? CHART.orange : CHART.out} fillOpacity={d.difference === 0 ? 0.55 : 1} />)}
          </Bar>
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
