"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Pencil, Pin, PinOff, Search, StickyNote, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ActionDialog, ActionForm } from "@/components/ui/action-form";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/form";
import { Empty } from "@/components/ui/card";
import { cn, fmtDate } from "@/lib/utils";
import { createNote, deleteNote, setNotePinned, updateNote } from "@/modules/notes/actions";

export type NoteRow = {
  id: string; title: string | null; body: string; color: string; pinned: boolean;
  created_at: string; updated_at: string; profiles: { full_name: string } | null;
};

const COLORS: Record<string, { label: string; card: string; dot: string }> = {
  plain: { label: "عادي", card: "bg-surface border-line", dot: "bg-surface" },
  yellow: { label: "أصفر", card: "bg-[#fff8dc] border-[#f1e2a6] dark:bg-[#3a3014] dark:border-[#5a4a1c]", dot: "bg-[#f6d860]" },
  green: { label: "أخضر", card: "bg-[#e8f6ec] border-[#c3e6cd] dark:bg-[#12301f] dark:border-[#1f5236]", dot: "bg-[#6cc788]" },
  blue: { label: "أزرق", card: "bg-[#e8f0fb] border-[#c5d8f2] dark:bg-[#15294a] dark:border-[#26457a]", dot: "bg-[#6aa0e8]" },
  rose: { label: "وردي", card: "bg-[#fdecef] border-[#f3c7cf] dark:bg-[#3b1a22] dark:border-[#5c2a36]", dot: "bg-[#ee8aa0]" },
  violet: { label: "بنفسجي", card: "bg-[#f0ebfb] border-[#d8cdf1] dark:bg-[#271f45] dark:border-[#40336f]", dot: "bg-[#a48be0]" },
};

function ColorPick({ defaultValue = "plain" }: { defaultValue?: string }) {
  return (
    <div className="flex items-center gap-2" role="radiogroup" aria-label="اللون">
      {Object.entries(COLORS).map(([k, c]) => (
        <label key={k} title={c.label} className="cursor-pointer">
          <input type="radio" name="color" value={k} defaultChecked={k === defaultValue} className="peer sr-only" />
          <span className={cn("block size-7 rounded-full border border-line-strong ring-offset-2 ring-offset-surface transition peer-checked:ring-2 peer-checked:ring-navy", c.dot)} />
        </label>
      ))}
    </div>
  );
}

function Composer() {
  const [open, setOpen] = React.useState(false);
  return (
    <div className="mx-auto mb-6 max-w-2xl rounded-card border border-line bg-surface shadow-[0_1px_3px_rgba(18,26,43,0.04),0_10px_30px_-18px_rgba(18,26,43,0.14)]">
      <ActionForm action={createNote} submitLabel="حفظ الملاحظة" onSuccess={() => setOpen(false)} className="p-3">
        {open && <Input name="title" placeholder="العنوان (اختياري)" maxLength={120} className="mb-2 border-0 bg-transparent px-2 text-base font-semibold shadow-none focus:ring-0" />}
        <Textarea
          name="body" placeholder="اكتب ملاحظة..." onFocus={() => setOpen(true)}
          className={cn("resize-none border-0 bg-transparent px-2 shadow-none focus:ring-0", open ? "min-h-28" : "min-h-12")}
        />
        {open && <div className="mb-3 mt-1 px-2"><ColorPick /></div>}
      </ActionForm>
    </div>
  );
}

