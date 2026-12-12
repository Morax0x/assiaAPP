"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Trash2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { purgeRecord, restoreRecord } from "@/modules/settings/trash";

export function RestoreButton({ table, id }: { table: "clients" | "transactions" | "documents"; id: string }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  return (
    <div className="flex items-center gap-2">
      {table !== "transactions" && (
        <ConfirmButton size="sm" variant="danger" title="حذف نهائي" confirmLabel="احذف نهائياً" message="سيُمسح نهائياً مع ملفاته ولا يمكن استرجاعه." action={() => purgeRecord(table, id)}><Trash2 /> حذف نهائي</ConfirmButton>)}
    <Button
      size="sm" variant="outline" disabled={pending}
      onClick={() => start(async () => {
        const r = await restoreRecord(table, id);
        if (!r.ok) { toast.error(r.error); return; }
        toast.success("تم الاسترجاع");
        router.refresh();
      })}
    >
      <Undo2 /> استرجاع
    </Button>
    </div>
  );
}
