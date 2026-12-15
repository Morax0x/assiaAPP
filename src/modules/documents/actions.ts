"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { copyStoredFile, signedDownload } from "@/lib/storage";
import { requireAction } from "@/lib/auth";
import { safe, emptyToNull } from "@/lib/action";
import { MAX_FILE_BYTES } from "@/lib/keys";
import { logActivity } from "@/lib/activity";

const docSchema = z.object({
  client_id: z.string().uuid(),
  transaction_id: z.string().uuid().nullable().optional(),
  type_id: z.string().uuid().nullable().optional(),
  custom_type: z.string().max(60).nullable().optional(),
  folder: z.string().max(300).nullable().optional(),
  tag: z.string().max(80).nullable().optional(),
  title: z.string().min(1).max(200),
  issue_date: z.string().nullable().optional(),
  expiry_date: z.string().nullable().optional(),
  storage_path: z.string().min(5),
  mime_type: z.string().min(3),
  size_bytes: z.number().int().min(1, "الملف فارغ").max(MAX_FILE_BYTES),
});

/** A stored path is acceptable if it is a plain relative key that does not point into receipts/expenses. */
function okStoredPath(p: string) {
  return p.length > 0 && p.length <= 600 && !p.startsWith("/") && !p.includes("..") && !/[\\\u0000-\u001f]/.test(p) && !/^(receipts|expenses|healthcheck)\//.test(p);
}

/** Normalises a folder path: no leading/trailing slashes, no empty parts, forward slashes only. */
function cleanFolder(f?: string | null) {
  const v = (f ?? "").replace(/\\/g, "/").split("/").map((x) => x.trim()).filter(Boolean).join("/");
  return v ? v.slice(0, 300) : null;
}

/** Finds a document type by name or creates it (so typing a new type once makes it available everywhere). */
async function ensureType(name: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("ensure_document_type", { p_name: name });
  if (error || !data) throw new Error(error?.message ?? "تعذر إنشاء نوع المستند");
  return data as string;
}

export async function createDocuments(items: z.input<typeof docSchema>[]) {
  return safe(async () => {
    const s = await requireAction("docs.write");
    const supabase = await createClient();
    const typeCache = new Map<string, string>();
    const resolve = async (type_id?: string | null, custom?: string | null) => {
      const name = custom?.trim();
      if (name) {
        const k = name.toLowerCase();
        if (!typeCache.has(k)) typeCache.set(k, await ensureType(name));
        return typeCache.get(k)!;
      }
      if (!type_id) throw new Error("اختر نوع المستند أو اكتب نوعاً جديداً");
      return type_id;
    };
    const rows = [];
    for (const i of items) {
      const d = docSchema.parse(i);
      if (!okStoredPath(d.storage_path)) throw new Error("مسار الملف غير صالح");
      const { custom_type, ...rest } = d;
      rows.push({
        ...rest,
        type_id: await resolve(d.type_id, custom_type),
        folder: cleanFolder(d.folder), tag: emptyToNull(d.tag?.trim() || undefined),
        transaction_id: emptyToNull(d.transaction_id ?? undefined),
        issue_date: emptyToNull(d.issue_date ?? undefined),
        expiry_date: emptyToNull(d.expiry_date ?? undefined),
        uploaded_by: s.userId,
      });
    }
    const { error } = await supabase.from("documents").insert(rows);
    if (error) throw error;
    revalidatePath("/alerts");
    revalidatePath(`/clients/${rows[0]?.client_id}`);
    return rows.length;
  });
}

export async function renewDocument(input: {
  old_id: string; storage_path: string; mime_type: string; size_bytes: number;
  issue_date: string | null; expiry_date: string | null;
}) {
  return safe(async () => {
    await requireAction("docs.write");
    if (!input.expiry_date) throw new Error("تاريخ الانتهاء الجديد مطلوب");
    const supabase = await createClient();
    const { error } = await supabase.rpc("renew_document", {
      p_old: input.old_id,
      p_storage_path: input.storage_path,
      p_mime: input.mime_type,
      p_size: input.size_bytes,
      p_issue: emptyToNull(input.issue_date ?? undefined),
      p_expiry: input.expiry_date,
    });
    if (error) throw error;
    revalidatePath("/alerts");
    revalidatePath("/dashboard");
  });
}

