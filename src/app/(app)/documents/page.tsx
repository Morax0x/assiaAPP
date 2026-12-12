import Link from "next/link";
import { FolderUp, Upload } from "lucide-react";
import { PageHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { requirePage } from "@/lib/auth";
import { DocumentsLibrary } from "./documents-library";
import { LIB_SELECT, toLibDocs } from "@/lib/documents-data";

export const metadata = { title: "المستندات" };

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<{ q?: string; c?: string; d?: string }> }) {
  const { q: initialQ, c: openClient, d: openDirs } = await searchParams;
  const s = await requirePage();
  const supabase = await createClient();
  // every document, fetched in pages: nothing is cut off, however many files the office has
  const fetchAllDocs = async () => {
    const all: unknown[] = [];
    for (let from = 0; from < 100000; from += 1000) {
      const { data: part } = await supabase.from("documents").select(LIB_SELECT)
        .eq("is_current", true).is("deleted_at", null).order("created_at", { ascending: false }).order("id").range(from, from + 999);
      all.push(...(part ?? []));
      if ((part ?? []).length < 1000) break;
    }
    return { data: all };
  };
  const [{ data }, { data: types }, { data: os }, { data: allClients }, { data: folderRows }] = await Promise.all([
    fetchAllDocs(),
    supabase.from("document_types").select("id,name").order("sort_order"),
    supabase.from("office_settings").select("critical_days").single(),
    supabase.from("clients").select("id,name,kind,parent_id").is("deleted_at", null).order("name"),
    supabase.from("document_folders").select("client_id,path"),
  ]);
  const { docs } = toLibDocs(data ?? []);
  return (
    <>
      <PageHeader
        title="المستندات"
        description={`${docs.length} مستند — كل ملفات العملاء والمعاملات في مكان واحد`}
        actions={s.perms.has("docs.write") && <>{s.perms.has("docs.import") && <Button asChild variant="outline"><Link href="/documents/import"><FolderUp /> رفع مجلد كامل</Link></Button>}<Button asChild><Link href="/documents/new"><Upload /> رفع مستندات</Link></Button></>}
      />
      <DocumentsLibrary initialQ={initialQ} initialOpen={openClient ? { clientId: openClient, dirs: (openDirs ?? "").split("/").map((x) => x.trim()).filter(Boolean) } : undefined} canShare={s.perms.has("share.create")} docs={docs} types={types ?? []} critical={os?.critical_days ?? 14} canWrite={s.perms.has("docs.write")} canMove={s.perms.has("docs.move")} canDelete={s.perms.has("docs.delete")} canDeleteClients={s.perms.has("docs.delete") && s.perms.has("clients.delete")} canConvert={s.perms.has("clients.write") && s.perms.has("docs.move")} canOpen={s.perms.has("docs.open")} canCreateClient={s.perms.has("clients.write")} folderRows={(folderRows ?? []) as { client_id: string; path: string }[]} moveTargets={(allClients ?? []).map((c) => ({ id: c.id as string, name: c.name as string, kind: c.kind as string, parent_id: (c.parent_id ?? null) as string | null }))} />
    </>
  );
}
