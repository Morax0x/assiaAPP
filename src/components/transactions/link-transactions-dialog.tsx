"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Link2, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { linkTransactionsToClient } from "@/modules/transactions/actions";
import { fmtDate, money } from "@/lib/utils";

export type LinkableTxn = { id: string; ref_no: string; title: string; client_name: string; created_at: string; total: number };

const AR = "٠١٢٣٤٥٦٧٨٩";
const norm = (s: string) => s.replace(/[ً-ٰٟـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[٠-٩]/g, (d) => String(AR.indexOf(d))).toLowerCase();

/** Pick the latest transactions of other clients and file them under this client (e.g. a company). */
export function LinkTransactionsDialog({ clientId, clientName, txns }: { clientId: string; clientName: string; txns: LinkableTxn[] }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState("");
  const [picked, setPicked] = React.useState<Set<string>>(new Set());
  const [busy, setBusy] = React.useState(false);
  const list = React.useMemo(() => {
    const t = norm(q.trim());
    return (t ? txns.filter((x) => norm(`${x.ref_no} ${x.title} ${x.client_name}`).includes(t)) : txns).slice(0, 80);
  }, [txns, q]);
  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  async function go() {
    setBusy(true);
    const r = await linkTransactionsToClient(clientId, [...picked]);
    setBusy(false);
    if (!r.ok) return toast.error(r.error);
    toast.success(`رُبطت ${r.data?.linked ?? picked.size} معاملة بـ «${clientName}»`);
    setOpen(false); setPicked(new Set()); setQ("");
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="outline"><Link2 /> ربط معاملات موجودة</Button></DialogTrigger>
      <DialogContent title="ربط معاملات بهذا الملف" description={`اختر المعاملات التي تخص «${clientName}»، وتنتقل إلى ملفه مع دفعاتها.`}>
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث برقم المعاملة أو العنوان أو اسم العميل" className="h-10 w-full rounded-ctl border border-line bg-bg ps-9 pe-3 text-[15px]" />
          </div>
          <ul className="max-h-[50dvh] divide-y divide-line overflow-y-auto rounded-card border border-line">
            {list.map((t) => (
              <li key={t.id}>
                <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-bg">
                  <input type="checkbox" checked={picked.has(t.id)} onChange={() => toggle(t.id)} className="size-5 accent-navy" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium" dir="auto">{t.title}</div>
                    <div className="truncate text-xs text-ink-3"><span className="num">{t.ref_no}</span> · {t.client_name} · <span className="num">{fmtDate(t.created_at)}</span></div>
                  </div>
                  <span className="text-sm num">{money(t.total)}</span>
                </label>
              </li>
            ))}
            {list.length === 0 && <li className="px-3 py-6 text-center text-sm text-ink-3">لا توجد معاملات</li>}
          </ul>
          <div className="flex justify-end"><Button onClick={go} disabled={busy || picked.size === 0}>{busy ? "جارٍ الربط..." : `ربط ${picked.size || ""} معاملة`}</Button></div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