export async function getSignedUrl(documentId: string, download = false) {
  return safe(async () => {
    await requireAction("docs.open");
    const supabase = await createClient();
    // RLS decides whether this user can see the document row at all
    const { data: doc, error } = await supabase
      .from("documents").select("storage_path,title,mime_type").eq("id", documentId).is("deleted_at", null).single();
    if (error || !doc) throw new Error("المستند غير موجود");
    const ext = doc.storage_path.split(".").pop() ?? "";
    const url = await signedDownload(doc.storage_path, { seconds: 120, downloadName: download ? `${doc.title}.${ext}` : undefined });
    return { url, mime: doc.mime_type as string, title: doc.title as string };
  });
}

export async function setFollowup(documentId: string, followup: string, snoozeDays?: number) {
  return safe(async () => {
    await requireAction("docs.write");
    const supabase = await createClient();
    const patch: Record<string, unknown> = { followup };
    if (followup === "client_notified") patch.notified_at = new Date().toISOString();
    if (followup === "snoozed") {
      const d = new Date();
      d.setDate(d.getDate() + (snoozeDays ?? 7));
      patch.snoozed_until = d.toISOString().slice(0, 10);
    } else {
      patch.snoozed_until = null;
    }
    const { error } = await supabase.from("documents").update(patch).eq("id", documentId);
    if (error) throw error;
    revalidatePath("/alerts");
    revalidatePath("/dashboard");
  });
}

/** Drops a document out of the reminders for good by clearing its expiry date, and writes it in the activity log. */
export async function ignoreDocumentAlert(documentId: string) {
  return safe(async () => {
    const s = await requireAction("docs.write");
    const supabase = await createClient();
    const { data: doc } = await supabase.from("documents").select("title,expiry_date").eq("id", documentId).is("deleted_at", null).single();
    if (!doc) throw new Error("المستند غير موجود");
    const { error } = await supabase.from("documents").update({ expiry_date: null, followup: "done", snoozed_until: null }).eq("id", documentId);
    if (error) throw error;
    await logActivity(s.userId, "alert_ignored", "documents", {
      entityId: documentId,
      label: `${doc.title}${doc.expiry_date ? ` · كان ينتهي ${doc.expiry_date}` : ""}`,
    });
    ["/alerts", "/dashboard", "/documents"].forEach((x) => revalidatePath(x));
  });
}

export async function deleteDocument(documentId: string) {
  return safe(async () => {
    await requireAction("docs.delete");
    const supabase = await createClient();
    const { error } = await supabase.rpc("soft_delete_record", { p_table: "documents", p_id: documentId });
    if (error) throw error;
    ["/alerts", "/documents", "/dashboard"].forEach((x) => revalidatePath(x));
  });
}

export async function createRenewalTransaction(documentId: string) {
  return safe(async () => {
    const s = await requireAction("txn.write");
    const supabase = await createClient();
    const { data: d, error } = await supabase
      .from("document_center").select("client_id,title,type_name,id").eq("id", documentId).single();
    if (error || !d) throw new Error("المستند غير موجود");
    const { data: t, error: e2 } = await supabase
      .from("transactions")
      .insert({
        client_id: d.client_id,
        title: `تجديد ${d.type_name}: ${d.title}`,
        status: "in_progress",
        renewal_of_document: d.id,
        assignee_id: s.userId,
        created_by: s.userId,
      })
      .select("id")
      .single();
    if (e2 || !t) throw e2 ?? new Error("تعذر إنشاء المعاملة");
    await supabase.from("documents").update({ followup: "renewal_started" }).eq("id", documentId);
    revalidatePath("/alerts");
    return { id: t.id as string };
  });
}

const editSchema = z.object({
  title: z.string().trim().min(1, "اكتب اسم المستند").max(200),
  type_id: z.string().uuid().nullable().optional(),
  custom_type: z.string().max(60).nullable().optional(),
  issue_date: z.string().nullable().optional(),
  expiry_date: z.string().nullable().optional(),
  transaction_id: z.string().uuid().nullable().optional(),
  folder: z.string().max(300).nullable().optional(),
  tag: z.string().max(80).nullable().optional(),
});

