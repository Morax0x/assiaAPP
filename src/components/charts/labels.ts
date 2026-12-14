/** Short axis labels. Built by hand (not Intl in Arabic) so "7/9" never gets flipped to "9/7" inside right-to-left text. */
export function chartLabel(iso: string, mode: "day" | "week" | "month") {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (mode === "month") return `${new Intl.DateTimeFormat("ar-AE-u-nu-latn", { month: "short" }).format(new Date(Date.UTC(y, m - 1, 1)))} ${String(y).slice(2)}`;
  return `${d}/${m}`;
}
