import { LogIn, LogOut, ScrollText, ShieldAlert, ShieldCheck, SquarePen, Plus, Trash2, KeyRound, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Empty } from "@/components/ui/card";
import { ACTION, ACTION_TONE, ENTITY, describe, type AuditRow } from "@/lib/activity-labels";
import { fmtDateTime } from "@/lib/utils";

const ICON: Record<string, LucideIcon> = {
  login: LogIn, logout: LogOut, login_failed: ShieldAlert, insert: Plus, update: SquarePen, delete: Trash2, soft_delete: Trash2,
  pin_reset: KeyRound, password_changed: KeyRound, sessions_revoked: LogOut, permissions_changed: ShieldCheck, user_created: Plus, user_deleted: Trash2, user_archived: Trash2,
};
const TINT: Record<string, string> = {
  ok: "bg-ok-soft text-ok", navy: "bg-navy-soft text-navy", bad: "bg-bad-soft text-bad", warn: "bg-warn-soft text-warn", mute: "bg-mute-soft text-mute", orange: "bg-orange-soft text-orange-hover",
};

/** Timeline of activity rows. `showWho` adds the person's name (for the full log). */
export function ActivityList({ rows, names, showWho = true }: { rows: AuditRow[]; names: Map<string, string>; showWho?: boolean }) {
  if (!rows.length) return <Empty icon={<ScrollText />} title="لا توجد عمليات مسجلة" hint="ستظهر هنا عمليات الدخول والتعديلات فور حدوثها." />;
  return (
    <ul className="px-3 pb-3">
      {rows.map((a) => {
        const tone = ACTION_TONE[a.action] ?? "mute";
        const Icon = ICON[a.action] ?? SquarePen;
        const text = describe(a, names);
        const who = a.user_id ? names.get(a.user_id) ?? "—" : a.entity === "session" ? "غير معروف" : "النظام";
        return (
          <li key={a.id} className="flex items-center gap-3.5 rounded-xl px-3 py-3 transition-colors hover:bg-bg">
            <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${TINT[tone]}`}><Icon className="size-[17px]" strokeWidth={1.75} /></span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <Badge tone={tone}>{ACTION[a.action] ?? a.action}</Badge>
                {a.entity !== "session" && <span className="text-[14.5px] font-semibold">{ENTITY[a.entity] ?? a.entity}</span>}
                {showWho && <span className="text-[14.5px] font-semibold text-navy">{who}</span>}
              </div>
              {text && <div className="mt-0.5 truncate text-sm text-ink-3">{text}</div>}
            </div>
            <span className="shrink-0 text-xs text-ink-3 num">{fmtDateTime(a.at)}</span>
          </li>
        );
      })}
    </ul>
  );
}
