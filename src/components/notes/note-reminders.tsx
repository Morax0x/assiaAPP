"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BellRing, Check, StickyNote } from "lucide-react";
import { toast } from "sonner";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { fmtDate } from "@/lib/utils";
import { setNoteDone } from "@/modules/notes/actions";

export type NoteReminder = { id: string; title: string | null; body: string; remind_date: string };

/** Notes that carry a reminder date, listed with the other alerts. */
export function NoteReminders({ rows }: { rows: NoteReminder[] }) {
  const router = useRouter();
  if (!rows.length) return null;
  const today = new Date().toISOString().slice(0, 10);
  return (
    <Card className="mb-4">
      <CardHeader title="تذكيرات من ملاحظاتك" action={<Button asChild variant="ghost" size="sm"><Link href="/notes">الملاحظات</Link></Button>} />
      <ul className="divide-y divide-line">
        {rows.map((n) => {
          const late = n.remind_date < today;
          const due = n.remind_date === today;
          return (
            <li key={n.id} className="flex items-center gap-3 px-4 py-3">
              <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${late ? "bg-bad-soft text-bad" : due ? "bg-orange-soft text-orange" : "bg-navy-soft text-navy"}`}>
                {late || due ? <BellRing className="size-4" strokeWidth={1.75} /> : <StickyNote className="size-4" strokeWidth={1.75} />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium" dir="auto">{n.title || n.body.slice(0, 80)}</div>
                {n.title && n.body && <div className="truncate text-xs text-ink-3" dir="auto">{n.body.slice(0, 100)}</div>}
              </div>
              <Badge tone={late ? "bad" : due ? "orange" : "navy"}>{late ? "متأخر" : due ? "اليوم" : "قادم"} · <span className="num">{fmtDate(n.remind_date)}</span></Badge>
              <Button
                size="icon" variant="ghost" aria-label="تمّ" title="تمّ"
                onClick={async () => { const r = await setNoteDone(n.id, true); if (!r.ok) toast.error(r.error); else router.refresh(); }}
              ><Check /></Button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