/** Edit a document's name, type, dates and the transaction it belongs to. */
export async function updateDocument(id: string, input: z.input<typeof editSchema>) {
  return safe(async () => {
    await requireAction("docs.write");
    const v = editSchema.parse(input);
    if (v.issue_date && v.expiry_date && v.expiry_date < v.issue_date) throw new Error("تاريخ الانتهاء قبل تاريخ الإصدار");
    const supabase = await createClient();
    const typeId = v.custom_type?.trim() ? await ensureType(v.custom_type) : v.type_id;
    if (!typeId) throw new Error("اختر نوع المستند أو اكتب نوعاً جديداً");
    const { data: cur } = await supabase.from("documents").select("client_id,group_id").eq("id", id).single();
    if (!cur) throw new Error("المستند غير موجود");
    if (v.transaction_id) {
      const { data: t } = await supabase.from("transactions").select("id").eq("id", v.transaction_id).eq("client_id", cur.client_id).maybeSingle();
      if (!t) throw new Error("هذه المعاملة لا تتبع هذا العميل");
    }
    const { error } = await supabase.from("documents").update({
      title: v.title, type_id: typeId, issue_date: emptyToNull(v.issue_date ?? undefined), expiry_date: emptyToNull(v.expiry_date ?? undefined),
      transaction_id: emptyToNull(v.transaction_id ?? undefined), folder: cleanFolder(v.folder), tag: emptyToNull(v.tag?.trim() || undefined),
    }).eq("id", id);
    if (error) throw error;
    ["/alerts", "/documents", "/dashboard", `/clients/${cur.client_id}`].forEach((p) => revalidatePath(p));
  });
}

/** Move documents (with their older versions) to another client, optionally into one of that client's transactions. */
export async function moveDocuments(ids: string[], clientId: string, transactionId: string | null) {
  return safe(async () => {
    await requireAction("docs.write");
    await requireAction("docs.move");
    if (!ids.length) throw new Error("اختر مستنداً واحداً على الأقل");
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("move_documents", { p_ids: ids, p_client: clientId, p_txn: transactionId });
    if (error) throw error;
    ["/alerts", "/documents", "/clients", "/transactions", "/dashboard"].forEach((p) => revalidatePath(p));
    return { moved: Number(data ?? 0) };
  });
}

export async function listClientTransactions(clientId: string) {
  return safe(async () => {
    await requireAction();
    const supabase = await createClient();
    const { data } = await supabase.from("transactions_list").select("id,ref_no,title").eq("client_id", clientId).order("created_at", { ascending: false }).limit(100);
    return (data ?? []).map((t) => ({ id: t.id as string, label: `${t.ref_no} — ${t.title}` }));
  });
}

/** Finds a client by exact name (any kind) or creates it. Used when importing a folder per client. */
export async function ensureClient(name: string, kind: "individual" | "company" | "sponsor", parentId?: string | null) {
  return safe(async () => {
    const s = await requireAction("clients.write");
    const n = name.trim().replace(/\s+/g, " ");
    if (n.length < 2) throw new Error("اسم العميل قصير");
    const supabase = await createClient();
    let q = supabase.from("clients").select("id,kind").is("deleted_at", null).ilike("name", n.replace(/[%_]/g, ""));
    q = parentId ? q.eq("parent_id", parentId) : q.is("parent_id", null);
    const { data: found } = await q.limit(5);
    const exact = (found ?? [])[0];
    if (exact) return { id: exact.id as string, created: false };
    const { data, error } = await supabase.from("clients").insert({ name: n, kind, parent_id: kind === "company" ? null : parentId ?? null, created_by: s.userId }).select("id").single();
    if (error) throw error;
    revalidatePath("/clients");
    return { id: data.id as string, created: true };
  });
}

/** The client a document belongs to, for editing their details straight from the document preview. */
export async function getDocumentClient(documentId: string) {
  return safe(async () => {
    const s = await requireAction();
    const supabase = await createClient();
    const { data: d } = await supabase.from("documents").select("client_id").eq("id", documentId).single();
    if (!d) throw new Error("المستند غير موجود");
    const [{ data: c }, { data: companies }] = await Promise.all([
      supabase.from("clients").select("*").eq("id", d.client_id).single(),
      supabase.from("clients").select("id,name").eq("kind", "company").is("deleted_at", null).order("name"),
    ]);
    if (!c) throw new Error("العميل غير موجود");
    return {
      client: c as { id: string; kind: string; name: string; phone: string | null; whatsapp: string | null; email: string | null; notes: string | null; parent_id: string | null; id_number: string | null; nationality: string | null; license_no: string | null; contact_person: string | null; address: string | null },
      companies: ((companies ?? []) as { id: string; name: string }[]).filter((x) => x.id !== c.id),
      canEdit: s.perms.has("clients.write"),
    };
  });
}

