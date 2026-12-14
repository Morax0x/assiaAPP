const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Quick periods used by the list pages. The week starts on Saturday. */
export function periodRange(key: string): [string, string] {
  const t = new Date(); t.setHours(0, 0, 0, 0);
  const day = (n: number) => { const d = new Date(t); d.setDate(d.getDate() + n); return d; };
  if (key === "today") return [iso(t), iso(t)];
  if (key === "yesterday") return [iso(day(-1)), iso(day(-1))];
  if (key === "week") { const s = day(-((t.getDay() + 1) % 7)); return [iso(s), iso(t)]; }
  if (key === "month") return [iso(new Date(t.getFullYear(), t.getMonth(), 1)), iso(t)];
  if (key === "lastmonth") return [iso(new Date(t.getFullYear(), t.getMonth() - 1, 1)), iso(new Date(t.getFullYear(), t.getMonth(), 0))];
  if (key === "year") return [iso(new Date(t.getFullYear(), 0, 1)), iso(t)];
  return ["", ""];
}
export const PERIOD_PRESETS = [["", "الكل"], ["today", "اليوم"], ["yesterday", "أمس"], ["week", "هذا الأسبوع"], ["month", "هذا الشهر"], ["lastmonth", "الشهر الماضي"], ["year", "هذه السنة"]] as const;
