"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAction } from "@/lib/auth";
import { safe, formObj, emptyToNull, type Result } from "@/lib/action";

const schema = z.object({
  full_name: z.string().trim().min(2, "اكتب اسمك").max(80),
  phone: z.string().trim().max(30).optional(),
});

/** Everyone can edit their own name and phone (the role and permissions stay with the owner). */
export async function updateMyProfile(fd: FormData): Promise<Result> {
  return safe(async () => {
    const s = await requireAction();
    const v = schema.parse(formObj(fd));
    const { error } = await createAdminClient().from("profiles").update({ full_name: v.full_name, phone: emptyToNull(v.phone) }).eq("id", s.userId);
    if (error) throw error;
    revalidatePath("/", "layout");
  });
}

/** Save (or clear) the profile picture: a small image sent as a data URL. */
export async function setMyAvatar(dataUrl: string | null): Promise<Result> {
  return safe(async () => {
    const s = await requireAction();
    if (dataUrl !== null && (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(dataUrl) || dataUrl.length > 200_000)) throw new Error("الصورة غير صالحة أو كبيرة");
    const { error } = await createAdminClient().from("profiles").update({ avatar: dataUrl }).eq("id", s.userId);
    if (error) throw error;
    revalidatePath("/", "layout");
  });
}
