"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { logActivity } from "@/lib/activity";

export async function signIn(_: { error?: string } | undefined, fd: FormData): Promise<{ error?: string }> {
  const email = String(fd.get("email") ?? "").trim();
  const password = String(fd.get("password") ?? "");
  const next = String(fd.get("next") ?? "/dashboard");
  if (!email || !password) return { error: "أدخل البريد وكلمة المرور" };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data?.user) {
    await logActivity(null, "login_failed", "session", { entityId: email, label: email });
    return { error: "بيانات الدخول غير صحيحة" };
  }
  await logActivity(data.user.id, "login", "session", { label: "البريد وكلمة المرور" });
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard");
}

export async function signOut() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (data?.user) await logActivity(data.user.id, "logout", "session");
  await supabase.auth.signOut();
  redirect("/login");
}
