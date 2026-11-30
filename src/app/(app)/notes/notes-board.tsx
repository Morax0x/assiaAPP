"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { BellRing, Check, Globe, Lock, Pencil, Pin, PinOff, Search, Send, StickyNote, Trash2, UserRound } from "lucide-react";
import { toast } from "sonner";
import { ActionDialog, ActionForm } from "@/components/ui/action-form";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Button } from "@/components/ui/button";
import { DateField } from "@/components/ui/date-field";
import { Input, Select, Textarea } from "@/components/ui/form";
import { Empty } from "@/components/ui/card";
import { cn, fmtDate } from "@/lib/utils";
import { createNote, deleteNote, setNoteDone, setNotePinned, updateNote } from "@/modules/notes/actions";

export type Person = { id: string; full_name: string };
export type NoteRow = {
  id: string; title: string | null; body: string; color: string; pinned: boolean;
  visibility: "public" | "private"; assigned_to: string | null; remind_date: string | null; done: boolean;
  created_by: string | null; created_at: string; updated_at: string;
};

const COLORS: Record<string, { label: string; card: string; dot: string }> = {
  plain: { label: "عادي", card: "bg-surface border-line", dot: "bg-surface" },
  yellow: { label: "أصفر", card: "bg-[#fff8dc] border-[#f1e2a6] dark:bg-[#3a3014] dark:border-[#5a4a1c]", dot: "bg-[#f6d860]" },
  green: { label: "أخضر", card: "bg-[#e8f6ec] border-[#c3e6cd] dark:bg-[#12301f] dark:border-[#1f5236]", dot: "bg-[#6cc788]" },
  blue: { label: "أزرق", card: "bg-[#e8f0fb] border-[#c5d8f2] dark:bg-[#15294a] dark:border-[#26457a]", dot: "bg-[#6aa0e8]" },
  rose: { label: "وردي", card: "bg-[#fdecef] border-[#f3c7cf] dark:bg-[#3b1a22] dark:border-[#5c2a36]", dot: "bg-[#ee8aa0]" },
  violet: { label: "بنفسجي", card: "bg-[#f0ebfb] border-[#d8cdf1] dark:bg-[#271f45] dark:border-[#40336f]", dot: "bg-[#a48be0]" },
};

const today = () => new Date().toISOString().slice(0, 10);

function ColorPick({ defaultValue = "plain" }: { defaultValue?: string }) {
  return (
    <div className="flex items-center gap-2" role="radiogroup" aria-label="اللون">
      {Object.entries(COLORS).map(([k, c]) => (
        <label key={k} title={c.label} className="cursor-pointer">
          <input type="radio" name="color" value={k} defaultChecked={k === defaultValue} className="peer sr-only" />
          <span className={cn("block size-6 rounded-full border border-line-strong ring-offset-2 ring-offset-surface transition peer-checked:ring-2 peer-checked:ring-navy", c.dot)} />
        </label>
      ))}
    </div>
  );
}

type Audience = "public" | "private" | "person";

