"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAction } from "@/lib/auth";
import { safe, formObj, emptyToNull, type Result } from "@/lib/action";

const schema = z.object({
  title: z.string().trim().max(120).optional(),
  body: z.string().max(8000).optional(),
  color: z.enum(["plain", "yellow", "green", "blue", "rose", "violet"]).default("plain"),
});

function parse(fd: FormData) {
  const v = schema.parse(formObj(fd));
  const title = emptyToNull(v.title);
  const body = (v.body ?? "").trim();
  if (!title && !body) throw new Error("اكتب عنواناً أو نص الملاحظة");
  return { title, body, color: v.color };
}

export async function createNote(fd: FormData): Promise<Result> {
  return safe(async () => {
    const s = await requireAction();
    const row = parse(fd);
    const supabase = await createClient();
    const { error } = await supabase.from("notes").insert({ ...row, created_by: s.userId });
    if (error) throw error;
    revalidatePath("/notes");
  });
}

export async function updateNote(id: string, fd: FormData): Promise<Result> {
  return safe(async () => {
    await requireAction();
    const row = parse(fd);
    const supabase = await createClient();
    const { error } = await supabase.from("notes").update({ ...row, updated_at: new Date().toISOString() }).eq("id", id);
    if (error) throw error;
    revalidatePath("/notes");
  });
}

export async function setNotePinned(id: string, pinned: boolean): Promise<Result> {
  return safe(async () => {
    await requireAction();
    const supabase = await createClient();
    const { error } = await supabase.from("notes").update({ pinned }).eq("id", id);
    if (error) throw error;
    revalidatePath("/notes");
  });
}

export async function deleteNote(id: string): Promise<Result> {
  return safe(async () => {
    await requireAction();
    const supabase = await createClient();
    const { error } = await supabase.from("notes").delete().eq("id", id);
    if (error) throw error;
    revalidatePath("/notes");
  });
}
