import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { deleteStoredFiles } from "@/lib/storage";

const DAY = 86400000;
export const TRASH_DAYS = 30;

type Admin = ReturnType<typeof createAdminClient>;

/** Permanently removes deleted documents (all versions of each) together with their stored files. Returns how many files were erased. */
export async function purgeDocuments(admin: Admin, opts: { olderThanDays?: number; ids?: string[] }) {
  let q = admin.from("documents").select("id,group_id").not("deleted_at", "is", null).eq("is_current", true);
  if (opts.olderThanDays !== undefined) q = q.lt("deleted_at", new Date(Date.now() - opts.olderThanDays * DAY).toISOString());
  if (opts.ids) q = q.in("id", opts.ids);
  const { data: base, error } = await q.limit(2000);
  if (error) throw error;
  const groups = [...new Set(((base ?? []) as { group_id: string }[]).map((r) => r.group_id))];
  if (!groups.length) return 0;
  const { data: all, error: e2 } = await admin.from("documents").select("id,storage_path").in("group_id", groups);
  if (e2) throw e2;
  const rows = (all ?? []) as { id: string; storage_path: string }[];
  const ids = rows.map((r) => r.id);
  for (let i = 0; i < ids.length; i += 200) {
    const part = ids.slice(i, i + 200);
    await admin.from("share_link_documents").delete().in("document_id", part);
    await admin.from("transactions").update({ renewal_of_document: null }).in("renewal_of_document", part);
    const { error: de } = await admin.from("documents").delete().in("id", part);
    if (de) throw de;
  }
  // never erase a stored file that another record still points to
  const paths = [...new Set(rows.map((r) => r.storage_path).filter(Boolean))];
  const keep = new Set<string>();
  for (let i = 0; i < paths.length; i += 200) {
    const { data: still } = await admin.from("documents").select("storage_path").in("storage_path", paths.slice(i, i + 200));
    ((still ?? []) as { storage_path: string }[]).forEach((r) => keep.add(r.storage_path));
  }
  if (process.env.DEMO_MODE !== "1") {
    try { await deleteStoredFiles(paths.filter((p) => !keep.has(p))); } catch (e) { console.error("[trash-purge] files", e); }
  }
  return ids.length;
}

/** Permanently removes deleted client files that nothing depends on any more (a file that still has transactions or quotes stays in the trash). */
export async function purgeClients(admin: Admin, opts: { olderThanDays?: number; ids?: string[] }) {
  let q = admin.from("clients").select("id").not("deleted_at", "is", null);
  if (opts.olderThanDays !== undefined) q = q.lt("deleted_at", new Date(Date.now() - opts.olderThanDays * DAY).toISOString());
  if (opts.ids) q = q.in("id", opts.ids);
  const { data } = await q.limit(500);
  let gone = 0;
  for (const c of (data ?? []) as { id: string }[]) {
    const { error } = await admin.from("clients").delete().eq("id", c.id);
    if (!error) gone++; // a foreign-key refusal just means it is still in use: keep it
  }
  return gone;
}

/** The automatic clean-up: everything in the trash for more than 30 days goes for good. */
export async function purgeOldTrash() {
  const admin = createAdminClient();
  const docs = await purgeDocuments(admin, { olderThanDays: TRASH_DAYS });
  const clients = await purgeClients(admin, { olderThanDays: TRASH_DAYS });
  return { docs, clients };
}

export function startTrashPurge() {
  if (process.env.DEMO_MODE === "1") return;
  const tick = async () => {
    try { const r = await purgeOldTrash(); if (r.docs || r.clients) console.log("[trash-purge]", r); } catch (e) { console.error("[trash-purge]", e); }
  };
  setTimeout(tick, 60_000);
  setInterval(tick, 6 * 60 * 60 * 1000);
}
