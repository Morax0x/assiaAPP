"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BellOff, CheckCheck, FilePlus2, MoreHorizontal, RefreshCw, ShieldCheck } from "lucide-react";
import { useContextMenu, type MenuItem } from "@/components/ui/context-menu";
import { toast } from "sonner";
import { Badge, STATUS_TONE } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, Empty } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { DocumentUploader, type DocType } from "@/components/documents/document-uploader";
import { DocumentPreviewButton } from "@/components/documents/document-preview";
import { createRenewalTransaction, ignoreDocumentAlert, setFollowup } from "@/modules/documents/actions";
import { BUCKET_LABEL, FOLLOWUP_LABEL } from "@/lib/permissions";
import { cn, daysLabel, fmtDate } from "@/lib/utils";

export type AlertRow = {
  id: string; client_id: string; client_name: string; client_phone: string | null; client_whatsapp: string | null;
  type_id: string; type_name: string; title: string; expiry_date: string; days_left: number; bucket: string;
  followup: string; snoozed_until: string | null; notified_at: string | null;
  owner_name: string; owner_hint: string;
};

const TABS = [
  { key: "all", label: "الكل" },
  { key: "expired", label: BUCKET_LABEL.expired },
  { key: "critical", label: BUCKET_LABEL.critical },
  { key: "upcoming", label: BUCKET_LABEL.upcoming },
  { key: "valid", label: BUCKET_LABEL.valid },
] as const;

export function AlertsBoard({ rows, types, canWrite, canTxn }: { rows: AlertRow[]; types: DocType[]; canWrite: boolean; canTxn: boolean }) {
  const router = useRouter();
  const [tab, setTab] = React.useState<(typeof TABS)[number]["key"]>("all");
  const [renew, setRenew] = React.useState<AlertRow | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);
  const cm = useContextMenu();

  const today = new Date().toISOString().slice(0, 10);
  const isSnoozed = (r: AlertRow) => !!r.snoozed_until && r.snoozed_until > today;
  const counts = (k: string) => (k === "all" ? rows.length : rows.filter((r) => r.bucket === k).length);
  const [more, setMore] = React.useState(false);
  const matching = rows.filter((r) => tab === "all" || r.bucket === tab);
  // "All" starts with what needs attention within 30 days; the rest waits behind a button
  const hidden = tab === "all" && !more ? matching.filter((r) => r.days_left > 30) : [];
  const list = tab === "all" && !more ? matching.filter((r) => r.days_left <= 30) : matching;

  async function run(id: string, fn: () => Promise<{ ok: boolean; error?: string } | { ok: true; data?: unknown } | { ok: false; error: string }>, ok = "تم") {
    setBusy(id);
    const r = await fn();
    setBusy(null);
    if (!r.ok) return toast.error((r as { error: string }).error);
    toast.success(ok);
    router.refresh();
  }

  async function toRenewal(r: AlertRow) {
    setBusy(r.id);
    const res = await createRenewalTransaction(r.id);
    setBusy(null);
    if (!res.ok || !res.data) return toast.error(res.ok ? "تعذر الإنشاء" : res.error);
    router.push(`/transactions/${res.data.id}`);
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => { setTab(t.key); setMore(false); }}
            className={cn(
              "flex h-9 shrink-0 items-center gap-2 rounded-ctl border px-3 text-sm",
              tab === t.key ? "border-navy bg-navy text-white" : "border-line bg-surface text-ink-2 hover:bg-bg",
            )}
          >
            {t.label}
            <span className={cn("rounded-full px-1.5 text-[11px] num", tab === t.key ? "bg-white/20" : "bg-mute-soft")}>{counts(t.key)}</span>
          </button>
        ))}
      </div>

      <Card>
        {list.length === 0 ? (
          <Empty icon={<ShieldCheck />} title={hidden.length ? "لا يوجد ما ينتهي خلال 30 يوماً" : "لا توجد مستندات في هذا القسم"} />
        ) : (
          <ul className="divide-y divide-line">
            {list.map((r) => (
              <li key={r.id} className={cn("px-4 py-3.5", (isSnoozed(r) || r.followup === "client_notified") && "opacity-55")}>
                <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
                  <div className="min-w-0 flex-1">
                    <Link href={`/clients/${r.client_id}`} className="text-sm font-semibold hover:text-navy">{r.owner_name}</Link>
                    {r.owner_hint && <span className="ms-2 text-xs text-ink-3">{r.owner_hint}</span>}
                    <div className="mt-0.5 text-sm text-ink-2">{r.type_name} — {r.title}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-3">
                      <span>ينتهي <span className="num">{fmtDate(r.expiry_date)}</span></span>
                      <span>·</span>
                      <span>{FOLLOWUP_LABEL[r.followup]}{r.followup === "snoozed" && r.snoozed_until ? ` حتى ${fmtDate(r.snoozed_until)}` : ""}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={STATUS_TONE[r.bucket]}>{BUCKET_LABEL[r.bucket]}</Badge>
                    <span className={cn("min-w-20 text-end text-sm font-medium", r.days_left < 0 ? "text-bad" : r.days_left <= 14 ? "text-warn" : "text-ink-2")}>{daysLabel(r.days_left)}</span>
                  </div>
                </div>
                <div className="mt-2.5 flex items-center gap-1.5">
                  <DocumentPreviewButton id={r.id} />
                  {canWrite && <Button size="sm" variant="outline" disabled={busy === r.id} onClick={() => run(r.id, () => setFollowup(r.id, "client_notified"), "سُجّل إبلاغ العميل")}><CheckCheck /> أبلغتُ العميل</Button>}
                  <Button
                    size="icon" variant="ghost" className="ms-auto" aria-label="المزيد" title="المزيد"
                    disabled={busy === r.id || !(canWrite || canTxn)}
                    onClick={(e) => cm.show(e, [
                      ...(canWrite ? [{ label: "رفع النسخة المجددة", icon: <RefreshCw />, onSelect: () => setRenew(r) }] : []),
                      ...(canTxn ? [{ label: "فتح معاملة تجديد", icon: <FilePlus2 />, onSelect: () => toRenewal(r) }] : []),
                      ...(canWrite ? [
                        { label: "ذكّرني بعد 7 أيام", icon: <BellOff />, onSelect: () => run(r.id, () => setFollowup(r.id, "snoozed", 7), "تم التأجيل 7 أيام") },
                        { label: "تجاهل", icon: <BellOff />, danger: true, onSelect: () => { if (confirm("سيُحذف تاريخ الانتهاء من هذا المستند ولن يظهر في التنبيهات. متابعة؟")) run(r.id, () => ignoreDocumentAlert(r.id), "تم تجاهل التنبيه"); } },
                      ] : []),
                    ] as MenuItem[])}
                  ><MoreHorizontal /></Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {hidden.length > 0 && (
          <button type="button" onClick={() => setMore(true)} className="flex w-full items-center justify-center gap-2 border-t border-line px-4 py-3 text-sm font-medium text-ink-2 transition-colors hover:bg-bg hover:text-navy">
            تحميل المزيد · {hidden.length} — مستندات تنتهي بعد أكثر من 30 يوماً
          </button>
        )}
      </Card>

      {cm.menu}
      <Dialog open={!!renew} onOpenChange={(o) => !o && setRenew(null)}>
        <DialogContent title="رفع النسخة المجددة" description={renew ? `${renew.owner_name} — ${renew.title}` : undefined}>
          {renew && <DocumentUploader types={types} clientId={renew.client_id} renewOf={{ id: renew.id, typeId: renew.type_id }} onDone={() => setRenew(null)} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