/** Deletes many documents at once (moved to the trash, restorable). Used by the select-and-delete mode of the documents page. */
export async function deleteDocuments(ids: string[]) {
  return safe(async () => {
    await requireAction("docs.delete");
    const list = [...new Set(ids)].slice(0, 5000);
    if (!list.length) throw new Error("لم تحدد شيئاً");
    const supabase = await createClient();
    let done = 0;
    for (let i = 0; i < list.length; i += 10) {
      const res = await Promise.all(list.slice(i, i + 10).map((id) => supabase.rpc("soft_delete_record", { p_table: "documents", p_id: id })));
      const bad = res.find((r) => r.error);
      if (bad?.error) throw bad.error;
      done += res.length;
    }
    ["/documents", "/alerts", "/dashboard"].forEach((x) => revalidatePath(x));
    return { deleted: done };
  });
}

/** Makes a new client file and moves the given documents into it (e.g. a folder that should really be a client). */
export async function convertToClient(ids: string[], name: string, kind: "individual" | "company" | "sponsor", parentId?: string | null) {
  return safe(async () => {
    await requireAction("clients.write");
    await requireAction("docs.write");
    await requireAction("docs.move");
    if (!ids.length) throw new Error("لم تحدد مستنداً");
    const n = name.trim().replace(/\s+/g, " ");
    if (n.length < 2) throw new Error("اكتب اسم العميل");
    const supabase = await createClient();
    const s = await requireAction();
    let q = supabase.from("clients").select("id").is("deleted_at", null).ilike("name", n.replace(/[%_]/g, ""));
    q = parentId && kind !== "company" ? q.eq("parent_id", parentId) : q.is("parent_id", null);
    const { data: found } = await q.limit(1);
    let clientId = (found ?? [])[0]?.id as string | undefined;
    const created = !clientId;
    if (!clientId) {
      const { data, error } = await supabase.from("clients").insert({ name: n, kind, parent_id: kind === "company" ? null : parentId ?? null, created_by: s.userId }).select("id").single();
      if (error) throw error;
      clientId = data.id as string;
    }
    const { data: moved, error: me } = await supabase.rpc("move_documents", { p_ids: ids, p_client: clientId, p_txn: null });
    if (me) throw me;
    ["/documents", "/clients", "/alerts", "/dashboard"].forEach((x) => revalidatePath(x));
    return { clientId, created, moved: Number(moved ?? ids.length) };
  });
}

/**
 * Deletes whole client folders: all their documents (and their employees') go to the trash, and the client file itself
 * is deleted too unless it has transactions or quotes (those are kept, and reported back).
 */
export async function setClientsKind(clientIds: string[], kind: "individual" | "company" | "sponsor") {
  return safe(async () => {
    await requireAction("clients.write");
    const ids = [...new Set(clientIds)].slice(0, 500);
    if (!ids.length) throw new Error("لم تحدد مجلداً");
    const supabase = await createClient();
    // a company has no parent; its former employees stay attached to the company they belonged to
    const patch = kind === "company" ? { kind, parent_id: null } : { kind };
    // a company that has employees cannot become a person/sponsor: they would be left without their company
    let skip = new Set<string>();
    if (kind !== "company") {
      const { data: kids } = await supabase.from("clients").select("parent_id").is("deleted_at", null).in("parent_id", ids);
      skip = new Set(((kids ?? []) as { parent_id: string }[]).map((k) => k.parent_id));
    }
    const todo = ids.filter((i) => !skip.has(i));
    for (let i = 0; i < todo.length; i += 100) {
      const { error } = await supabase.from("clients").update(patch).is("deleted_at", null).in("id", todo.slice(i, i + 100));
      if (error) throw error;
    }
    ["/documents", "/clients", "/alerts", "/dashboard"].forEach((x) => revalidatePath(x));
    return { changed: todo.length, skipped: skip.size };
  });
}

