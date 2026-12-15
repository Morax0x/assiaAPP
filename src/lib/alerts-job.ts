import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { pushToOwner } from "@/lib/push";

/**
 * Daily job: for every current document, find the smallest reminder threshold the
 * remaining days have crossed; if that (document, threshold) hasn't been sent yet,
 * push to the owner. Idempotent via alert_dispatches. Expired docs use threshold 0.
 */
export async function runAlertsJob() {
  const admin = createAdminClient();
  const today = new Date().toISOString().slice(0, 10);
  const [{ data: docs }, { data: os }, { data: types }, { data: sent }] = await Promise.all([
    admin.from("documents")
      .select("id,title,expiry_date,type_id,followup,snoozed_until,folder,clients(name)")
      .eq("is_current", true).is("deleted_at", null).not("expiry_date", "is", null),
    admin.from("office_settings").select("default_reminder_days").single(),
    admin.from("document_types").select("id,name,reminder_days"),
    admin.from("alert_dispatches").select("document_id,threshold"),
  ]);
  const defaults: number[] = os?.default_reminder_days ?? [90, 60, 30, 14, 7];
  const typeMap = new Map((types ?? []).map((t) => [t.id, t]));
  const done = new Set((sent ?? []).map((s) => `${s.document_id}:${s.threshold}`));

  const due: { id: string; threshold: number; days: number; client: string; label: string }[] = [];
  for (const d of docs ?? []) {
    if (d.followup === "done" || d.followup === "renewal_started" || d.followup === "client_notified") continue;
    if (d.snoozed_until && d.snoozed_until > today) continue;
    const days = Math.ceil((new Date(d.expiry_date + "T00:00:00").getTime() - new Date(today + "T00:00:00").getTime()) / 86400000);
    const t = typeMap.get(d.type_id);
    const list = [...((t?.reminder_days as number[] | null) ?? defaults)].sort((a, b) => a - b);
    let threshold: number | null = null;
    if (days < 0) threshold = 0;
    else threshold = list.find((x) => days <= x) ?? null;
    if (threshold === null || done.has(`${d.id}:${threshold}`)) continue;
    const segs = ((d as { folder?: string | null }).folder ?? "").split("/").map((x) => x.trim()).filter(Boolean);
    due.push({ id: d.id, threshold, days, client: segs.length ? segs[segs.length - 1] : (d as unknown as { clients: { name: string } | null }).clients?.name ?? "", label: `${t?.name ?? "مستند"}` });
  }
  if (!due.length) return { sent: 0, docs: 0 };

  // One notification for everything due; documents of the same person are folded into one line.
  due.sort((a, b) => a.days - b.days);
  const when = (d: number) => (d < 0 ? `متأخر ${-d} يوم` : d === 0 ? "ينتهي اليوم" : d === 1 ? "ينتهي غداً" : `بعد ${d} يوم`);
  const people = new Map<string, typeof due>();
  for (const x of due) people.set(x.client, [...(people.get(x.client) ?? []), x]);
  const lines = [...people.entries()].map(([client, docs]) => {
    const labels = [...new Set(docs.map((d) => d.label))].join("، ");
    const first = docs[0].days, last = docs[docs.length - 1].days;
    const span = docs.length === 1 || first === last ? when(first) : first < 0 && last < 0 ? `متأخرة ${-last} إلى ${-first} يوم` : first >= 0 ? `بعد ${first} إلى ${last} يوم` : `${when(first)} وحتى بعد ${last} يوم`;
    return `${client || "بدون اسم"}: ${labels} · ${span}`;
  });
  const top = lines.slice(0, 3);
  const more = lines.length > 3 ? `\nو${lines.length - 3} آخرين` : "";
  const delivered = await pushToOwner({
    title: people.size === 1 ? `${due.length} ${due.length === 1 ? "مستند" : "مستندات"} تحتاج متابعة` : `${due.length} مستند لـ ${people.size} أشخاص تحتاج متابعة`,
    body: top.join("\n") + more,
    url: "/alerts",
    tag: "doc-alerts",
  });
  // Mark as dispatched even with zero devices registered? No: only when delivered, so enabling push later still alerts.
  if (delivered > 0) {
    await admin.from("alert_dispatches").upsert(due.map((x) => ({ document_id: x.id, threshold: x.threshold })), { onConflict: "document_id,threshold" });
  }
  return { sent: delivered, docs: due.length };
}
