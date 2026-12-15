"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { BellOff, FilePlus2, MoreHorizontal, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useContextMenu, type MenuItem } from "@/components/ui/context-menu";
import { DocumentUploader, type DocType } from "@/components/documents/document-uploader";
import { createRenewalTransaction, ignoreDocumentAlert, setFollowup } from "@/modules/documents/actions";

type R = { ok: boolean; error?: string } | { ok: true; data?: unknown } | { ok: false; error: string };

/** The three-dot menu on a home-page reminder: renew, open a renewal transaction, snooze 7 days, or ignore. */
export function DocAlertMenu({ id, clientId, typeId, owner, title, types, canWrite, canTxn }: {
  id: string; clientId: string; typeId: string; owner: string; title: string; types: DocType[]; canWrite: boolean; canTxn: boolean;
}) {
  const router = useRouter();
  const cm = useContextMenu();
  const [busy, setBusy] = React.useState(false);
  const [renew, setRenew] = React.useState(false);

  async function run(fn: () => Promise<R>, ok: string) {
    setBusy(true);
    const r = await fn();
    setBusy(false);
    if (!r.ok) return toast.error((r as { error: string }).error);
    toast.success(ok);
    router.refresh();
  }
  async function toRenewal() {
    setBusy(true);
    const res = await createRenewalTransaction(id);
    setBusy(false);
    if (!res.ok || !res.data) return toast.error(res.ok ? "تعذر الإنشاء" : res.error);
    router.push(`/transactions/${res.data.id}`);
  }

  if (!canWrite && !canTxn) return null;
  return (
    <>
      <Button
        size="icon" variant="ghost" className="shrink-0" aria-label="المزيد" title="المزيد" disabled={busy}
        onClick={(e) => cm.show(e, [
          ...(canWrite ? [{ label: "رفع النسخة المجددة", icon: <RefreshCw />, onSelect: () => setRenew(true) }] : []),
          ...(canTxn ? [{ label: "فتح معاملة تجديد", icon: <FilePlus2 />, onSelect: toRenewal }] : []),
          ...(canWrite ? [
            { label: "ذكّرني بعد 7 أيام", icon: <BellOff />, onSelect: () => run(() => setFollowup(id, "snoozed", 7), "تم التأجيل 7 أيام") },
            { label: "تجاهل", icon: <BellOff />, danger: true, onSelect: () => { if (confirm("سيُحذف تاريخ الانتهاء من هذا المستند ولن يظهر في التنبيهات. متابعة؟")) run(() => ignoreDocumentAlert(id), "تم تجاهل التنبيه"); } },
          ] : []),
        ] as MenuItem[])}
      ><MoreHorizontal /></Button>
      {cm.menu}
      <Dialog open={renew} onOpenChange={setRenew}>
        <DialogContent title="رفع النسخة المجددة" description={`${owner} — ${title}`}>
          {renew && <DocumentUploader types={types} clientId={clientId} renewOf={{ id, typeId }} onDone={() => setRenew(false)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