/** Audience (everyone / only me / a colleague), reminder date, colour — shared by the composer and the edit dialog. */
function Options({ people, me, init }: { people: Person[]; me: string; init?: { audience: Audience; person: string; date: string; color: string } }) {
  const [aud, setAud] = React.useState<Audience>(init?.audience ?? "public");
  const others = people.filter((p) => p.id !== me);
  const opts: { k: Audience; label: string; icon: typeof Globe }[] = [
    { k: "public", label: "للجميع", icon: Globe },
    { k: "private", label: "لي فقط", icon: Lock },
    { k: "person", label: "لزميل", icon: UserRound },
  ];
  return (
    <div className="space-y-3">
      <input type="hidden" name="audience" value={aud} />
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-full border border-line bg-bg p-0.5" role="radiogroup" aria-label="لمن الملاحظة">
          {opts.map((o) => (
            <button
              key={o.k} type="button" role="radio" aria-checked={aud === o.k} onClick={() => setAud(o.k)}
              className={cn("flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium transition-colors", aud === o.k ? "bg-navy text-white shadow-sm" : "text-ink-2 hover:text-ink")}
            ><o.icon className="size-3.5" strokeWidth={1.9} />{o.label}</button>
          ))}
        </div>
        {aud === "person" && (
          <Select name="assigned_to" required defaultValue={init?.person ?? ""} className="h-9 w-auto min-w-40 text-sm md:text-sm">
            <option value="" disabled>اختر الزميل</option>
            {others.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
          </Select>
        )}
      </div>
      <p className="text-xs text-ink-3">
        {aud === "public" ? "يراها كل من يستخدم النظام." : aud === "private" ? "لا يراها أحد غيرك." : "يراها أنت والزميل المختار فقط."}
      </p>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <label className="flex items-center gap-2 text-sm text-ink-2">
          <BellRing className="size-4 text-orange" strokeWidth={1.75} /> تذكير بتاريخ
          <DateField name="remind_date" defaultValue={init?.date ?? ""} className="w-40" />
        </label>
        <ColorPick defaultValue={init?.color} />
      </div>
    </div>
  );
}

function Composer({ people, me }: { people: Person[]; me: string }) {
  const [open, setOpen] = React.useState(false);
  const [k, setK] = React.useState(0);
  return (
    <div className="mx-auto mb-6 max-w-3xl rounded-card border border-line bg-surface shadow-[0_1px_3px_rgba(18,26,43,0.04),0_14px_34px_-20px_rgba(18,26,43,0.18)]">
      <ActionForm key={k} action={createNote} submitLabel="حفظ الملاحظة" onSuccess={() => { setOpen(false); setK((x) => x + 1); }} className="p-3">
        {open && <Input name="title" placeholder="العنوان (اختياري)" maxLength={120} className="mb-1 border-0 bg-transparent px-2 text-base font-semibold shadow-none focus:ring-0" />}
        <Textarea
          name="body" placeholder="اكتب ملاحظة أو فكرة أو تذكيراً..." onFocus={() => setOpen(true)}
          className={cn("resize-none border-0 bg-transparent px-2 shadow-none focus:ring-0", open ? "min-h-28" : "min-h-12")}
        />
        {open && <div className="mb-3 mt-2 border-t border-line px-2 pt-3"><Options people={people} me={me} /></div>}
      </ActionForm>
    </div>
  );
}

function Meta({ n, nameOf, me }: { n: NoteRow; nameOf: (id: string | null) => string; me: string }) {
  const overdue = n.remind_date && !n.done && n.remind_date < today();
  const chips: React.ReactNode[] = [];
  if (n.visibility === "public") chips.push(<span key="v" className="inline-flex items-center gap-1"><Globe className="size-3" />عامة</span>);
  else if (n.assigned_to) chips.push(<span key="v" className="inline-flex items-center gap-1"><Send className="size-3" />{n.created_by === me ? `إلى ${nameOf(n.assigned_to)}` : `من ${nameOf(n.created_by)}`}</span>);
  else chips.push(<span key="v" className="inline-flex items-center gap-1"><Lock className="size-3" />خاصة</span>);
  return (
    <div className="mb-2 flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-ink-2">
      {chips.map((c, i) => <span key={i} className="rounded-full bg-black/5 px-2 py-0.5 dark:bg-white/10">{c}</span>)}
      {n.remind_date && (
        <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5", n.done ? "bg-ok-soft text-ok" : overdue ? "bg-bad-soft text-bad" : "bg-orange-soft text-orange-hover")}>
          {n.done ? <Check className="size-3" /> : <BellRing className="size-3" />}<span className="num">{fmtDate(n.remind_date)}</span>
        </span>
      )}
    </div>
  );
}

function NoteCard({ n, people, me, isAdmin, nameOf }: { n: NoteRow; people: Person[]; me: string; isAdmin: boolean; nameOf: (id: string | null) => string }) {
  const router = useRouter();
  const c = COLORS[n.color] ?? COLORS.plain;
  const mine = n.created_by === me || isAdmin;
  const audience: Audience = n.visibility === "public" ? "public" : n.assigned_to ? "person" : "private";
  return (
    <article className={cn("mb-4 break-inside-avoid rounded-card border p-4 shadow-[0_1px_3px_rgba(18,26,43,0.04)] transition-shadow hover:shadow-[0_14px_30px_-16px_rgba(18,26,43,0.3)]", c.card, n.done && "opacity-70")}>
      <Meta n={n} nameOf={nameOf} me={me} />
      <div className="flex items-start gap-2">
        {n.title ? <h3 className={cn("flex-1 text-[15px] font-bold leading-snug", n.done && "line-through")} dir="auto">{n.title}</h3> : <span className="flex-1" />}
        {n.pinned && <Pin className="mt-0.5 size-4 shrink-0 fill-current text-orange" strokeWidth={1.75} />}
      </div>
      {n.body && <p className={cn("whitespace-pre-wrap break-words text-sm leading-7 text-ink-2", n.title && "mt-1.5", n.done && "line-through")} dir="auto">{n.body}</p>}
      <div className="mt-3 flex items-center gap-0.5 border-t border-black/5 pt-2 dark:border-white/10">
        <span className="min-w-0 flex-1 truncate text-xs text-ink-3">{nameOf(n.created_by)} · <span className="num">{fmtDate(n.updated_at)}</span></span>
        {n.remind_date && (
          <Button
            size="icon" variant="ghost" className="size-8" title={n.done ? "إعادة فتح التذكير" : "تمّ"} aria-label={n.done ? "إعادة فتح التذكير" : "تمّ"}
            onClick={async () => { const r = await setNoteDone(n.id, !n.done); if (!r.ok) toast.error(r.error); else router.refresh(); }}
          ><Check className={n.done ? "text-ok" : ""} /></Button>
        )}
        {mine && (
          <>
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
                <Textarea name="body" defaultValue={n.body} className="min-h-32" placeholder="نص الملاحظة" />
                <Options people={people} me={me} init={{ audience, person: n.assigned_to ?? "", date: n.remind_date ?? "", color: n.color }} />
              </div>
            </ActionDialog>
            <ConfirmButton size="icon" variant="ghost" className="size-8" title="حذف الملاحظة" message="ستُحذف هذه الملاحظة نهائياً." action={() => deleteNote(n.id)} confirmLabel="حذف" onDone={() => router.refresh()}>
              <Trash2 className="text-ink-3" />
            </ConfirmButton>
          </>
        )}
      </div>
    </article>
  );
}

const GRID = "columns-1 gap-4 sm:columns-2 xl:columns-3";
type Tab = "all" | "public" | "mine" | "sent" | "received" | "remind";

export function NotesBoard({ rows, people, me, isAdmin }: { rows: NoteRow[]; people: Person[]; me: string; isAdmin: boolean }) {
  const [q, setQ] = React.useState("");
  const [tab, setTab] = React.useState<Tab>("all");
  const nameOf = React.useCallback((id: string | null) => (id === me ? "أنت" : people.find((p) => p.id === id)?.full_name ?? "—"), [people, me]);

  const test: Record<Tab, (n: NoteRow) => boolean> = {
    all: () => true,
    public: (n) => n.visibility === "public",
    mine: (n) => n.visibility === "private" && !n.assigned_to && n.created_by === me,
    sent: (n) => !!n.assigned_to && n.created_by === me,
    received: (n) => n.assigned_to === me && n.created_by !== me,
    remind: (n) => !!n.remind_date,
  };
  const tabs: { k: Tab; label: string }[] = [
    { k: "all", label: "الكل" }, { k: "public", label: "عامة" }, { k: "mine", label: "خاصة بي" },
    { k: "sent", label: "أرسلتها" }, { k: "received", label: "وصلتني" }, { k: "remind", label: "تذكيرات" },
  ];
  const t = q.trim().toLowerCase();
  const list = rows.filter((r) => test[tab](r) && (!t || `${r.title ?? ""} ${r.body}`.toLowerCase().includes(t)));
  const pinned = list.filter((r) => r.pinned);
  const rest = list.filter((r) => !r.pinned);
  const render = (arr: NoteRow[]) => <div className={GRID}>{arr.map((n) => <NoteCard key={n.id} n={n} people={people} me={me} isAdmin={isAdmin} nameOf={nameOf} />)}</div>;

  return (
    <div>
      <Composer people={people} me={me} />
      <div className="mx-auto mb-6 flex max-w-3xl flex-col gap-3 sm:flex-row sm:items-center">
        <div className="-mx-3 flex gap-1 overflow-x-auto px-3 pb-1 sm:mx-0 sm:flex-1 sm:px-0">
          {tabs.map((x) => {
            const n = rows.filter(test[x.k]).length;
            return (
              <button
                key={x.k} type="button" onClick={() => setTab(x.k)}
                className={cn("flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-colors", tab === x.k ? "bg-navy text-white shadow-sm" : "text-ink-2 hover:bg-surface")}
              >{x.label}<span className={cn("rounded-full px-1.5 text-[11px] num", tab === x.k ? "bg-white/20" : "bg-mute-soft text-ink-3")}>{n}</span></button>
            );
          })}
        </div>
        <div className="relative sm:w-56">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" strokeWidth={1.75} />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="بحث" className="h-9 rounded-full ps-9" />
        </div>
      </div>
      {list.length === 0 ? (
        <Empty icon={<StickyNote />} title={rows.length ? "لا توجد ملاحظات هنا" : "لا توجد ملاحظات بعد"} hint={rows.length ? "جرّب تبويباً آخر أو امسح البحث." : "اكتب أول ملاحظة في المربع بالأعلى."} />
      ) : (
        <>
          {pinned.length > 0 && (
            <>
              <div className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-ink-3"><Pin className="size-3.5" /> المثبّتة</div>
              {render(pinned)}
            </>
          )}
          {rest.length > 0 && (
            <>
              {pinned.length > 0 && <div className="mb-3 mt-4 text-xs font-semibold text-ink-3">الأخرى</div>}
              {render(rest)}
            </>
          )}
        </>
      )}
    </div>
  );
}
