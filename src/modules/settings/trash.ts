"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAction } from "@/lib/auth";
import { safe, type Result } from "@/lib/action";
import { createAdminClient } from "@/lib/supabase/admin";
import { purgeClients, purgeDocuments } from "@/lib/trash-purge";

export async function restoreRecord(table: "clients" | "transactions" | "documents", id: string): Promise<Result> {
  return safe(async () => {
    await requireAction();
    const supabase = await createClient();
    const { error } = await supabase.rpc("restore_record", { p_table: table, p_id: id });
    if (error) throw error;
    ["/settings/trash", "/clients", "/transactions", "/documents", "/alerts", "/dashboard"].forEach((p) => revalidatePath(p));
  });
}

/** Permanent delete of one item from the trash (documents also lose their stored files). Transactions are never erased. */
export async function purgeRecord(table: "clients" | "documents", id: string): Promise<Result> {
  return safe(async () => {
    const s = await requireAction(table === "clients" ? "clients.delete" : "docs.delete");
    void s;
    const admin = createAdminClient();
    if (table === "documents") await purgeDocuments(admin, { ids: [id] });
    else if (!(await purgeClients(admin, { ids: [id] }))) throw new Error("لا يمكن حذفه نهائياً لأن عليه معاملات أو سجلات مرتبطة");
    revalidatePath("/settings/trash");
  });
}

/** Empties the trash: every deleted document (with its files) and every deleted client file nothing depends on. */
export async function emptyTrash(): Promise<Result<{ docs: number; clients: number }>> {
  return safe(async () => {
    const p = (await requireAction()).perms;
    const admin = createAdminClient();
    let docs = 0, clients = 0;
    if (p.has("docs.delete")) for (let i = 0; i < 50; i++) { const n = await purgeDocuments(admin, {}); docs += n; if (!n) break; }
    if (p.has("clients.delete")) clients = await purgeClients(admin, {});
    revalidatePath("/settings/trash");
    return { docs, clients };
  });
}
