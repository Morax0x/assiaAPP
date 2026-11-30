"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { EyeOff } from "lucide-react";
import { toast } from "sonner";
import { hideFromDashboard, showOnDashboard } from "@/modules/treasury/actions";

/** Owner only: removes one movement from this list (it stays in the treasury and the books). */
export function LedgerHideButton({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  return (
    <button
      type="button" disabled={pending} title="إخفاء من هذه القائمة" aria-label="إخفاء من هذه القائمة"
      className="rounded-lg p-2 text-ink-3 transition-colors hover:bg-mute-soft hover:text-ink disabled:opacity-50"
      onClick={() => start(async () => {
        const r = await hideFromDashboard(id);
        if (!r.ok) { toast.error(r.error); return; }
        router.refresh();
        toast("تم إخفاء الحركة من الرئيسية", {
          description: "تبقى في الخزينة وفي الحسابات كما هي.",
          action: { label: "تراجع", onClick: async () => { await showOnDashboard(id); router.refresh(); } },
        });
      })}
    ><EyeOff className="size-4" strokeWidth={1.75} /></button>
  );
}