/**
 * Moves sub-folders into a section (companies / individuals / sponsors): each folder becomes its own client file of that kind,
 * named after the folder, and its documents (with their inner sub-folders) move into it. An existing file of that kind with the same name is reused.
 */
export async function moveFoldersToSection(items: { clientId: string; path: string }[], kind: "individual" | "company" | "sponsor") {
  return safe(async () => {
    const s = await requireAction("clients.write");
    await requireAction("docs.write");
    await requireAction("docs.move");
    const list = items.map((i) => ({ clientId: i.clientId, path: cleanFolder(i.path) })).filter((i): i is { clientId: string; path: string } => !!i.path && /^[0-9a-f-]{36}$/i.test(i.clientId)).slice(0, 100);
    if (!list.length) throw new Error("لم تحدد مجلداً");
    const supabase = await createClient();
    let folders = 0, docs = 0;
    for (const it of list) {
      const leaf = it.path.split("/").pop() as string;
      if (leaf.length < 2) continue;
      const { data: found } = await supabase.from("clients").select("id").is("deleted_at", null).is("parent_id", null).eq("kind", kind).ilike("name", leaf.replace(/[%_]/g, "")).limit(1);
      let targetId = (found ?? [])[0]?.id as string | undefined;
      if (!targetId) {
        const { data, error } = await supabase.from("clients").insert({ name: leaf, kind, parent_id: null, created_by: s.userId }).select("id").single();
        if (error) throw error;
        targetId = data.id as string;
      }
      if (targetId === it.clientId) continue;
      const { data: rows, error: re } = await supabase.from("documents").select("id,folder").eq("client_id", it.clientId).not("folder", "is", null);
      if (re) throw re;
      const inside = ((rows ?? []) as { id: string; folder: string }[]).filter((r) => r.folder === it.path || r.folder.startsWith(it.path + "/"));
      const byRest = new Map<string | null, string[]>();
      inside.forEach((r) => { const rest = r.folder === it.path ? null : r.folder.slice(it.path.length + 1); byRest.set(rest, [...(byRest.get(rest) ?? []), r.id]); });
      for (const [rest, ids] of byRest) {
        for (let i = 0; i < ids.length; i += 100) {
          const { error } = await supabase.from("documents").update({ client_id: targetId, folder: rest, transaction_id: null }).in("id", ids.slice(i, i + 100));
          if (error) throw error;
        }
      }
      // empty sub-folders created by hand follow their folder
      const { data: fr } = await supabase.from("document_folders").select("id,path").eq("client_id", it.clientId);
      const mine = ((fr ?? []) as { id: string; path: string }[]).filter((f) => f.path === it.path || f.path.startsWith(it.path + "/"));
      for (const f of mine) {
        const rest = f.path === it.path ? null : f.path.slice(it.path.length + 1);
        if (rest) await supabase.from("document_folders").upsert({ client_id: targetId, path: rest, created_by: s.userId }, { onConflict: "client_id,path", ignoreDuplicates: true });
        await supabase.from("document_folders").delete().eq("id", f.id);
      }
      folders++; docs += inside.length;
    }
    ["/documents", "/clients", "/alerts", "/dashboard"].forEach((x) => revalidatePath(x));
    return { folders, docs };
  });
}

