"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, Check, Copy, Download, Ellipsis, ExternalLink, History, FolderPlus, Pencil, RefreshCw, Scissors, ClipboardPaste, Upload, MousePointerClick, ChevronLeft, ChevronRight, FileText, Folder, FolderOpen, Image as ImageIcon, Search, Handshake, LayoutGrid, List as ListIcon, SlidersHorizontal, Table2, Trash2, User, Users, X } from "lucide-react";
import { Badge, STATUS_TONE } from "@/components/ui/badge";
import { Card, Empty } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { deleteClientFolders, deleteDocuments, deleteFolderPaths, getSignedUrl, copyItems, moveFoldersToSection, moveItems, renameFolder, setClientsKind } from "@/modules/documents/actions";
import { ShareDialog } from "@/components/share/share-dialog";
import { ConvertToClientDialog } from "@/components/documents/convert-to-client-dialog";
import { DocumentPreviewButton } from "@/components/documents/document-preview";
import { DocumentUploader } from "@/components/documents/document-uploader";
import { DocumentEditDialog } from "@/components/documents/document-edit-dialog";
import { NewFolderDialog } from "@/components/documents/new-folder-dialog";
import { useContextMenu, type MenuItem } from "@/components/ui/context-menu";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { MoveDocumentsDialog, type MoveTarget } from "@/components/documents/move-documents-dialog";
import { BUCKET_LABEL } from "@/lib/permissions";
import { daysLabel, fmtDate } from "@/lib/utils";

export type LibVersion = { id: string; group_id: string; expiry_date: string | null; created_at: string };
export type LibDoc = {
  id: string; group_id?: string; client_id: string; transaction_id: string | null; title: string; issue_date: string | null; expiry_date: string | null;
  mime_type: string; size_bytes: number; created_at: string; type_id: string; type_name: string; client_name: string; client_kind: string;
  client_parent_id: string | null; folder: string | null; tag: string | null; txn_ref: string | null;
};

function bucket(expiry: string | null, critical: number) {
  if (!expiry) return null;
  const days = Math.ceil((new Date(expiry + "T00:00:00").getTime() - new Date().setHours(0, 0, 0, 0)) / 86400000);
  return { days, key: days < 0 ? "expired" : days <= critical ? "critical" : days <= 90 ? "upcoming" : "valid" };
}
const size = (b: number) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

const KINDS = [
  { key: "individual", label: "أفراد", icon: User },
  { key: "company", label: "شركات", icon: Building2 },
  { key: "sponsor", label: "كفلاء", icon: Handshake },
] as const;
const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const norm = (s: string) => s.replace(/[ً-ٰٟـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d))).toLowerCase();
const KIND_LABEL: Record<string, string> = { individual: "أفراد", company: "شركات", sponsor: "كفلاء" };

/** Location in the folder tree. Parts: "k:<kind>", "c:<clientId>", "e" (the employees folder of a company), "d:<folder name>". */
type Loc = string[];

function FolderTile({ icon: Icon, name, count, alert, dim, hint, onClick, sel, ctx }: { ctx?: React.HTMLAttributes<HTMLButtonElement>; icon: typeof Folder; name: string; hint?: string; sel?: { on: boolean; toggle: () => void }; count: number; alert?: { expired: number; critical: number }; dim?: boolean; onClick: () => void }) {
  return (
    <button
      type="button" onClick={sel ? sel.toggle : onClick} {...ctx}
      className={`group flex min-h-[72px] items-center gap-3 rounded-card border bg-surface p-3 text-start shadow-sm transition hover:-translate-y-px hover:border-navy/40 hover:shadow-md ${sel?.on ? "border-navy bg-navy-soft" : "border-line"} ${dim ? "opacity-60" : ""}`}
    >
      {sel && <span className={`flex size-6 shrink-0 items-center justify-center rounded-md border-2 ${sel.on ? "border-navy bg-navy text-white" : "border-line-strong bg-surface"}`}>{sel.on && <Check className="size-4" strokeWidth={3} />}</span>}
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-navy-soft text-navy"><Icon className="size-6" strokeWidth={1.6} /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold" dir="auto">{name}</span>
        {hint && <span className="block truncate text-xs text-ink-3" dir="auto">{hint}</span>}
        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-ink-3">
          <span><b className="num">{count}</b> مستند</span>
          {alert && alert.expired > 0 && <span className="font-medium text-bad"><span className="num">{alert.expired}</span> منتهي</span>}
          {alert && alert.critical > 0 && <span className="font-medium text-warn"><span className="num">{alert.critical}</span> قارب</span>}
        </span>
      </span>
      {!sel && <ChevronLeft className="size-4 shrink-0 text-ink-3 transition group-hover:-translate-x-0.5 rtl:rotate-0" strokeWidth={1.75} />}
    </button>
  );
}

