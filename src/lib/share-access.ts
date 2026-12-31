import "server-only";
import { cookies } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { pinCookieName, pinCookieValue, sha256, tokenDepth } from "@/lib/share";
import { EMPLOYEES_FOLDER, folderDepth, sharePaths, type ShareClient } from "@/lib/share-tree";

export type ShareDoc = { id: string; title: string; mime_type: string; expiry_date: string | null; type_name: string; path: string[] };
export type ShareResult =
  | { state: "invalid" }
  | { state: "pin"; locked: boolean }
  | { state: "ok"; link: { id: string; scope: string; allow_download: boolean }; clientName: string; heading: string; docs: ShareDoc[]; emptyFolders: string[][]; folderName: string; officeName: string };

export async function resolveShare(token: string, opts: { count?: boolean } = {}): Promise<ShareResult> {
  const admin = createAdminClient();
  const { data: link } = await admin.from("share_links").select("*").eq("token_hash", sha256(token)).maybeSingle();
  if (!link || link.revoked_at || new Date(link.expires_at) < new Date()) return { state: "invalid" };

  if (link.pin_hash) {
    const jar = await cookies();
    if (jar.get(pinCookieName(link.id))?.value !== pinCookieValue(link.id)) {
      return { state: "pin", locked: link.pin_attempts >= 5 };
    }
  }

  let clientId: string | null = link.client_id;
  let heading = "مستندات مشاركة";
  let txnId: string | null = null;
  if (link.scope === "transaction" && link.transaction_id) {
    const { data: t } = await admin.from("transactions").select("client_id,title,ref_no").eq("id", link.transaction_id).single();
    if (!t) return { state: "invalid" };
    clientId = t.client_id; txnId = link.transaction_id; heading = `${t.title} (${t.ref_no})`;
  }
  if (!clientId && link.scope !== "documents") return { state: "invalid" };
  const { data: client } = clientId ? await admin.from("clients").select("name").eq("id", clientId).single() : { data: null };

  const sel = "id,title,mime_type,expiry_date,created_at,folder,client_id,document_types(name)";
  let rows: unknown[] = [];
  if (link.scope === "transaction") {
    const { data } = await admin.from("documents").select(sel).eq("transaction_id", txnId!).eq("is_current", true).is("deleted_at", null).order("created_at", { ascending: false });
    rows = data ?? [];
  } else if (link.scope === "client_folder") {
    heading = "ملف المستندات";
    const { data } = await admin.from("documents").select(sel).eq("client_id", clientId).eq("is_current", true).is("deleted_at", null).order("created_at", { ascending: false });
    rows = data ?? [];
  } else {
    const { data: ids } = await admin.from("share_link_documents").select("document_id").eq("link_id", link.id);
    const list = (ids ?? []).map((r) => r.document_id);
    // in batches: a whole folder can be hundreds of ids, too long for one request
    for (let i = 0; i < list.length; i += 200) {
      const { data } = await admin.from("documents").select(sel).in("id", list.slice(i, i + 200)).is("deleted_at", null);
      rows.push(...(data ?? []));
    }
  }
  type Row = { id: string; title: string; mime_type: string; expiry_date: string | null; created_at: string; folder: string | null; client_id: string; document_types: { name: string } | null };
  // newest first inside each folder, as in the library
  const sorted = (rows as Row[]).sort((a, b) => b.created_at.localeCompare(a.created_at));

  const clients: ShareClient[] = [];
  const clientIds = [...new Set(sorted.map((d) => d.client_id))];
  for (let i = 0; i < clientIds.length; i += 200) {
    const { data } = await admin.from("clients").select("id,name,parent_id").in("id", clientIds.slice(i, i + 200));
    clients.push(...(data ?? []));
  }
  const parentIds = [...new Set(clients.map((c) => c.parent_id).filter((p): p is string => !!p && !clients.some((c) => c.id === p)))];
  if (parentIds.length) {
    const { data } = await admin.from("clients").select("id,name,parent_id").in("id", parentIds);
    clients.push(...(data ?? []));
  }
  const { root, paths } = sharePaths(sorted, clients);
  const docs: ShareDoc[] = sorted.map((d, i) => ({
    id: d.id, title: d.title, mime_type: d.mime_type, expiry_date: d.expiry_date, type_name: d.document_types?.name ?? "", path: paths[i],
  }));

  // a link to one folder opens inside it
  const depth = link.scope === "documents" ? folderDepth(paths, tokenDepth(token)) : 0;
  const folder = depth ? paths[0].slice(0, depth) : [];
  let emptyFolders: string[][] = [];
  if (depth && clientIds.length === 1) {
    const { data } = await admin.from("document_folders").select("path").eq("client_id", clientIds[0]);
    emptyFolders = (data ?? [])
      .map((r) => String(r.path).split("/").filter(Boolean))
      .filter((p) => p.length > depth && folder.every((seg, i) => p[i] === seg))
      .map((p) => p.slice(depth));
  }
  if (depth) docs.forEach((d) => { d.path = d.path.slice(depth); });

  if (opts.count) {
    await admin.from("share_links").update({ last_viewed_at: new Date().toISOString(), view_count: (link.view_count ?? 0) + 1 }).eq("id", link.id);
  }
  const { data: os } = await admin.from("office_settings").select("office_name").single();
  return { state: "ok", link: { id: link.id, scope: link.scope, allow_download: link.allow_download }, clientName: client?.name ?? root.filter((n) => n !== EMPLOYEES_FOLDER).at(-1) ?? "", heading, docs, emptyFolders, folderName: folder.at(-1) ?? "", officeName: os?.office_name ?? "" };
}
