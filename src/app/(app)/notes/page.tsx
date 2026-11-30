import { PageHeader } from "@/components/ui/card";
import { requirePage } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { NotesBoard, type NoteRow } from "./notes-board";

export const metadata = { title: "الملاحظات" };

export default async function NotesPage() {
  await requirePage();
  const supabase = await createClient();
  const { data } = await supabase
    .from("notes")
    .select("id,title,body,color,pinned,created_at,updated_at,profiles(full_name)")
    .order("pinned", { ascending: false })
    .order("updated_at", { ascending: false })
    .limit(300);
  return (
    <>
      <PageHeader title="الملاحظات" description="دوّن أي ملاحظة أو فكرة أو رقم تريد تذكّره. يراها كل من يستخدم النظام." />
      <NotesBoard rows={(data ?? []) as unknown as NoteRow[]} />
    </>
  );
}