export function DocumentsLibrary({
  docs, types, critical, canWrite, canMove, canOpen, canDelete, canDeleteClients, canConvert, canCreateClient, folderRows, moveTargets, initialQ, initialOpen, canShare, lockClientId, versions,
}: { lockClientId?: string; versions?: LibVersion[]; initialQ?: string; initialOpen?: { clientId: string; dirs: string[] }; canShare?: boolean; docs: LibDoc[]; types: { id: string; name: string }[]; critical: number; canWrite: boolean; canMove: boolean; canOpen: boolean; canDelete: boolean; canDeleteClients: boolean; canConvert: boolean; canCreateClient: boolean; folderRows: { client_id: string; path: string }[]; moveTargets: MoveTarget[] }) {
  const [q, setQ] = React.useState(initialQ ?? "");
  const [type, setType] = React.useState("");
  const [status, setStatus] = React.useState("");
  const [tag, setTag] = React.useState("");
  const [panel, setPanel] = React.useState(false);
  const [shown, setShown] = React.useState(24);
  const [wide, setWide] = React.useState(false);
  const [selecting, setSelecting] = React.useState(false);
  const [pickedDocs, setPickedDocs] = React.useState<Set<string>>(new Set());
  const [pickedFolders, setPickedFolders] = React.useState<Map<string, string[]>>(new Map());
  const [pickedClients, setPickedClients] = React.useState<Set<string>>(new Set());
  const companies = React.useMemo(() => moveTargets.filter((t) => t.kind === "company" && !t.parent_id).map((t) => ({ id: t.id, name: t.name })), [moveTargets]);
  const allPicked = React.useMemo(() => { const s = new Set(pickedDocs); pickedFolders.forEach((ids) => ids.forEach((i) => s.add(i))); return s; }, [pickedDocs, pickedFolders]);
  const subFolders = React.useMemo(() => [...pickedFolders.keys()].filter((k) => k.startsWith("d")).map((k) => ({ clientId: k.slice(1, 37), path: k.slice(38).replace(/^\//, "") })), [pickedFolders]);
  const shareDocs = React.useMemo(() => docs.filter((d) => allPicked.has(d.id) || pickedClients.has(d.client_id)).map((d) => ({ id: d.id, title: d.title })), [docs, allPicked, pickedClients]);
  const stopSelecting = () => { setSelecting(false); setPickedDocs(new Set()); setPickedFolders(new Map()); setPickedClients(new Set()); };
  const toggleDoc = (id: string) => setPickedDocs((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const folderSel = (key: string, ids: string[], clientId?: string | string[]) => selecting ? { on: pickedFolders.has(key), toggle: () => {
    const on = pickedFolders.has(key);
    setPickedFolders((m) => { const n = new Map(m); if (n.has(key)) n.delete(key); else n.set(key, ids); return n; });
    if (clientId) {
      const list = Array.isArray(clientId) ? clientId : [clientId];
      setPickedClients((c) => { const n = new Set(c); list.forEach((x) => { if (on) n.delete(x); else n.add(x); }); return n; });
    }
  } } : undefined;
  const docBox = (id: string) => selecting ? (
    <button type="button" onClick={() => toggleDoc(id)} aria-label="تحديد" className={`flex size-6 shrink-0 items-center justify-center rounded-md border-2 ${pickedDocs.has(id) || allPicked.has(id) ? "border-navy bg-navy text-white" : "border-line-strong bg-surface"}`}>{(pickedDocs.has(id) || allPicked.has(id)) && <Check className="size-4" strokeWidth={3} />}</button>
  ) : null;
  const [view, setView] = React.useState<"cards" | "list" | "table">("cards");
  React.useEffect(() => { try { const v = localStorage.getItem("docview"); if (v === "cards" || v === "list" || v === "table") setView(v); } catch { /* ignore */ } }, []);
  const chooseView = (v: "cards" | "list" | "table") => { setView(v); try { localStorage.setItem("docview", v); } catch { /* ignore */ } };
  /** When the library is shown inside one client's file, that client is the top of the tree. */
  const baseLoc = React.useMemo<Loc>(() => {
    if (!lockClientId) return [];
    const c = moveTargets.find((t) => t.id === lockClientId);
    if (!c) return [];
    const p = c.parent_id ? moveTargets.find((t) => t.id === c.parent_id) : undefined;
    return p ? [`k:${p.kind}`, `c:${p.id}`, "e", `c:${c.id}`] : [`k:${c.kind}`, `c:${c.id}`];
  }, [lockClientId, moveTargets]);
  const [loc, setLoc] = React.useState<Loc>(baseLoc);

  const tags = React.useMemo(() => [...new Set(docs.map((d) => d.tag).filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b, "ar")), [docs]);
  const clientById = React.useMemo(() => new Map(moveTargets.map((t) => [t.id, t])), [moveTargets]);
  const byClient = React.useMemo(() => {
    const m = new Map<string, LibDoc[]>();
    docs.forEach((d) => { const a = m.get(d.client_id); if (a) a.push(d); else m.set(d.client_id, [d]); });
    return m;
  }, [docs]);
  /** Documents whose client file is not in the tree (deleted client): shown in the list below so nothing is ever invisible. */
  const orphans = React.useMemo(() => (lockClientId ? [] : docs.filter((d) => !clientById.has(d.client_id))), [docs, clientById, lockClientId]);
  const employeesOf = React.useMemo(() => {
    const m = new Map<string, MoveTarget[]>();
    moveTargets.forEach((t) => { if (t.parent_id) { const a = m.get(t.parent_id); if (a) a.push(t); else m.set(t.parent_id, [t]); } });
    return m;
  }, [moveTargets]);

  /** Documents inside a client folder, including its employees' folders. */
  const allOf = React.useCallback((clientId: string) => [...(byClient.get(clientId) ?? []), ...(employeesOf.get(clientId) ?? []).flatMap((e) => byClient.get(e.id) ?? [])], [byClient, employeesOf]);
  const health = React.useCallback((list: LibDoc[]) => {
    let expired = 0, crit = 0;
    list.forEach((d) => { const b = bucket(d.expiry_date, critical); if (b?.key === "expired") expired++; else if (b?.key === "critical") crit++; });
    return { expired, critical: crit };
  }, [critical]);

  const filtersOn = !!type || !!status || !!tag;
  const nameSearch = !lockClientId && q.trim() !== "" && !wide && !filtersOn; // plain search: look at folder names only
  const searching = (q.trim() !== "" && !nameSearch) || filtersOn;
  const locFor = React.useCallback((id: string, dirs: string[] = []): Loc => {
    const c = clientById.get(id);
    if (!c) return [];
    const parent = c.parent_id ? clientById.get(c.parent_id) : undefined;
    const base = parent ? [`k:${parent.kind}`, `c:${parent.id}`, "e", `c:${c.id}`] : [`k:${c.kind}`, `c:${c.id}`];
    return [...base, ...dirs.map((d) => `d:${d}`)];
  }, [clientById]);
  // arriving from search: open that folder straight away
  React.useEffect(() => {
    if (!initialOpen || lockClientId) return;
    const l = locFor(initialOpen.clientId, initialOpen.dirs);
    if (l.length) setLoc(l);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const folderHits = React.useMemo(() => {
    if (!nameSearch) return [];
    const t = norm(q.trim());
    const hits: { key: string; name: string; hint: string; count: number; loc: Loc; folder: boolean }[] = [];
    const pathOf = (c: MoveTarget) => { const p = c.parent_id ? clientById.get(c.parent_id) : undefined; return [KIND_LABEL[(p ?? c).kind], p?.name].filter(Boolean).join(" › "); };
    moveTargets.forEach((c) => {
      if (norm(c.name).includes(t)) hits.push({ key: `c${c.id}`, name: c.name, hint: pathOf(c), count: allOf(c.id).length, loc: locFor(c.id), folder: false });
    });
    const seen = new Set<string>();
    docs.forEach((d) => {
      const segs = (d.folder ?? "").split("/").filter(Boolean);
      segs.forEach((seg, i) => {
        if (!norm(seg).includes(t)) return;
        const c = clientById.get(d.client_id);
        if (!c) return; // the client file was deleted: no folder to open
        const key = `${d.client_id}|${segs.slice(0, i + 1).join("/")}`;
        if (seen.has(key)) return;
        seen.add(key);
        hits.push({ key: `f${key}`, name: seg, hint: `${pathOf(c)} › ${d.client_name}${i ? " › " + segs.slice(0, i).join(" › ") : ""}`, count: 0, loc: locFor(d.client_id, segs.slice(0, i + 1)), folder: true });
      });
    });
    const prefixOf = (h: (typeof hits)[number]) => h.loc.filter((p) => p.startsWith("d:")).map((p) => p.slice(2)).join("/");
    hits.forEach((h) => { if (h.folder) { const cid = h.loc.filter((p) => p.startsWith("c:")).pop()?.slice(2) ?? ""; const pre = prefixOf(h); h.count = (byClient.get(cid) ?? []).filter((d) => { const f = (d.folder ?? "").split("/").filter(Boolean).join("/"); return f === pre || f.startsWith(pre + "/"); }).length; } });
    return hits.slice(0, 80);
  }, [nameSearch, q, moveTargets, docs, clientById, allOf, locFor, byClient]);
  const results = React.useMemo(() => {
    if (!searching) return [];
    const t = q.trim().toLowerCase();
    return docs.filter((d) => {
      const b = bucket(d.expiry_date, critical);
      return (!type || d.type_id === type) && (!tag || (tag === "__none__" ? !d.tag : d.tag === tag))
        && (!status || (status === "none" ? !b : b?.key === status))
        && (!t || d.title.toLowerCase().includes(t) || d.client_name.toLowerCase().includes(t) || (d.txn_ref ?? "").toLowerCase().includes(t) || d.type_name.toLowerCase().includes(t) || (d.folder ?? "").toLowerCase().includes(t) || (d.tag ?? "").toLowerCase().includes(t));
    });
  }, [docs, q, type, status, tag, critical, searching]);

  // ---- where are we? ----
  let clientId = "";
  let kind = "";
  const dirs: string[] = [];
  let inEmployees = false;
  for (const part of loc) {
    if (part.startsWith("k:")) kind = part.slice(2);
    else if (part.startsWith("c:")) { clientId = part.slice(2); dirs.length = 0; inEmployees = false; }
    else if (part === "e") inEmployees = true;
    else if (part.startsWith("d:")) dirs.push(part.slice(2));
  }
  const client = clientId ? clientById.get(clientId) : undefined;
  const prefix = dirs.join("/");

  const crumbs: { label: string; at: number }[] = [{ label: "المستندات", at: 0 }];
  loc.forEach((part, i) => {
    const label = part.startsWith("k:") ? KIND_LABEL[part.slice(2)] ?? "" : part.startsWith("c:") ? clientById.get(part.slice(2))?.name ?? "—" : part === "e" ? "الموظفون" : part.slice(2);
    crumbs.push({ label, at: i + 1 });
  });
  const go = (part: string) => setLoc((l) => [...l, part]);

  // ---- right-click menus (like Windows Explorer) ----
  const router = useRouter();
  const cm = useContextMenu();
  const [clip, setClip] = React.useState<{ mode: "cut" | "copy"; docs: string[]; folders: { clientId: string; path: string }[] } | null>(null);
  const [newFolderOpen, setNewFolderOpen] = React.useState(false);
  const [editDoc, setEditDoc] = React.useState<LibDoc | null>(null);
  const [renewDoc, setRenewDoc] = React.useState<LibDoc | null>(null);
  const [historyDoc, setHistoryDoc] = React.useState<LibDoc | null>(null);
  const oldVersions = (d: LibDoc) => (versions ?? []).filter((v) => v.group_id === d.group_id).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const [renaming, setRenaming] = React.useState<{ clientId: string; path: string } | null>(null);
  const [renameVal, setRenameVal] = React.useState("");
  const folderDocIds = (cid: string, path: string) => (byClient.get(cid) ?? []).filter((d) => { const f = (d.folder ?? "").split("/").filter(Boolean).join("/"); return f === path || f.startsWith(path + "/"); }).map((d) => d.id);
  const sep: MenuItem = { separator: true };
  const clipCount = clip ? clip.docs.length + clip.folders.length : 0;

  async function pasteHere(cid: string, path: string) {
    if (!clip) return;
    const r = clip.mode === "copy" ? await copyItems(clip, cid, path) : await moveItems(clip, cid, path);
    if (!r.ok) return toast.error(r.error);
    toast.success(clip.mode === "copy" ? "تم النسخ" : "تم النقل");
    if (clip.mode === "cut") setClip(null);
    router.refresh();
  }
  async function openDoc(id: string, download = false) {
    const r = await getSignedUrl(id, download);
    if (!r.ok || !r.data) return toast.error(r.ok ? "تعذر الفتح" : r.error);
    if (download) window.location.href = r.data.url; else window.open(r.data.url, "_blank", "noopener");
  }
  async function removeFolder(cid: string, path: string, name: string) {
    if (!window.confirm(`حذف المجلد «${name}» وكل ما بداخله؟ تنتقل المستندات إلى سلة المحذوفات ويمكن استرجاعها.`)) return;
    const ids = folderDocIds(cid, path);
    if (ids.length) { const r = await deleteDocuments(ids); if (!r.ok) return toast.error(r.error); }
    const r2 = await deleteFolderPaths([{ clientId: cid, path }]);
    if (!r2.ok) return toast.error(r2.error);
    toast.success("تم حذف المجلد");
    router.refresh();
  }
  async function removeDoc(d: LibDoc) {
    if (!window.confirm(`حذف «${d.title}»؟ ينتقل إلى سلة المحذوفات ويمكن استرجاعه.`)) return;
    const r = await deleteDocuments([d.id]);
    if (!r.ok) return toast.error(r.error);
    toast.success("تم الحذف");
    router.refresh();
  }
  const moreBtn = (d: LibDoc) => (canOpen || canWrite || canDelete) ? (
    <button type="button" aria-label="المزيد" title="المزيد" onClick={(e) => cm.show(e, docMenu(d))} className="flex size-9 shrink-0 items-center justify-center rounded-md text-ink-3 hover:bg-mute-soft hover:text-ink"><Ellipsis className="size-5" /></button>
  ) : null;
  const hintPaste = "افتح المجلد الهدف واضغط بالزر الأيمن في مكان فارغ ثم «لصق»";
  const docMenu = (d: LibDoc): MenuItem[] => [
    ...(canOpen ? [{ label: "فتح في صفحة جديدة", icon: <ExternalLink />, onSelect: () => openDoc(d.id) }, { label: "تحميل", icon: <Download />, onSelect: () => openDoc(d.id, true) }] : []),
    ...(canWrite ? [sep, { label: "تعديل البيانات", icon: <Pencil />, onSelect: () => setEditDoc(d) }] : []),
    ...(canWrite && d.expiry_date ? [{ label: "رفع النسخة المجددة", icon: <RefreshCw />, onSelect: () => setRenewDoc(d) }] : []),
    ...(oldVersions(d).length ? [{ label: "النسخ السابقة", hint: String(oldVersions(d).length), icon: <History />, onSelect: () => setHistoryDoc(d) }] : []),
    ...(canWrite && canMove ? [
      { label: "قص", icon: <Scissors />, onSelect: () => { setClip({ mode: "cut", docs: [d.id], folders: [] }); toast.success(`تم القص. ${hintPaste}`); } },
      { label: "نسخ", icon: <Copy />, onSelect: () => { setClip({ mode: "copy", docs: [d.id], folders: [] }); toast.success(`تم النسخ. ${hintPaste}`); } },
    ] : []),
    ...((canDelete || canMove || canConvert) ? [{ label: "تحديد عدة مستندات", icon: <MousePointerClick />, onSelect: () => { setSelecting(true); setPickedDocs(new Set([d.id])); } }] : []),
    sep,
    ...(d.client_id !== lockClientId ? [{ label: "فتح ملف العميل", icon: <User />, onSelect: () => router.push(`/clients/${d.client_id}`) }] : []),
    ...(d.transaction_id ? [{ label: `فتح المعاملة ${d.txn_ref ?? ""}`.trim(), icon: <FileText />, onSelect: () => router.push(`/transactions/${d.transaction_id}`) }] : []),
    ...(canDelete ? [sep, { label: "حذف", icon: <Trash2 />, danger: true, onSelect: () => removeDoc(d) }] : []),
  ];
  const subFolderMenu = (cid: string, path: string, name: string, open: () => void): MenuItem[] => [
    { label: "فتح", icon: <FolderOpen />, onSelect: open },
    ...(canWrite && canMove ? [
      sep,
      { label: "قص", icon: <Scissors />, onSelect: () => { setClip({ mode: "cut", docs: [], folders: [{ clientId: cid, path }] }); toast.success(`تم القص. ${hintPaste}`); } },
      { label: "نسخ", icon: <Copy />, onSelect: () => { setClip({ mode: "copy", docs: [], folders: [{ clientId: cid, path }] }); toast.success(`تم النسخ. ${hintPaste}`); } },
    ] : []),
    ...(canWrite && canMove ? [{ label: "لصق داخله", icon: <ClipboardPaste />, disabled: !clip, onSelect: () => pasteHere(cid, path) }] : []),
    ...(canWrite ? [{ label: "إعادة تسمية", icon: <Pencil />, onSelect: () => { setRenaming({ clientId: cid, path }); setRenameVal(name); } }] : []),
    ...(canConvert ? [sep, ...moveKinds(KINDS, async (k) => {
      const r = await moveFoldersToSection([{ clientId: cid, path }], k as "individual" | "company" | "sponsor");
      if (!r.ok) return void toast.error(r.error);
      toast.success(`نُقل المجلد «${name}» (${r.data!.docs} مستند) إلى «${KIND_LABEL[k]}» كما هو`);
      router.refresh();
    })] : []),
    ...(canDelete ? [sep, { label: "حذف المجلد", icon: <Trash2 />, danger: true, onSelect: () => removeFolder(cid, path, name) }] : []),
  ];
  const moveKinds = (kinds: readonly (typeof KINDS)[number][], run: (k: string) => Promise<void>): MenuItem[] => kinds.map((k) => ({ label: `نقل إلى ${k.label}`, icon: <k.icon />, onSelect: () => { void run(k.key); } }));
  const clientTileMenu = (id: string, open: () => void): MenuItem[] => {
    const c = clientById.get(id);
    const movable = canConvert && c && !c.parent_id;
    return [
      { label: "فتح", icon: <FolderOpen />, onSelect: open },
      { label: "فتح الملف الكامل (المعاملات والفواتير)", icon: <ExternalLink />, onSelect: () => router.push(`/clients/${id}`) },
      ...(movable ? [sep, ...moveKinds(KINDS.filter((k) => k.key !== c.kind), async (k) => {
        const r = await setClientsKind([id], k as "individual" | "company" | "sponsor");
        if (!r.ok) return void toast.error(r.error);
        if (r.data!.skipped) return void toast.warning("لا يمكن نقل شركة فيها موظفون إلى أفراد أو كفلاء");
        toast.success(`نُقل المجلد «${c.name}» إلى «${KIND_LABEL[k]}» كما هو`);
        router.refresh();
      })] : []),
    ];
  };
  function renderFolders() {
    if (!loc.length) {
      return (
        <div className="grid gap-3 sm:grid-cols-3">
          {KINDS.map((k) => {
            const members = moveTargets.filter((t) => t.kind === k.key && !t.parent_id);
            const total = members.reduce((n, t) => n + allOf(t.id).length, 0);
            const alert = health(members.flatMap((t) => allOf(t.id)));
            const sel = canDeleteClients && members.length > 0 ? folderSel(`k${k.key}`, members.flatMap((t) => allOf(t.id).map((d) => d.id)), members.map((t) => t.id)) : undefined;
            return (
              <button key={k.key} type="button" onClick={sel ? sel.toggle : () => go(`k:${k.key}`)} className={`group flex items-center gap-4 rounded-card border p-4 text-start shadow-sm transition hover:-translate-y-px hover:border-navy/40 hover:shadow-md sm:block sm:p-5 ${sel?.on ? "border-navy bg-navy-soft" : "border-line bg-surface"}`}>
                {sel && <span className={`mb-0 flex size-6 shrink-0 items-center justify-center rounded-md border-2 sm:mb-3 ${sel.on ? "border-navy bg-navy text-white" : "border-line-strong bg-surface"}`}>{sel.on && <Check className="size-4" strokeWidth={3} />}</span>}
                <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-navy text-white"><k.icon className="size-7" strokeWidth={1.5} /></span>
                <span className="min-w-0 sm:block"><span className="block text-lg font-bold sm:mt-3">{k.label}</span>
                <span className="mt-0.5 block text-sm text-ink-3"><b className="num">{members.length}</b> ملف · <b className="num">{total}</b> مستند</span>
                {(alert.expired > 0 || alert.critical > 0) && (
                  <span className="mt-1 flex gap-2 text-xs font-medium sm:mt-2">
                    {alert.expired > 0 && <span className="text-bad"><span className="num">{alert.expired}</span> منتهي</span>}
                    {alert.critical > 0 && <span className="text-warn"><span className="num">{alert.critical}</span> قارب الانتهاء</span>}
                  </span>
                )}
                </span>
              </button>
            );
          })}
        </div>
      );
    }
    if (!clientId && kind) {
      const members = moveTargets.filter((t) => t.kind === kind && !t.parent_id).sort((a, b) => a.name.localeCompare(b.name, "ar"));
      if (!members.length) return <Card><Empty icon={<Users />} title={`لا يوجد ${KIND_LABEL[kind]} بعد`} /></Card>;
      const empties = members.filter((m) => allOf(m.id).length === 0 && !(employeesOf.get(m.id)?.length));
      return (
        <div className="space-y-3">
        {selecting && canDeleteClients && empties.length > 0 && (
          <Button type="button" size="sm" variant="outline" onClick={() => {
            setPickedFolders((m0) => { const n = new Map(m0); empties.forEach((m) => n.set(`c${m.id}`, [])); return n; });
            setPickedClients((c0) => { const n = new Set(c0); empties.forEach((m) => n.add(m.id)); return n; });
          }}>تحديد كل المجلدات الفارغة (<span className="num">{empties.length}</span>)</Button>
        )}
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {members.map((m) => {
            const all = allOf(m.id);
            return <FolderTile key={m.id} icon={kind === "company" ? Building2 : User} name={m.name} count={all.length} alert={health(all)} dim={all.length === 0 && !(employeesOf.get(m.id)?.length)} sel={folderSel(`c${m.id}`, all.map((d) => d.id), m.id)} onClick={() => go(`c:${m.id}`)} ctx={cm.bind(() => clientTileMenu(m.id, () => go(`c:${m.id}`)))} />;
          })}
        </div>
        </div>
      );
    }
    if (client && inEmployees && !dirs.length && loc[loc.length - 1] === "e") {
      const emps = (employeesOf.get(client.id) ?? []).slice().sort((a, b) => a.name.localeCompare(b.name, "ar"));
      return (
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {emps.map((m) => { const own = byClient.get(m.id) ?? []; return <FolderTile key={m.id} icon={User} name={m.name} count={own.length} alert={health(own)} dim={own.length === 0} sel={folderSel(`c${m.id}`, own.map((d) => d.id), m.id)} onClick={() => go(`c:${m.id}`)} ctx={cm.bind(() => clientTileMenu(m.id, () => go(`c:${m.id}`)))} />; })}
        </div>
      );
    }
    if (client) {
      const own = byClient.get(client.id) ?? [];
      const sub = new Map<string, LibDoc[]>();
      const files: LibDoc[] = [];
      own.forEach((d) => {
        const f = (d.folder ?? "").split("/").filter(Boolean).join("/");
        if (f === prefix) files.push(d);
        else if (prefix === "" ? f !== "" : f.startsWith(prefix + "/")) {
          const next = (prefix === "" ? f : f.slice(prefix.length + 1)).split("/")[0];
          const a = sub.get(next); if (a) a.push(d); else sub.set(next, [d]);
        }
      });
      folderRows.forEach((r) => {
        if (r.client_id !== client.id) return;
        const f = r.path.split("/").filter(Boolean).join("/");
        if (prefix === "" ? f !== "" : f.startsWith(prefix + "/")) {
          const next = (prefix === "" ? f : f.slice(prefix.length + 1)).split("/")[0];
          if (!sub.has(next)) sub.set(next, []);
        }
      });
      const emps = !prefix && !lockClientId ? employeesOf.get(client.id) ?? [] : [];
      const empDocs = emps.flatMap((e) => byClient.get(e.id) ?? []);
      const areaMenu: MenuItem[] = [
        ...(canWrite ? [{ label: "مجلد جديد", icon: <FolderPlus />, onSelect: () => setNewFolderOpen(true) }, { label: "رفع مستند هنا", icon: <Upload />, onSelect: () => router.push(`/documents/new?client=${client.id}${prefix ? `&folder=${encodeURIComponent(prefix)}` : ""}`) }] : []),
        ...(canWrite ? [{ label: "رفع مجلد كامل", icon: <FolderPlus />, onSelect: () => router.push("/documents/import") }] : []),
        ...(canWrite && canMove ? [sep, { label: clipCount ? `لصق (${clipCount})` : "لصق", icon: <ClipboardPaste />, disabled: !clip, onSelect: () => pasteHere(client.id, prefix) }] : []),
        ...(files.length > 0 && (canDelete || canMove || canConvert) ? [{ label: "تحديد كل المستندات هنا", icon: <MousePointerClick />, onSelect: () => { setSelecting(true); setPickedDocs(new Set(files.map((x) => x.id))); } }] : []),
        sep,
        { label: view === "cards" ? "العرض: بطاقات ✓" : "العرض: بطاقات", icon: <LayoutGrid />, onSelect: () => chooseView("cards") },
        { label: view === "list" ? "العرض: قائمة ✓" : "العرض: قائمة", icon: <ListIcon />, onSelect: () => chooseView("list") },
        { label: view === "table" ? "العرض: جدول ✓" : "العرض: جدول", icon: <Table2 />, onSelect: () => chooseView("table") },
        sep, { label: "تحديث", icon: <RefreshCw />, onSelect: () => router.refresh() },
      ];
      return (
        <div className="min-h-[55vh] space-y-4" {...cm.bind(areaMenu)}>
          {canWrite && (
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => setNewFolderOpen(true)}><FolderPlus /> مجلد جديد</Button>
              <Button asChild size="sm"><Link href={`/documents/new?client=${client.id}${prefix ? `&folder=${encodeURIComponent(prefix)}` : ""}`}><Upload /> رفع مستند{prefix ? " هنا" : ""}</Link></Button>
            </div>
          )}
          {(emps.length > 0 || sub.size > 0) && (
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {emps.length > 0 && <FolderTile icon={Users} name="الموظفون" count={empDocs.length} alert={health(empDocs)} sel={folderSel(`e${client.id}`, empDocs.map((d) => d.id))} onClick={() => go("e")} ctx={cm.bind([{ label: "فتح", icon: <FolderOpen />, onSelect: () => go("e") }])} />}
              {[...sub.entries()].sort((a, b) => a[0].localeCompare(b[0], "ar")).map(([name, list]) => (
                <FolderTile key={name} icon={Folder} name={name} count={list.length} alert={health(list)} sel={folderSel(`d${client.id}/${prefix}/${name}`, list.map((d) => d.id))} onClick={() => go(`d:${name}`)} ctx={cm.bind(() => subFolderMenu(client.id, [prefix, name].filter(Boolean).join("/"), name, () => go(`d:${name}`)))} />
              ))}
            </div>
          )}
          {files.length > 0 ? (
            <div className="space-y-2">
              {(sub.size > 0 || emps.length > 0) && <div className="text-sm font-semibold text-ink-2">المستندات (<span className="num">{files.length}</span>)</div>}
              {renderFiles(files.slice().sort((a, b) => b.created_at.localeCompare(a.created_at)))}
            </div>
          ) : emps.length === 0 && sub.size === 0 ? (
            <Card><Empty icon={<FolderOpen />} title="هذا المجلد فارغ" /></Card>
          ) : null}
          {!prefix && !lockClientId && <Link href={`/clients/${client.id}`} className="inline-block text-sm text-navy hover:underline">فتح ملف «{client.name}» الكامل (المعاملات والفواتير)</Link>}
        </div>
      );
    }
    return null;
  }

  function renderFiles(list: LibDoc[], path?: boolean) {
    if (view === "cards") {
      return (
        <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {list.map((d) => {
            const b = bucket(d.expiry_date, critical);
            const isImg = d.mime_type.startsWith("image/"), isPdf = d.mime_type === "application/pdf";
            const Icon = isImg ? ImageIcon : FileText;
            const parent = d.client_parent_id ? clientById.get(d.client_parent_id)?.name : null;
            return (
              <div key={d.id} {...cm.bind(() => docMenu(d))} className={`relative flex flex-col overflow-hidden rounded-card border bg-surface shadow-sm ${allPicked.has(d.id) ? "border-navy ring-2 ring-navy/30" : "border-line"}`}>
                {selecting && <div className="absolute start-2 top-2 z-10">{docBox(d.id)}</div>}
                <div className={`flex h-20 items-center justify-center ${isPdf ? "bg-bad-soft text-bad" : isImg ? "bg-navy-soft text-navy" : "bg-mute-soft text-ink-2"}`}>
                  <Icon className="size-9" strokeWidth={1.4} />
                  <span className="ms-2 text-xs font-bold uppercase">{isPdf ? "PDF" : isImg ? "صورة" : "ملف"}</span>
                </div>
                <div className="flex flex-1 flex-col gap-1 p-3">
                  <div className="line-clamp-2 text-sm font-semibold leading-5" dir="auto">{d.title}</div>
                  <div className="text-xs text-ink-3">{d.type_name} · <span className="num">{size(d.size_bytes)}</span></div>
                  {path && <div className="truncate text-xs text-ink-3" dir="auto">{[KIND_LABEL[d.client_kind], parent, d.client_name, d.folder].filter(Boolean).join(" › ")}</div>}
                  {b ? <div className="mt-1"><Badge tone={STATUS_TONE[b.key]}>{BUCKET_LABEL[b.key]} · {daysLabel(b.days)}</Badge></div> : <div className="mt-1 text-xs text-ink-3">بدون تاريخ انتهاء</div>}
                </div>
                <div className="flex items-center justify-between border-t border-line px-1 py-1">
                  {canOpen ? <DocumentPreviewButton id={d.id} /> : <span />}
                  {moreBtn(d)}
                </div>
              </div>
            );
          })}
        </div>
      );
    }
    if (view === "table") {
      return (
        <>
          <Card className="hidden md:block">
            <table className="w-full text-sm">
              <thead className="border-b border-line bg-bg text-xs text-ink-3"><tr>
                {selecting && <th className="w-10 px-3" />}<th className="px-4 py-2.5 text-start font-medium">المستند</th><th className="px-3 py-2.5 text-start font-medium">النوع</th>
                {path && <th className="px-3 py-2.5 text-start font-medium">المكان</th>}
                <th className="px-3 py-2.5 text-start font-medium">الانتهاء</th><th className="px-3 py-2.5 text-start font-medium">الحجم</th><th className="px-3 py-2.5 text-start font-medium">أضيف</th><th />
              </tr></thead>
              <tbody className="divide-y divide-line">
                {list.map((d) => {
                  const b = bucket(d.expiry_date, critical);
                  const parent = d.client_parent_id ? clientById.get(d.client_parent_id)?.name : null;
                  return (
                    <tr key={d.id} {...cm.bind(() => docMenu(d))} className={allPicked.has(d.id) ? "bg-navy-soft" : "hover:bg-bg"}>
                      {selecting && <td className="px-3">{docBox(d.id)}</td>}
                      <td className="max-w-72 truncate px-4 py-2.5 font-medium" dir="auto">{d.title}</td>
                      <td className="px-3 py-2.5 text-ink-2">{d.type_name}</td>
                      {path && <td className="max-w-56 truncate px-3 py-2.5 text-xs text-ink-3" dir="auto">{[KIND_LABEL[d.client_kind], parent, d.client_name, d.folder].filter(Boolean).join(" › ")}</td>}
                      <td className="px-3 py-2.5">{b ? <Badge tone={STATUS_TONE[b.key]}>{BUCKET_LABEL[b.key]} · {daysLabel(b.days)}</Badge> : <span className="text-ink-3">—</span>}</td>
                      <td className="px-3 py-2.5 text-ink-2 num">{size(d.size_bytes)}</td>
                      <td className="px-3 py-2.5 text-ink-2 num">{fmtDate(d.created_at)}</td>
                      <td className="px-2 py-1.5"><div className="flex items-center justify-end">
                        {canOpen && <DocumentPreviewButton id={d.id} />}{moreBtn(d)}
                      </div></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
          <Card className="md:hidden"><ul className="divide-y divide-line">{list.map((d) => renderRow(d, path))}</ul></Card>
        </>
      );
    }
    return <Card><ul className="divide-y divide-line">{list.map((d) => renderRow(d, path))}</ul></Card>;
  }

  function renderRow(d: LibDoc, path?: boolean) {
    const b = bucket(d.expiry_date, critical);
    const Icon = d.mime_type.startsWith("image/") ? ImageIcon : FileText;
    const parent = d.client_parent_id ? clientById.get(d.client_parent_id)?.name : null;
    return (
      <li key={d.id} {...cm.bind(() => docMenu(d))} className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-3 ${allPicked.has(d.id) ? "bg-navy-soft" : ""}`}>
        {docBox(d.id)}
        <Icon className="size-5 shrink-0 text-ink-3" strokeWidth={1.6} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium" dir="auto">{d.title}</div>
          <div className="flex flex-wrap items-center gap-x-2 text-xs text-ink-3">
            {path && <span dir="auto">{[KIND_LABEL[d.client_kind], parent, d.client_name, d.folder].filter(Boolean).join(" › ")}</span>}
            <span>{d.type_name}</span>
            {d.txn_ref && <Link href={`/transactions/${d.transaction_id}`} className="num hover:text-navy">{d.txn_ref}</Link>}
            {d.expiry_date && <span>ينتهي <span className="num">{fmtDate(d.expiry_date)}</span></span>}
            <span className="num">{size(d.size_bytes)}</span>
          </div>
        </div>
        {b && <Badge tone={STATUS_TONE[b.key]}>{BUCKET_LABEL[b.key]} · {daysLabel(b.days)}</Badge>}
        <div className="flex items-center">
          {canOpen && <DocumentPreviewButton id={d.id} />}{moreBtn(d)}
        </div>
      </li>
    );
  }

  return (
    <div className="space-y-3">
      {(canDelete || (canWrite && canMove) || canConvert) && (
        <div className="flex flex-wrap items-center gap-2">
          {!selecting ? (
            <Button type="button" variant="outline" size="sm" onClick={() => setSelecting(true)}><Folder /> تحديد مستندات</Button>
          ) : (
            <div className="sticky top-16 z-10 flex w-full flex-wrap items-center gap-2 rounded-card border border-navy bg-navy-soft px-3 py-2">
              <span className="text-[15px] font-semibold text-navy"><b className="num">{allPicked.size}</b> مستند محدد</span>
              <span className="text-xs text-ink-3">اضغط على المجلدات أو المستندات لتحديدها</span>
              <div className="ms-auto flex gap-2">
                {canShare && shareDocs.length > 0 && <ShareDialog key={shareDocs.map((d) => d.id).join()} scope="documents" documents={shareDocs} preselect size="sm" label="مشاركة برابط" />}
                {canWrite && canMove && allPicked.size > 0 && <MoveDocumentsDialog ids={[...allPicked]} currentClientId="" targets={moveTargets} onDone={stopSelecting} label="جعلها مستندات عميل / موظف" />}
                {canConvert && pickedDocs.size > 0 && pickedFolders.size === 0 && <ConvertToClientDialog ids={[...allPicked]} companies={companies} onDone={stopSelecting} label="نقل المستندات المحددة إلى ملف عميل جديد" />}
                {canDelete && (allPicked.size > 0 || pickedFolders.size > 0) && (
                <ConfirmButton
                  size="sm" variant="danger"
                  title="حذف المستندات المحددة" confirmLabel="احذف"
                  message={`سيُحذف ${allPicked.size} مستند${pickedFolders.size ? ` (منها محتويات ${pickedFolders.size} مجلد)` : ""}. تبقى ملفات العملاء، وتجد المستندات في سلة المحذوفات.`}
                  action={async () => {
                    const r = allPicked.size ? await deleteDocuments([...allPicked]) : { ok: true as const, data: { deleted: 0 } };
                    if (!r.ok) return r;
                    const subs = [...pickedFolders.keys()].filter((k) => k.startsWith("d")).map((k) => ({ clientId: k.slice(1, 37), path: k.slice(38).replace(/^\//, "") }));
                    if (subs.length) await deleteFolderPaths(subs);
                    stopSelecting(); return r;
                  }}
                ><Trash2 /> حذف المستندات</ConfirmButton>)}
                {canConvert && pickedClients.size > 0 && (["company", "individual", "sponsor"] as const).map((k) => (
                <ConfirmButton
                  key={k}
                  size="sm" variant="outline"
                  title={`جعل المحدد ${KIND_LABEL[k]}`} confirmLabel="نعم، حوّل"
                  message={`سيصبح ${pickedClients.size} ملف ضمن «${KIND_LABEL[k]}». يتغير نوع الملف فقط، ولا يُنقل أو يُحذف أي مستند.`}
                  action={async () => {
                    const r = await setClientsKind([...pickedClients], k);
                    if (!r.ok) return r;
                    toast.success(`تم تحويل ${r.data!.changed} ملف إلى «${KIND_LABEL[k]}»`);
                    if (r.data!.skipped > 0) toast.warning(`تُرك ${r.data!.skipped} ملف لأن فيه موظفين`);
                    stopSelecting(); return r;
                  }}
                >{k === "company" ? <Building2 /> : k === "individual" ? <User /> : <Handshake />} جعلها {KIND_LABEL[k]}</ConfirmButton>))}
                {canConvert && subFolders.length > 0 && (["company", "individual", "sponsor"] as const).map((k) => (
                <ConfirmButton
                  key={`mv-${k}`}
                  size="sm" variant="outline"
                  title={`نقل ${subFolders.length} مجلد إلى ${KIND_LABEL[k]}`} confirmLabel="نعم، انقل"
                  message={`سيصبح كل مجلد ملفاً مستقلاً ضمن «${KIND_LABEL[k]}» باسم المجلد، وتنتقل مستنداته معه. إن وُجد ملف بنفس الاسم في هذا القسم تُضاف المستندات إليه. لا يُحذف أي مستند.`}
                  action={async () => {
                    const r = await moveFoldersToSection(subFolders, k);
                    if (!r.ok) return r;
                    toast.success(`نُقل ${r.data!.folders} مجلد (${r.data!.docs} مستند) إلى «${KIND_LABEL[k]}»`);
                    stopSelecting(); return r;
                  }}
                >{k === "company" ? <Building2 /> : k === "individual" ? <User /> : <Handshake />} نقل إلى {KIND_LABEL[k]}</ConfirmButton>))}
                {canDeleteClients && pickedClients.size > 0 && (
                <ConfirmButton
                  size="sm" variant="danger"
                  title="حذف المجلدات نفسها" confirmLabel="احذف المجلدات"
                  message={`ستُحذف ${pickedClients.size} مجلد (ملف عميل) مع كل ما فيها. أي ملف عميل عليه معاملات أو عروض أسعار يبقى ولا يُحذف، وسأخبرك بأسمائها. يمكن استرجاع المحذوف من سلة المحذوفات.`}
                  action={async () => {
                    const r = await deleteClientFolders([...pickedClients]);
                    if (!r.ok) return r;
                    toast.success(`حُذف ${r.data!.deleted} ملف عميل`);
                    if (r.data!.kept > 0) toast.warning(`بقي ${r.data!.kept} ملف لأن عليه معاملات أو عروض أسعار: ${r.data!.keptNames.slice(0, 5).join("، ")}`);
                    stopSelecting(); return r;
                  }}
                ><Trash2 /> حذف المجلدات نفسها</ConfirmButton>)}
                <Button type="button" size="sm" variant="outline" onClick={stopSelecting}>إلغاء</Button>
              </div>
            </div>
          )}
        </div>
      )}
      {/* search + filters: always visible on desktop; behind a button on phones */}
      <div className="space-y-2">
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" strokeWidth={1.75} />
            <Input value={q} onChange={(e) => setQ(e.target.value)} type="search" enterKeyHint="search" autoComplete="off" placeholder={lockClientId ? "ابحث في مستندات هذا الملف" : wide ? "بحث موسع: المجلدات والمستندات" : "ابحث باسم مجلد أو عميل"} className={q || searching ? "px-9" : "ps-9"} />
            {(searching || nameSearch) && (
              <button type="button" onClick={() => { setQ(""); setType(""); setStatus(""); setTag(""); setWide(false); }} aria-label="مسح البحث" className="absolute end-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-ink-3 hover:bg-mute-soft"><X className="size-4" /></button>
            )}
          </div>
          <button
            type="button" onClick={() => setPanel((v) => !v)} aria-expanded={panel} aria-label="تصفية"
            className={`relative flex size-11 shrink-0 items-center justify-center rounded-ctl border ${panel || filtersOn || wide ? "border-navy bg-navy text-white" : "border-line-strong bg-surface text-ink-2"}`}
          >
            <SlidersHorizontal className="size-5" strokeWidth={1.8} />
            {(filtersOn || wide) && !panel && <span className="absolute -end-1 -top-1 size-3 rounded-full bg-orange" />}
          </button>
          <div className="hidden items-center gap-0.5 rounded-ctl border border-line-strong bg-surface p-1 sm:flex" role="group" aria-label="طريقة العرض">
            {([["cards", LayoutGrid, "بطاقات"], ["list", ListIcon, "قائمة"], ["table", Table2, "جدول"]] as const).map(([k, Ic, t]) => (
              <button key={k} type="button" onClick={() => chooseView(k)} aria-pressed={view === k} title={t} aria-label={t} className={`flex size-9 items-center justify-center rounded-md ${view === k ? "bg-navy-soft text-navy" : "text-ink-3 hover:bg-mute-soft"}`}><Ic className="size-[18px]" strokeWidth={1.8} /></button>
            ))}
          </div>
        </div>
        {panel && (
          <div className="grid gap-2 rounded-card border border-line bg-surface p-3 sm:grid-cols-3">
            {!lockClientId && <label className="flex items-center gap-2 text-[15px] sm:col-span-3">
              <input type="checkbox" checked={wide} onChange={(e) => setWide(e.target.checked)} className="size-5 accent-navy" />
              بحث موسع: يبحث أيضاً في أسماء المستندات داخل المجلدات
            </label>}
            <Select value={type} onChange={(e) => setType(e.target.value)} aria-label="النوع"><option value="">كل الأنواع</option>{types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select>
            <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="الحالة">
              <option value="">كل الحالات</option>
              {Object.entries(BUCKET_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              <option value="none">بدون تاريخ انتهاء</option>
            </Select>
            <Select value={tag} onChange={(e) => setTag(e.target.value)} aria-label="التصنيف">
              <option value="">كل التصنيفات</option>
              {tags.map((t) => <option key={t} value={t}>{t}</option>)}
              <option value="__none__">بدون تصنيف</option>
            </Select>
          </div>
        )}
      </div>

      {nameSearch ? (
        folderHits.length === 0 ? (
          <Card className="p-4 text-center text-[15px] text-ink-2">
            لا يوجد مجلد بهذا الاسم.
            <div className="mt-2"><Button type="button" variant="outline" onClick={() => setWide(true)}>ابحث في أسماء المستندات أيضاً</Button></div>
          </Card>
        ) : (
          <div className="space-y-2">
            <div className="text-xs text-ink-3"><b className="num">{folderHits.length}</b> مجلد <button type="button" className="text-navy hover:underline" onClick={() => setWide(true)}>(بحث موسع في أسماء المستندات)</button></div>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {folderHits.map((h) => (
                <FolderTile key={h.key} icon={h.folder ? Folder : Users} name={h.name} hint={h.hint} count={h.count} onClick={() => { setLoc(h.loc); setQ(""); }} />
              ))}
            </div>
          </div>
        )
      ) : searching ? (
        results.length === 0 ? (
          <Card><Empty icon={<FileText />} title="لا توجد مستندات مطابقة" /></Card>
        ) : (
          <div className="space-y-2">
            <div className="text-xs text-ink-3"><b className="num">{results.length}</b> نتيجة{results.length > 200 && " — يظهر أول 200، حدّد البحث أكثر"}</div>
            {renderFiles(results.slice(0, 200), true)}
          </div>
        )
      ) : (
        <>
          {/* breadcrumb */}
          {loc.length > baseLoc.length && (
            <nav className="flex flex-wrap items-center gap-1 text-sm" aria-label="المسار">
              <Button type="button" size="sm" variant="outline" onClick={() => setLoc((l) => (l.length > baseLoc.length ? l.slice(0, -1) : l))}><ChevronRight /> رجوع</Button>
              {crumbs.slice(baseLoc.length).map((c, i, arr) => (
                <React.Fragment key={i}>
                  {i > 0 && <ChevronLeft className="size-3.5 text-ink-3" />}
                  {i === arr.length - 1 ? <span className="px-1 font-semibold" dir="auto">{c.label}</span> : <button type="button" onClick={() => setLoc(loc.slice(0, c.at))} className="rounded px-1 text-navy hover:underline" dir="auto">{c.label}</button>}
                </React.Fragment>
              ))}
            </nav>
          )}
          {client && (canWrite || canOpen) && (
            <p className="text-xs text-ink-3">اضغط بزر الماوس الأيمن على أي مجلد أو مستند أو مكان فارغ لعرض الخيارات (على الجوال: اضغط مطولاً).</p>
          )}
          {clip && (
            <div className="flex flex-wrap items-center gap-2 rounded-card border border-navy bg-navy-soft px-3 py-2 text-sm text-navy">
              {clip.mode === "copy" ? <Copy className="size-4" /> : <Scissors className="size-4" />} تم {clip.mode === "copy" ? "نسخ" : "قص"} <b className="num">{clipCount}</b> عنصر. افتح المجلد الهدف، اضغط بالزر الأيمن في مكان فارغ واختر «لصق».
              <Button type="button" size="sm" variant="ghost" className="ms-auto" onClick={() => setClip(null)}>إلغاء</Button>
            </div>
          )}
          {docs.length === 0 && moveTargets.length === 0 ? <Card><Empty icon={<FileText />} title="لا توجد مستندات بعد" /></Card> : renderFolders()}
          {!lockClientId && loc.length === 0 && orphans.length > 0 && (
            <Card className="border-warn p-3 text-sm">
              <div className="font-semibold text-warn"><b className="num">{orphans.length}</b> مستند ملف صاحبه محذوف أو غير ظاهر — لم يضع منها شيء</div>
              <p className="mt-1 text-ink-2">استرجع ملف العميل من «الإعدادات › سلة المحذوفات» فيعود معه مجلده كاملاً، أو انقل هذه المستندات إلى ملف آخر من قائمة النقل.</p>
            </Card>
          )}
          {!lockClientId && loc.length === 0 && docs.length > 0 && (
            <section className="space-y-2 pt-1">
              <h3 className="text-sm font-semibold text-ink-2">كل المستندات (الأحدث أولاً) <span className="num font-normal text-ink-3">({docs.length})</span></h3>
              {renderFiles(docs.slice(0, shown), true)}
              {docs.length > shown && <div className="flex justify-center"><Button type="button" variant="outline" onClick={() => setShown((n) => n + 40)}>عرض المزيد ({docs.length - shown})</Button></div>}
            </section>
          )}
        </>
      )}
      {cm.menu}
      {client && canWrite && <NewFolderDialog open={newFolderOpen} onOpenChange={setNewFolderOpen} clientId={client.id} parentPath={prefix} canAddEmployee={!prefix && client.kind === "company"} canCreateClient={canCreateClient} />}
      {editDoc && <DocumentEditDialog key={editDoc.id} open onOpenChange={(o) => { if (!o) setEditDoc(null); }} canDelete={canDelete} companies={canConvert ? companies : undefined} doc={editDoc} clientId={editDoc.client_id} types={types} folder={editDoc.folder ?? ""} tag={editDoc.tag ?? ""} />}
      <Dialog open={!!renewDoc} onOpenChange={(o) => { if (!o) setRenewDoc(null); }}>
        <DialogContent title="رفع النسخة المجددة" description="تُؤرشف النسخة القديمة في السجل ويُغلق التنبيه تلقائياً">
          {renewDoc && <DocumentUploader types={types} clientId={renewDoc.client_id} transactionId={renewDoc.transaction_id ?? undefined} renewOf={{ id: renewDoc.id, typeId: renewDoc.type_id }} onDone={() => { setRenewDoc(null); router.refresh(); }} />}
        </DialogContent>
      </Dialog>
      <Dialog open={!!historyDoc} onOpenChange={(o) => { if (!o) setHistoryDoc(null); }}>
        <DialogContent title={`النسخ السابقة — ${historyDoc?.title ?? ""}`}>
          <ul className="space-y-1.5 text-sm">
            {historyDoc && oldVersions(historyDoc).map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-2 rounded-md bg-bg px-3 py-2">
                <span>نسخة سابقة{o.expiry_date ? <> · انتهت <span className="num">{fmtDate(o.expiry_date)}</span></> : ""} · أضيفت <span className="num">{fmtDate(o.created_at)}</span></span>
                <DocumentPreviewButton id={o.id} />
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
      <Dialog open={!!renaming} onOpenChange={(o) => { if (!o) setRenaming(null); }}>
        <DialogContent title="إعادة تسمية المجلد">
          <form className="space-y-3" onSubmit={async (e) => {
            e.preventDefault();
            if (!renaming) return;
            const r = await renameFolder(renaming.clientId, renaming.path, renameVal);
            if (!r.ok) return toast.error(r.error);
            toast.success("تمت إعادة التسمية");
            setRenaming(null);
            router.refresh();
          }}>
            <Input value={renameVal} onChange={(e) => setRenameVal(e.target.value)} autoFocus required maxLength={120} />
            <div className="flex justify-end"><Button type="submit" disabled={!renameVal.trim()}>حفظ</Button></div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
