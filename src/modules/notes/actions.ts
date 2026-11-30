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
  audience: z.enum(["public", "private", "person"]).default("public"),
  assigned_to: z.string().optional(),
  remind_date: z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "تاريخ التذكير غير صالح"), z.literal("")]).optional(),
});

function parse(fd: FormData, me: string) {
  const v = schema.parse(formObj(fd));
  const title = emptyToNull(v.title);
  const body = (v.body ?? "").trim();
  if (!title && !body) throw new Error("اكتب عنواناً أو نص الملاحظة");
  let assigned: string | null = null;
  if (v.audience === "person") {
    if (!v.assigned_to || !/^[0-9a-f-]{36}$/i.test(v.assigned_to)) throw new Error("اختر الشخص الذي توجّه له الملاحظة");
    assigned = v.assigned_to === me ? null : v.assigned_to;
  }
  return {
    title, body, color: v.color,
    visibility: v.audience === "public" ? "public" : "private",
    assigned_to: assigned,
    remind_date: emptyToNull(v.remind_date),
  };
}

/** Only the author (or the owner / an admin) may change or remove a note. */
async function mayEdit(id: string, userId: string, role: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("notes").select("created_by").eq("id", id).maybeSingle();
  if (!data) throw new Error("الملاحظة غير موجودة");
  if (data.created_by !== userId && role !== "owner" && role !== "admin") throw new Error("يمكن لكاتب الملاحظة فقط تعديلها");
  return supabase;
}

export async function createNote(fd: FormData): Promise<Result> {
  return safe(async () => {
    const s = await requireAction();
    const row = parse(fd, s.userId);
    const supabase = await createClient();
    const { error } = await supabase.from("notes").insert({ ...row, created_by: s.userId });
    if (error) throw error;
    ["/notes", "/alerts", "/dashboard"].forEach((p) => revalidatePath(p));
  });
}

export async function updateNote(id: string, fd: FormData): Promise<Result> {
  return safe(async () => {
    const s = await requireAction();
    const row = parse(fd, s.userId);
    const supabase = await mayEdit(id, s.userId, s.profile.role);
    const { error } = await supabase.from("notes").update({ ...row, done: false, done_at: null, updated_at: new Date().toISOString() }).eq("id", id);
    if (error) throw error;
    ["/notes", "/alerts", "/dashboard"].forEach((p) => revalidatePath(p));
  });
}

export async function setNotePinned(id: string, pinned: boolean): Promise<Result> {
  return safe(async () => {
    const s = await requireAction();
    const supabase = await mayEdit(id, s.userId, s.profile.role);
    const { error } = await supabase.from("notes").update({ pinned }).eq("id", id);
    if (error) throw error;
    revalidatePath("/notes");
  });
}

/** The author, the person it is addressed to, or anyone for a public note can tick a reminder off. */
export async function setNoteDone(id: string, done: boolean): Promise<Result> {
  return safe(async () => {
    await requireAction();
    const supabase = await createClient();
    const { error } = await supabase.from("notes").update({ done, done_at: done ? new Date().toISOString() : null }).eq("id", id);
    if (error) throw error;
    ["/notes", "/alerts", "/dashboard"].forEach((p) => revalidatePath(p));
  });
}

export async function deleteNote(id: string): Promise<Result> {
  return safe(async () => {
    const s = await requireAction();
    const supabase = await mayEdit(id, s.userId, s.profile.role);
    const { error } = await supabase.from("notes").delete().eq("id", id);
    if (error) throw error;
    ["/notes", "/alerts", "/dashboard"].forEach((p) => revalidatePath(p));
  });
}