export async function deleteClientFolders(clientIds: string[]) {
  return safe(async () => {
    await requireAction("docs.delete");
    await requireAction("clients.delete");
    const roots = [...new Set(clientIds)].slice(0, 500);
    if (!roots.length) throw new Error("لم تحدد مجلداً");
    const supabase = await createClient();
    const { data: kids } = await supabase.from("clients").select("id,parent_id").is("deleted_at", null).in("parent_id", roots);
    const all = [...roots, ...((kids ?? []) as { id: string }[]).map((k) => k.id)];
    const now = new Date().toISOString();
    for (let i = 0; i < all.length; i += 100) {
      const { error } = await supabase.from("documents").update({ deleted_at: now }).is("deleted_at", null).in("client_id", all.slice(i, i + 100));
      if (error) throw error;
    }
    const busy = new Set<string>();
    for (let i = 0; i < all.length; i += 100) {
      const part = all.slice(i, i + 100);
      const [{ data: t }, { data: qq }] = await Promise.all([
        supabase.from("transactions").select("client_id").is("deleted_at", null).in("client_id", part),
        supabase.from("quotes").select("client_id").is("deleted_at", null).in("client_id", part),
      ]);
      [...(t ?? []), ...(qq ?? [])].forEach((r) => busy.add((r as { client_id: string }).client_id));
    }
    // a company with employees that must stay keeps its file too
    all.forEach((id) => { if (busy.has(id)) { const k = ((kids ?? []) as { id: string; parent_id: string }[]).find((x) => x.id === id); if (k) busy.add(k.parent_id); } });
    let deleted = 0;
    const kept: string[] = [];
    for (const id of all) {
      if (busy.has(id)) { kept.push(id); continue; }
      const { error } = await supabase.rpc("soft_delete_record", { p_table: "clients", p_id: id });
      if (error) throw error;
      deleted++;
    }
    let keptNames: string[] = [];
    if (kept.length) { const { data: nm } = await supabase.from("clients").select("name").in("id", kept.slice(0, 20)); keptNames = (nm ?? []).map((x) => x.name as string); }
    ["/documents", "/clients", "/alerts", "/dashboard"].forEach((x) => revalidatePath(x));
    return { deleted, kept: kept.length, keptNames };
  });
}

/** Creates an empty sub-folder inside a client's folder (nested folders allowed). */
export async function createFolder(clientId: string, parentPath: string, name: string) {
  return safe(async () => {
    const s = await requireAction("docs.write");
    const n = name.replace(/[\/]/g, " ").trim().replace(/\s+/g, " ");
    if (n.length < 1) throw new Error("اكتب اسم المجلد");
    const path = cleanFolder(`${parentPath}/${n}`);
    if (!path) throw new Error("اسم غير صالح");
    const supabase = await createClient();
    const { error } = await supabase.from("document_folders").upsert({ client_id: clientId, path, created_by: s.userId }, { onConflict: "client_id,path", ignoreDuplicates: true });
    if (error) throw error;
    revalidatePath("/documents");
    return { path };
  });
}

/** Removes sub-folders (and anything nested under them) that were created by hand. Documents inside are handled separately. */
export async function deleteFolderPaths(items: { clientId: string; path: string }[]) {
  return safe(async () => {
    await requireAction("docs.delete");
    const supabase = await createClient();
    for (const it of items.slice(0, 500)) {
      const p = cleanFolder(it.path);
      if (!p) continue;
      const a = await supabase.from("document_folders").delete().eq("client_id", it.clientId).eq("path", p);
      if (a.error) throw a.error;
      const { data: all, error: le } = await supabase.from("document_folders").select("id,path").eq("client_id", it.clientId);
      if (le) throw le;
      const nested = ((all ?? []) as { id: string; path: string }[]).filter((x) => x.path.startsWith(p + "/")).map((x) => x.id);
      if (nested.length) { const b = await supabase.from("document_folders").delete().in("id", nested); if (b.error) throw b.error; }
    }
    revalidatePath("/documents");
    return { ok: true };
  });
}

/** Moves one sub-folder (documents, inner folders and hand-made empty folders) to a new path, possibly under another client file. */
async function relocateFolder(supabase: Awaited<ReturnType<typeof createClient>>, fromClient: string, fromPath: string, toClient: string, toPath: string, userId: string) {
  const { data: rows, error: re } = await supabase.from("documents").select("id,folder").eq("client_id", fromClient).not("folder", "is", null);
  if (re) throw re;
  const inside = ((rows ?? []) as { id: string; folder: string }[]).filter((r) => r.folder === fromPath || r.folder.startsWith(fromPath + "/"));
  const byRest = new Map<string, string[]>();
  inside.forEach((r) => { const rest = r.folder === fromPath ? "" : r.folder.slice(fromPath.length); byRest.set(rest, [...(byRest.get(rest) ?? []), r.id]); });
  for (const [rest, ids] of byRest) {
    for (let i = 0; i < ids.length; i += 100) {
      const patch: Record<string, unknown> = { folder: toPath + rest };
      if (fromClient !== toClient) { patch.client_id = toClient; patch.transaction_id = null; }
      const { error } = await supabase.from("documents").update(patch).in("id", ids.slice(i, i + 100));
      if (error) throw error;
    }
  }
  const { data: fr } = await supabase.from("document_folders").select("id,path").eq("client_id", fromClient);
  const mine = ((fr ?? []) as { id: string; path: string }[]).filter((f) => f.path === fromPath || f.path.startsWith(fromPath + "/"));
  for (const f of mine) {
    const np = toPath + f.path.slice(fromPath.length);
    await supabase.from("document_folders").upsert({ client_id: toClient, path: np, created_by: userId }, { onConflict: "client_id,path", ignoreDuplicates: true });
    if (!(fromClient === toClient && np === f.path)) await supabase.from("document_folders").delete().eq("id", f.id);
  }
  return inside.length;
}

