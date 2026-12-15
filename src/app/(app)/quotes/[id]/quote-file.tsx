"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, FileText, Paperclip, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { uploadPrivate } from "@/lib/upload";
import { getQuoteAttachmentUrl, removeQuoteAttachment, setQuoteAttachment } from "@/modules/quotes/actions";

/** The office's own ready-made quotation file (PDF or image), an extra option next to the printed one. */
export function QuoteFile({ id, name, canWrite }: { id: string; name: string | null; canWrite: boolean }) {
  const router = useRouter();
  const ref = React.useRef<HTMLInputElement>(null);
  const [busy, setBusy] = React.useState(false);

  async function pick(file: File) {
    setBusy(true);
    try {
      if (file.size > 20 * 1024 * 1024) throw new Error("الملف كبير، الحد 20 ميغابايت");
      const ext = (file.name.split(".").pop() || "pdf").toLowerCase().replace(/[^a-z0-9]/g, "");
      const path = await uploadPrivate(`quotes/${crypto.randomUUID()}.${ext}`, file, file.type || undefined);
      const r = await setQuoteAttachment(id, path, file.name);
      if (!r.ok) throw new Error(r.error);
      toast.success("تم إرفاق العرض");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذر رفع الملف");
    } finally { setBusy(false); }
  }
  async function open() {
    const r = await getQuoteAttachmentUrl(id);
    if (!r.ok || !r.data) return toast.error(r.ok ? "تعذر الفتح" : r.error);
    window.open(r.data.url, "_blank", "noopener");
  }
  async function remove() {
    if (!confirm("إزالة الملف المرفق من هذا العرض؟")) return;
    setBusy(true);
    const r = await removeQuoteAttachment(id);
    setBusy(false);
    if (!r.ok) return toast.error(r.error);
    router.refresh();
  }

  return (
    <div className="space-y-3 p-4">
      {name ? (
        <div className="flex items-center gap-3 rounded-ctl border border-line bg-bg px-3 py-2.5">
          <FileText className="size-5 shrink-0 text-navy" strokeWidth={1.75} />
          <span className="min-w-0 flex-1 truncate text-sm">{name}</span>
          <Button size="sm" variant="outline" onClick={open}><ExternalLink /> فتح</Button>
          {canWrite && <Button size="icon" variant="ghost" aria-label="إزالة" title="إزالة" disabled={busy} onClick={remove}><Trash2 /></Button>}
        </div>
      ) : (
        <p className="text-sm text-ink-3">لم يُرفق ملف. يمكنك رفع عرض سعر جاهز أعددته بنفسك، ويبقى بجانب العرض المطبوع من التطبيق.</p>
      )}
      {canWrite && (
        <>
          <Button variant="outline" disabled={busy} onClick={() => ref.current?.click()}><Paperclip /> {busy ? "جارٍ الرفع..." : name ? "استبدال الملف" : "إرفاق عرض سعر من عندي"}</Button>
          <input ref={ref} type="file" accept="application/pdf,image/*,.doc,.docx" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) pick(f); e.target.value = ""; }} />
        </>
      )}
    </div>
  );
}
