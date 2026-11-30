import { PageHeader } from "@/components/ui/card";
import { requirePage } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { NotesBoard, type NoteRow, type Person } from "./notes-board";

export const metadata = { title: "الملاحظات" };

export default async function NotesPage() {
  const s = await requirePage();
  const supabase = await createClient();
  const [{ data }, { data: people }] = await Promise.all([
    supabase.from("notes").select("id,title,body,color,pinned,visibility,assigned_to,remind_date,done,created_by,created_at,updated_at")
      .order("pinned", { ascending: false }).order("updated_at", { ascending: false }).limit(400),
    supabase.from("profiles").select("id,full_name").eq("is_active", true).order("full_name"),
  ]);
  const me = s.userId;
  // private notes are only for the author and the person they are addressed to
  const rows = ((data ?? []) as NoteRow[]).filter((n) => n.visibility === "public" || n.created_by === me || n.assigned_to === me);
  return (
    <>
      <PageHeader title="الملاحظات" description="ملاحظات عامة يراها الجميع، أو خاصة بك، أو موجّهة لزميل، مع تذكير بتاريخ يظهر في التنبيهات." />
      <NotesBoard rows={rows} people={(people ?? []) as Person[]} me={me} isAdmin={s.profile.role === "owner" || s.profile.role === "admin"} />
    </>
  );
}
