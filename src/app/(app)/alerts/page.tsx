import { PageHeader } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { requirePage } from "@/lib/auth";
import { ownerName } from "@/lib/owner";
import { AlertsBoard, type AlertRow } from "./alerts-board";
import { RemindersPanel, type ReminderRow } from "./reminders-panel";
import { NoteReminders, type NoteReminder } from "@/components/notes/note-reminders";

export const metadata = { title: "التنبيهات" };

export default async function AlertsPage() {
  const s = await requirePage();
  const supabase = await createClient();
  const [{ data: baseRows }, { data: types }, { data: reminders }, { data: folders }, { data: noteRows }] = await Promise.all([
    supabase.from("document_center").select("*").order("expiry_date"),
    supabase.from("document_types").select("id,name").order("sort_order"),
    supabase.from("reminders").select("id,title,note,remind_date,remind_time,done").order("done").order("remind_date"),
    supabase.from("documents").select("id,folder").eq("is_current", true).is("deleted_at", null).not("expiry_date", "is", null),
    supabase.from("notes").select("id,title,body,remind_date,visibility,assigned_to,created_by").not("remind_date", "is", null).eq("done", false).order("remind_date").limit(50),
  ]);
  const noteReminders = ((noteRows ?? []) as (NoteReminder & { visibility: string; assigned_to: string | null; created_by: string | null })[])
    .filter((n) => n.visibility === "public" || n.created_by === s.userId || n.assigned_to === s.userId);
  const folderOf = new Map((folders ?? []).map((f) => [f.id as string, (f.folder as string | null) ?? ""]));
  const rows = (baseRows ?? []).map((r) => ({ ...r, owner_name: ownerName(folderOf.get(r.id as string), r.client_name as string), owner_hint: "" }));
  return (
    <>
      <PageHeader title="التنبيهات والتذكيرات" description="أضف تذكيراتك الخاصة بأي تاريخ، وتابع المستندات التي انتهت أو ستنتهي قريباً. بعد التجديد اضغط «رفع النسخة المجددة» وسيُغلق التنبيه تلقائياً." />
      <NoteReminders rows={noteReminders} />
      <div className="mb-4">
        <RemindersPanel rows={(reminders ?? []) as ReminderRow[]} />
      </div>
      <AlertsBoard
        rows={rows as unknown as AlertRow[]}
        types={types ?? []}
        canWrite={s.perms.has("docs.write")}
        canTxn={s.perms.has("txn.write")}
      />
    </>
  );
}
