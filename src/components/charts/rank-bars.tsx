import Link from "next/link";
import { cn, money } from "@/lib/utils";

export type RankItem = { label: string; value: number; sub?: string; href?: string; color?: string };

/**
 * A ranked list with a proportional bar behind each row and its share of the total.
 * Plain HTML on purpose: Arabic names read and wrap correctly, and it prints cleanly.
 */
export function RankBars({ items, color = "var(--color-navy)", showShare = true }: { items: RankItem[]; color?: string; showShare?: boolean }) {
  const rows = items.filter((i) => i.value > 0);
  const max = Math.max(...rows.map((r) => r.value), 1);
  const total = rows.reduce((a, r) => a + r.value, 0) || 1;
  return (
    <ul className="space-y-3.5 px-5 pb-5 pt-1">
      {rows.map((r) => {
        const body = (
          <>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="flex min-w-0 items-baseline gap-1.5"><span className="truncate font-medium" dir="auto">{r.label}</span>{r.sub && <span className="shrink-0 text-xs text-ink-3">{r.sub}</span>}</span>
              <span className="shrink-0"><b className="num font-semibold">{money(r.value, "")}</b>{showShare && <span className="num ms-2 text-xs text-ink-3">{((r.value / total) * 100).toFixed(0)}%</span>}</span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-mute-soft">
              <div className="h-full rounded-full" style={{ width: `${Math.max(2, (r.value / max) * 100)}%`, background: r.color ?? color }} />
            </div>
          </>
        );
        return <li key={r.label}>{r.href ? <Link href={r.href} className={cn("block rounded-md transition-opacity hover:opacity-80")}>{body}</Link> : body}</li>;
      })}
    </ul>
  );
}