/** Cut & paste: moves documents and/or sub-folders into a folder (target path "" = the top of the client file). */
export async function moveItems(input: { docs: string[]; folders: { clientId: string; path: string }[] }, targetClientId: string, targetPath: string) {
  return safe(async () => {
    const s = await requireAction("docs.write");
    await requireAction("docs.move");
    if (!/^[0-9a-f-]{36}$/i.test(targetClientId)) throw new Error("المكان غير صالح");
    const tp = cleanFolder(targetPath) ?? "";
    const supabase = await createClient();
    const { data: tc } = await supabase.from("clients").select("id").eq("id", targetClientId).is("deleted_at", null).maybeSingle();
    if (!tc) throw new Error("ملف العميل غير موجود");
    let moved = 0;
    for (const f of input.folders.slice(0, 200)) {
      const p = cleanFolder(f.path);
      if (!p || !/^[0-9a-f-]{36}$/i.test(f.clientId)) continue;
      const leaf = p.split("/").pop() as string;
      const dest = tp ? `${tp}/${leaf}` : leaf;
      if (f.clientId === targetClientId && (tp === p || tp.startsWith(p + "/"))) throw new Error("لا يمكن نقل المجلد إلى داخل نفسه");
      if (f.clientId === targetClientId && dest === p) continue;
      moved += await relocateFolder(supabase, f.clientId, p, targetClientId, dest, s.userId);
    }
    const ids = [...new Set(input.docs)].filter((i) => /^[0-9a-f-]{36}$/i.test(i)).slice(0, 1000);
    if (ids.length) {
      const { data: cur, error } = await supabase.from("documents").select("id,client_id,group_id").in("id", ids);
      if (error) throw error;
      const rows = (cur ?? []) as { id: string; client_id: string; group_id: string }[];
      const other = rows.filter((r) => r.client_id !== targetClientId).map((r) => r.id);
      if (other.length) {
        const { error: me } = await supabase.rpc("move_documents", { p_ids: other, p_client: targetClientId, p_txn: null });
        if (me) throw me;
      }
      const groups = [...new Set(rows.map((r) => r.group_id))];
      for (let i = 0; i < groups.length; i += 100) {
        const { error: ue } = await supabase.from("documents").update({ folder: tp || null }).in("group_id", groups.slice(i, i + 100)).is("deleted_at", null);
        if (ue) throw ue;
      }
      moved += rows.length;
    }
    ["/documents", "/clients", "/alerts", "/dashboard"].forEach((x) => revalidatePath(x));
    return { moved };
  });
}

/** Renames a sub-folder (everything inside follows). */
export async function renameFolder(clientId: string, path: string, newName: string) {
  return safe(async () => {
    const s = await requireAction("docs.write");
    const p = cleanFolder(path);
    const n = newName.replace(/[/\\]/g, " ").trim().replace(/\s+/g, " ");
    if (!p || n.length < 1) throw new Error("اكتب الاسم الجديد");
    const parts = p.split("/");
    parts[parts.length - 1] = n;
    const dest = cleanFolder(parts.join("/"));
    if (!dest) throw new Error("اسم غير صالح");
    if (dest === p) return { ok: true };
    await relocateFolder(await createClient(), clientId, p, clientId, dest, s.userId);
    ["/documents", "/clients"].forEach((x) => revalidatePath(x));
    return { ok: true };
  });
}

