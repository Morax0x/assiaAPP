"use server";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth";
import { arMatch, arPattern } from "@/lib/ar-search";

export type SearchHit = { type: "client" | "transaction" | "folder" | "document"; id: string; title: string; sub?: string; href: string };

/** Default: clients, transactions and folders. `wide` also looks inside file names (and the files of matching clients). */
export async function searchAll(q: string, wide = false): Promise<SearchHit[]> {
  const s = await getSession();
  if (!s) return [];
  const term = q.trim();
  if (term.length < 2) return [];
  const supabase = await createClient();
  const like = arPattern(term);
  const likeQ = `"${like}"`;
  const [c, t, f] = await Promise.all([
    supabase.from("clients").select("id,name,phone,kind,parent_id").is("deleted_at", null).or(`name.ilike.${likeQ},phone.ilike.${likeQ},email.ilike.${likeQ}`).limit(8),
    supabase.from("transactions_list").select("id,ref_no,title,client_name").or(`ref_no.ilike.${likeQ},title.ilike.${likeQ},client_name.ilike.${likeQ}`).limit(8),
    supabase.from("documents").select("id,title,folder,client_id,clients(name)").is("deleted_at", null).eq("is_current", true).or(wide ? `title.ilike.${likeQ},folder.ilike.${likeQ}` : `folder.ilike.${likeQ}`).limit(60),
  ]);
  const hits: SearchHit[] = [];
  (c.data ?? []).forEach((r) => hits.push({ type: "client", id: r.id, title: r.name, sub: r.phone ?? undefined, href: `/clients/${r.id}` }));
  (t.data ?? []).forEach((r) => hits.push({ type: "transaction", id: r.id, title: `${r.ref_no} — ${r.title}`, sub: r.client_name, href: `/transactions/${r.id}` }));
  // folders: derived from the folder path of matching files (one hit per folder)
  const folders = new Map<string, SearchHit>();
  (f.data ?? []).forEach((r) => {
    const folder = ((r as { folder?: string | null }).folder ?? "").split("/").map((x) => x.trim()).filter(Boolean);
    if (!folder.length) return;
    const key = `${r.client_id}|${folder.join("/")}`;
    if (folders.has(key)) return;
    const cn = (r as unknown as { clients: { name: string } | null }).clients?.name;
    const leaf = folder[folder.length - 1];
    folders.set(key, { type: "folder", id: key, title: leaf, sub: [cn, folder.slice(0, -1).join(" › ")].filter(Boolean).join(" · ") || undefined, href: `/documents?c=${r.client_id}&d=${encodeURIComponent(folder.join("/"))}` });
  });
  hits.push(...[...folders.values()].slice(0, 8));
  if (wide) {
    const ids = (c.data ?? []).map((r) => r.id as string);
    const byClient = ids.length
      ? await supabase.from("documents").select("id,title,folder,client_id,clients(name)").is("deleted_at", null).eq("is_current", true).in("client_id", ids).limit(10)
      : { data: [] as typeof f.data };
    const seen = new Set<string>();
    [...(f.data ?? []).filter((r) => arMatch(r.title, term)), ...(byClient.data ?? [])].forEach((r) => {
      if (seen.has(r.id)) return;
      seen.add(r.id);
      const cn = (r as unknown as { clients: { name: string } | null }).clients?.name;
      const folder = (r as { folder?: string | null }).folder;
      hits.push({ type: "document", id: r.id, title: r.title, sub: [cn, folder].filter(Boolean).join(" · ") || undefined, href: `/clients/${r.client_id}?tab=documents` });
    });
  }
  return hits;
}