function NoteCard({ n }: { n: NoteRow }) {
  const router = useRouter();
  const c = COLORS[n.color] ?? COLORS.plain;
  return (
    <article className={cn("mb-4 break-inside-avoid rounded-card border p-4 shadow-[0_1px_3px_rgba(18,26,43,0.04)] transition-shadow hover:shadow-[0_14px_30px_-16px_rgba(18,26,43,0.3)]", c.card)}>
      <div className="flex items-start gap-2">
        {n.title ? <h3 className="flex-1 text-[15px] font-bold leading-snug" dir="auto">{n.title}</h3> : <span className="flex-1" />}
        {n.pinned && <Pin className="mt-0.5 size-4 shrink-0 fill-current text-orange" strokeWidth={1.75} />}
      </div>
      {n.body && <p className={cn("whitespace-pre-wrap break-words text-sm leading-7 text-ink-2", n.title && "mt-1.5")} dir="auto">{n.body}</p>}
      <div className="mt-3 flex items-center gap-1 border-t border-black/5 pt-2 dark:border-white/10">
        <span className="min-w-0 flex-1 truncate text-xs text-ink-3">{n.profiles?.full_name ? `${n.profiles.full_name} · ` : ""}<span className="num">{fmtDate(n.updated_at)}</span></span>
        <Button
          size="icon" variant="ghost" className="size-8" aria-label={n.pinned ? "إلغاء التثبيت" : "تثبيت"} title={n.pinned ? "إلغاء التثبيت" : "تثبيت"}
          onClick={async () => { const r = await setNotePinned(n.id, !n.pinned); if (!r.ok) toast.error(r.error); else router.refresh(); }}
        >{n.pinned ? <PinOff /> : <Pin />}</Button>
        <ActionDialog
          title="تعديل الملاحظة" submitLabel="حفظ" action={(fd) => updateNote(n.id, fd)}
          trigger={<Pencil />} triggerProps={{ variant: "ghost", size: "icon", className: "size-8", title: "تعديل" }}
        >
          <div className="space-y-3">
            <Input name="title" defaultValue={n.title ?? ""} placeholder="العنوان (اختياري)" maxLength={120} />
            <Textarea name="body" defaultValue={n.body} className="min-h-40" placeholder="نص الملاحظة" />
            <ColorPick defaultValue={n.color} />
          </div>
        </ActionDialog>
        <ConfirmButton size="icon" variant="ghost" className="size-8" title="حذف الملاحظة" message="ستُحذف هذه الملاحظة نهائياً." action={() => deleteNote(n.id)} confirmLabel="حذف" onDone={() => router.refresh()}>
          <Trash2 className="text-ink-3" />
        </ConfirmButton>
      </div>
    </article>
  );
}

const GRID = "columns-1 gap-4 sm:columns-2 xl:columns-3 2xl:columns-4";

export function NotesBoard({ rows }: { rows: NoteRow[] }) {
  const [q, setQ] = React.useState("");
  const t = q.trim().toLowerCase();
  const list = t ? rows.filter((r) => `${r.title ?? ""} ${r.body}`.toLowerCase().includes(t)) : rows;
  const pinned = list.filter((r) => r.pinned);
  const rest = list.filter((r) => !r.pinned);
  return (
    <div>
      <Composer />
      {rows.length > 0 && (
        <div className="relative mx-auto mb-6 max-w-2xl">
          <Search className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-3" strokeWidth={1.75} />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث في الملاحظات" className="ps-10" />
        </div>
      )}
      {list.length === 0 ? (
        <Empty icon={<StickyNote />} title={rows.length ? "لا توجد ملاحظات مطابقة" : "لا توجد ملاحظات بعد"} hint={rows.length ? undefined : "اكتب أول ملاحظة في المربع بالأعلى."} />
      ) : (
        <>
          {pinned.length > 0 && (
            <>
              <div className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-ink-3"><Pin className="size-3.5" /> المثبّتة</div>
              <div className={GRID}>{pinned.map((n) => <NoteCard key={n.id} n={n} />)}</div>
            </>
          )}
          {rest.length > 0 && (
            <>
              {pinned.length > 0 && <div className="mb-3 mt-4 text-xs font-semibold text-ink-3">الأخرى</div>}
              <div className={GRID}>{rest.map((n) => <NoteCard key={n.id} n={n} />)}</div>
            </>
          )}
        </>
      )}
    </div>
  );
}
