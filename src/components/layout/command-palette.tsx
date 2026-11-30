"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import * as D from "@radix-ui/react-dialog";
import { CornerDownLeft, FileText, Folder, FolderOpen, Loader2, Search, Sparkles, Users, type LucideIcon } from "lucide-react";
import { searchAll, type SearchHit } from "@/modules/search/actions";
import { cn } from "@/lib/utils";

const ICON = { client: Users, transaction: FileText, folder: Folder, document: FolderOpen } as const;
const GROUP = { client: "العملاء", transaction: "المعاملات", folder: "المجلدات", document: "الملفات" } as const;
const TINT = {
  client: "bg-ok-soft text-ok", transaction: "bg-navy-soft text-navy", folder: "bg-warn-soft text-warn", document: "bg-orange-soft text-orange-hover",
} as const;

export type PaletteLink = { href: string; label: string; icon: LucideIcon };

const itemCls = "group flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2.5 text-[14.5px] text-ink outline-none aria-selected:bg-navy-soft";
const headCls = "px-1 py-1.5 [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pb-1.5 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-ink-3";

export function CommandPalette({
  open, onOpenChange, pages = [], actions = [],
}: { open: boolean; onOpenChange: (v: boolean) => void; pages?: PaletteLink[]; actions?: PaletteLink[] }) {
  const router = useRouter();
  const [q, setQ] = React.useState("");
  const [hits, setHits] = React.useState<SearchHit[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [wide, setWide] = React.useState(false);

  React.useEffect(() => {
    const t = setTimeout(async () => {
      if (q.trim().length < 2) { setHits([]); return; }
      setLoading(true);
      try { setHits(await searchAll(q, wide)); } finally { setLoading(false); }
    }, 200);
    return () => clearTimeout(t);
  }, [q, wide]);

  React.useEffect(() => { if (!open) { setQ(""); setHits([]); setWide(false); } }, [open]);

  const term = q.trim();
  const searching = term.length >= 2;
  const go = (href: string) => { onOpenChange(false); router.push(href); };
  const groups = (["client", "folder", "transaction", "document"] as const).map((g) => ({ g, items: hits.filter((h) => h.type === g) })).filter((x) => x.items.length);
  const m = (l: PaletteLink) => l.label.includes(term);
  const pageHits = searching ? pages.filter(m) : pages;
  const actionHits = searching ? actions.filter(m) : actions;
  const nothing = searching && !loading && hits.length === 0 && pageHits.length === 0 && actionHits.length === 0;

  const linkItem = (l: PaletteLink, key: string) => (
    <Command.Item key={key} value={key} onSelect={() => go(l.href)} className={itemCls}>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-mute-soft text-ink-2 group-aria-selected:bg-surface"><l.icon className="size-4" strokeWidth={1.75} /></span>
      <span className="flex-1 truncate">{l.label}</span>
      <CornerDownLeft className="size-3.5 text-ink-3 opacity-0 group-aria-selected:opacity-100" />
    </Command.Item>
  );

  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="dlg-overlay fixed inset-0 z-50 bg-[#0a1c37]/55 backdrop-blur-[3px]" />
        <D.Content className="dlg-content fixed inset-x-3 top-[9dvh] z-50 mx-auto max-w-2xl overflow-hidden rounded-[20px] border border-line bg-surface shadow-[var(--shadow-pop)] outline-none">
          <D.Title className="sr-only">بحث شامل</D.Title>
          <D.Description className="sr-only">ابحث في العملاء والمعاملات والمستندات أو انتقل إلى أي صفحة</D.Description>
          <Command shouldFilter={false} dir="rtl" loop>
            <div className="flex items-center gap-3 border-b border-line px-4">
              {loading ? <Loader2 className="size-5 shrink-0 animate-spin text-navy" strokeWidth={1.75} /> : <Search className="size-5 shrink-0 text-navy" strokeWidth={1.75} />}
              <Command.Input
                value={q}
                onValueChange={setQ}
                placeholder="ابحث عن عميل أو معاملة أو مجلد أو صفحة…"
                className="h-16 w-full bg-transparent text-base outline-none focus:outline-none focus-visible:!outline-none placeholder:text-ink-3/80"
              />
              <kbd className="hidden shrink-0 rounded-md border border-line bg-bg px-1.5 py-0.5 font-sans text-[11px] text-ink-3 sm:block" dir="ltr">Esc</kbd>
            </div>

            <div className="flex items-center gap-2 border-b border-line bg-bg/60 px-4 py-2">
              <button
                type="button" onClick={() => setWide((v) => !v)} aria-pressed={wide}
                className={cn("rounded-lg border px-3 py-1 text-xs font-medium transition-colors", wide ? "border-navy bg-navy text-white" : "border-line bg-surface text-ink-2 hover:border-line-strong")}
              >بحث موسع في أسماء الملفات</button>
              <span className="text-xs text-ink-3">{searching ? "النتائج تتحدّث أثناء الكتابة" : "اكتب حرفين على الأقل للبحث"}</span>
            </div>

            <Command.List className="max-h-[52dvh] overflow-y-auto overscroll-contain p-2">
              {nothing && (
                <div className="px-3 py-12 text-center">
                  <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl border border-line bg-bg text-ink-3"><Search className="size-5" strokeWidth={1.5} /></div>
                  <div className="text-[15px] font-semibold text-ink-2">لا توجد نتائج لـ «{term}»</div>
                  <div className="mt-1 text-sm text-ink-3">جرّب كلمة أقصر، أو فعّل «بحث موسع».</div>
                </div>
              )}

              {groups.map(({ g, items }) => (
                <Command.Group key={g} heading={GROUP[g]} className={headCls}>
                  {items.map((h) => {
                    const Icon = ICON[h.type];
                    return (
                      <Command.Item key={h.type + h.id} value={h.type + h.id} onSelect={() => go(h.href)} className={itemCls}>
                        <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", TINT[h.type])}><Icon className="size-4" strokeWidth={1.75} /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{h.title}</span>
                          {h.sub && <span className="block truncate text-xs text-ink-3">{h.sub}</span>}
                        </span>
                        <CornerDownLeft className="size-3.5 shrink-0 text-ink-3 opacity-0 group-aria-selected:opacity-100" />
                      </Command.Item>
                    );
                  })}
                </Command.Group>
              ))}

              {actionHits.length > 0 && (
                <Command.Group heading="إجراءات سريعة" className={headCls}>{actionHits.map((l) => linkItem(l, "a" + l.href))}</Command.Group>
              )}
              {pageHits.length > 0 && (
                <Command.Group heading={searching ? "الصفحات" : "انتقال سريع"} className={headCls}>{pageHits.map((l) => linkItem(l, "p" + l.href))}</Command.Group>
              )}
            </Command.List>

            <div className="flex items-center justify-between gap-3 border-t border-line bg-bg/60 px-4 py-2.5">
              <button
                onClick={() => go(term ? `/search?q=${encodeURIComponent(term)}` : "/search")}
                className="flex items-center gap-2 text-xs font-medium text-ink-2 transition-colors hover:text-navy"
              >
                <Sparkles className="size-3.5 text-orange" strokeWidth={1.75} /> بحث متقدم بالكتابة أو الصوت{term ? `: «${term}»` : ""}
              </button>
              <span className="hidden items-center gap-3 text-[11px] text-ink-3 sm:flex">
                <span className="flex items-center gap-1"><kbd className="rounded border border-line bg-surface px-1 font-sans">↑↓</kbd> تنقّل</span>
                <span className="flex items-center gap-1"><kbd className="rounded border border-line bg-surface px-1 font-sans">↵</kbd> فتح</span>
              </span>
            </div>
          </Command>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
