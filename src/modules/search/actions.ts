"use server";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth";
import { arPattern } from "@/lib/ar-search";

export type SearchHit = { type: "client" | "transaction" | "document"; id: string; title: string; sub?: string; href: string };

export async function searchAll(q: string): Promise<SearchHit[]> {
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
    supabase.from("documents").select("id,title,folder,client_id,clients(name)").is("deleted_at", null).eq("is_current", true).or(`title.ilike.${likeQ},folder.ilike.${likeQ}`).limit(10),
  ]);
  // files that belong to a client whose name matches (e.g. typing the client's name finds their documents)
  const ids = (c.data ?? []).map((r) => r.id as string);
  const byClient = ids.length
    ? await supabase.from("documents").select("id,title,folder,client_id,clients(name)").is("deleted_at", null).eq("is_current", true).in("client_id", ids).limit(10)
    : { data: [] as typeof f.data };

  const hits: SearchHit[] = [];
  (c.data ?? []).forEach((r) => hits.push({ type: "client", id: r.id, title: r.name, sub: r.phone ?? undefined, href: `/clients/${r.id}` }));
  (t.data ?? []).forEach((r) => hits.push({ type: "transaction", id: r.id, title: `${r.ref_no} — ${r.title}`, sub: r.client_name, href: `/transactions/${r.id}` }));
  const seen = new Set<string>();
  [...(f.data ?? []), ...(byClient.data ?? [])].forEach((r) => {
    if (seen.has(r.id)) return;
    seen.add(r.id);
    const cn = (r as unknown as { clients: { name: string } | null }).clients?.name;
    const folder = (r as { folder?: string | null }).folder;
    hits.push({ type: "document", id: r.id, title: r.title, sub: [cn, folder].filter(Boolean).join(" · ") || undefined, href: `/clients/${r.client_id}?tab=documents` });
  });
  return hits;
}
