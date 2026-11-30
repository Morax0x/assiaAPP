import Link from "next/link";
import { Card, CardHeader } from "@/components/ui/card";
import { Select } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { ActivityList } from "@/components/users/activity-list";
import { createClient } from "@/lib/supabase/server";
import { requirePage } from "@/lib/auth";
import { KINDS, type AuditRow } from "@/lib/activity-labels";
import { cn } from "@/lib/utils";

export const metadata = { title: "سجل النشاط" };

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ u?: string; k?: string }> }) {
  await requirePage("audit.view");
  const { u, k } = await searchParams;
  const kind = KINDS.find((x) => x.key === k) ?? KINDS[0];
  const supabase = await createClient();
  let query = supabase.from("audit_log").select("*").order("at", { ascending: false }).limit(300);
  if (u) query = query.eq("user_id", u);
  if ("actions" in kind) query = query.in("action", [...kind.actions]);
  const [{ data }, { data: users }] = await Promise.all([query, supabase.from("profiles").select("id,full_name").order("full_name")]);
  const names = new Map((users ?? []).map((p) => [p.id as string, p.full_name as string]));
  const href = (key: string) => `/settings/audit?${new URLSearchParams({ ...(u ? { u } : {}), ...(key !== "all" ? { k: key } : {}) }).toString()}`;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {KINDS.map((x) => (
          <Link key={x.key} href={href(x.key)} className={cn("rounded-xl border px-3.5 py-2 text-sm font-medium transition-colors", x.key === kind.key ? "border-navy bg-navy text-white" : "border-line bg-surface text-ink-2 hover:border-line-strong")}>
            {x.label}
          </Link>
        ))}
        <form className="ms-auto flex items-center gap-2" action="/settings/audit">
          {k && <input type="hidden" name="k" value={k} />}
          <Select name="u" defaultValue={u ?? ""} className="h-10 w-48" aria-label="الشخص">
            <option value="">كل الأشخاص</option>
            {(users ?? []).map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
          </Select>
          <Button type="submit" variant="outline" size="sm">تصفية</Button>
        </form>
      </div>
      <Card>
        <CardHeader title={`${kind.label}${u && names.get(u) ? ` — ${names.get(u)}` : ""}`} action={<span className="text-xs text-ink-3">آخر {data?.length ?? 0} عملية</span>} />
        <ActivityList rows={(data ?? []) as AuditRow[]} names={names} />
      </Card>
    </>
  );
}