/** Copy & paste: duplicates documents and/or whole sub-folders (with real copies of the files) into a folder. */
export async function copyItems(input: { docs: string[]; folders: { clientId: string; path: string }[] }, targetClientId: string, targetPath: string) {
  return safe(async () => {
    const s = await requireAction("docs.write");
    if (!/^[0-9a-f-]{36}$/i.test(targetClientId)) throw new Error("المكان غير صالح");
    const tp = cleanFolder(targetPath) ?? "";
    const supabase = await createClient();
    const { data: tc } = await supabase.from("clients").select("id").eq("id", targetClientId).is("deleted_at", null).maybeSingle();
    if (!tc) throw new Error("ملف العميل غير موجود");
    type Src = { id: string; client_id: string; type_id: string; title: string; issue_date: string | null; expiry_date: string | null; storage_path: string; mime_type: string; size_bytes: number; folder: string | null; tag: string | null; transaction_id: string | null };
    const COLS = "id,client_id,type_id,title,issue_date,expiry_date,storage_path,mime_type,size_bytes,folder,tag,transaction_id";
    const jobs: { src: Src; folder: string | null; sameSpot: boolean }[] = [];
    const extraFolders: string[] = [];

    for (const f of input.folders.slice(0, 50)) {
      const p = cleanFolder(f.path);
      if (!p || !/^[0-9a-f-]{36}$/i.test(f.clientId)) continue;
      const leaf = p.split("/").pop() as string;
      const parent = p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "";
      const same = f.clientId === targetClientId && parent === tp;
      if (f.clientId === targetClientId && (tp === p || tp.startsWith(p + "/"))) throw new Error("لا يمكن نسخ المجلد إلى داخل نفسه");
      const destLeaf = same ? `${leaf} - نسخة` : leaf;
      const dest = tp ? `${tp}/${destLeaf}` : destLeaf;
      const { data: rows, error } = await supabase.from("documents").select(COLS).eq("client_id", f.clientId).eq("is_current", true).is("deleted_at", null).not("folder", "is", null);
      if (error) throw error;
      ((rows ?? []) as Src[]).filter((r) => r.folder === p || (r.folder ?? "").startsWith(p + "/")).forEach((r) => {
        jobs.push({ src: r, folder: dest + (r.folder as string).slice(p.length), sameSpot: false });
      });
      const { data: fr } = await supabase.from("document_folders").select("path").eq("client_id", f.clientId);
      ((fr ?? []) as { path: string }[]).filter((x) => x.path === p || x.path.startsWith(p + "/")).forEach((x) => extraFolders.push(dest + x.path.slice(p.length)));
      extraFolders.push(dest);
    }

    const ids = [...new Set(input.docs)].filter((i) => /^[0-9a-f-]{36}$/i.test(i)).slice(0, 200);
    if (ids.length) {
      const { data: rows, error } = await supabase.from("documents").select(COLS).in("id", ids).is("deleted_at", null);
      if (error) throw error;
      ((rows ?? []) as Src[]).forEach((r) => jobs.push({ src: r, folder: tp || null, sameSpot: r.client_id === targetClientId && (cleanFolder(r.folder) ?? "") === tp }));
    }
    if (!jobs.length && !extraFolders.length) throw new Error("لا يوجد ما يُنسخ");
    if (jobs.length > 300) throw new Error("العدد كبير، انسخ على دفعات أصغر");

    const rowsOut = [];
    for (const j of jobs) {
      const ext = j.src.storage_path.split(".").pop() ?? "bin";
      const key = await copyStoredFile(j.src.storage_path, `clients/${targetClientId}/${crypto.randomUUID()}.${ext}`);
      rowsOut.push({
        client_id: targetClientId, type_id: j.src.type_id, title: j.sameSpot ? `${j.src.title} - نسخة` : j.src.title,
        issue_date: j.src.issue_date, expiry_date: j.src.expiry_date, storage_path: key, mime_type: j.src.mime_type, size_bytes: j.src.size_bytes,
        folder: j.folder, tag: j.src.tag, transaction_id: j.src.client_id === targetClientId ? j.src.transaction_id : null, uploaded_by: s.userId,
      });
    }
    for (let i = 0; i < rowsOut.length; i += 100) {
      const { error } = await supabase.from("documents").insert(rowsOut.slice(i, i + 100));
      if (error) throw error;
    }
    for (const path of [...new Set(extraFolders)]) {
      await supabase.from("document_folders").upsert({ client_id: targetClientId, path, created_by: s.userId }, { onConflict: "client_id,path", ignoreDuplicates: true });
    }
    ["/documents", "/clients", "/alerts", "/dashboard"].forEach((x) => revalidatePath(x));
    return { copied: rowsOut.length };
  });
}
