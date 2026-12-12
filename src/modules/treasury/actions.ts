"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAction } from "@/lib/auth";
import { safe, formObj, emptyToNull, type Result } from "@/lib/action";
import { logActivity } from "@/lib/activity";

const expenseSchema = z.object({
  amount: z.coerce.number().positive("المبلغ يجب أن يكون أكبر من صفر"),
  account_id: z.string().uuid("اختر الحساب"),
  category_id: z.string().min(1, "اختر البند"),
  category_new: z.string().max(60).optional(),
  description: z.string().optional(),
  receipt_path: z.string().optional(),
  occurred_at: z.string().optional(),
});

function done() {
  ["/treasury", "/dashboard"].forEach((p) => revalidatePath(p));
}

export async function addExpense(fd: FormData): Promise<Result> {
  return safe(async () => {
    const s = await requireAction("treasury.write");
    const v = expenseSchema.parse(formObj(fd));
    if (v.receipt_path && !v.receipt_path.startsWith("expenses/")) throw new Error("مسار الإيصال غير صالح");
    const supabase = await createClient();
    // the item can be typed by hand (or the built-in "رصيد"): reuse an existing item with that name, else create it
    let categoryId = v.category_id;
    if (!/^[0-9a-f-]{36}$/i.test(categoryId)) {
      const name = (categoryId === "__new" ? v.category_new ?? "" : categoryId.replace(/^new:/, "")).trim().replace(/\s+/g, " ");
      if (name.length < 2) throw new Error("اكتب اسم البند");
      const admin = createAdminClient();
      const { data: ex } = await admin.from("expense_categories").select("id").ilike("name", name.replace(/[%_]/g, "")).limit(1);
      if (ex?.[0]) categoryId = ex[0].id as string;
      else {
        const { data: made, error: ce } = await admin.from("expense_categories").insert({ name }).select("id").single();
        if (ce) throw ce;
        categoryId = made.id as string;
      }
    }
    const { error } = await supabase.from("ledger_entries").insert({
      account_id: v.account_id, direction: "out", kind: "expense", amount: v.amount,
      category_id: categoryId, description: emptyToNull(v.description), receipt_path: emptyToNull(v.receipt_path),
      occurred_at: v.occurred_at ? new Date(v.occurred_at).toISOString() : new Date().toISOString(),
      created_by: s.userId,
    });
    if (error) throw error;
    done();
  });
}

/** Edit an operating expense in place (amount, account, item, date, description). */
export async function updateExpense(id: string, fd: FormData): Promise<Result> {
  return safe(async () => {
    await requireAction("treasury.write");
    const v = expenseSchema.parse(formObj(fd));
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("حركة غير صالحة");
    const supabase = await createClient();
    const { data: cur } = await supabase.from("ledger_entries").select("id,kind,voided_at").eq("id", id).maybeSingle();
    if (!cur || cur.kind !== "expense") throw new Error("هذه الحركة ليست مصروفاً");
    if (cur.voided_at) throw new Error("الحركة ملغاة");
    let categoryId = v.category_id;
    if (!/^[0-9a-f-]{36}$/i.test(categoryId)) {
      const name = (categoryId === "__new" ? v.category_new ?? "" : categoryId.replace(/^new:/, "")).trim().replace(/\s+/g, " ");
      if (name.length < 2) throw new Error("اكتب اسم البند");
      const admin = createAdminClient();
      const { data: ex } = await admin.from("expense_categories").select("id").ilike("name", name.replace(/[%_]/g, "")).limit(1);
      if (ex?.[0]) categoryId = ex[0].id as string;
      else {
        const { data: made, error: ce } = await admin.from("expense_categories").insert({ name }).select("id").single();
        if (ce) throw ce;
        categoryId = made.id as string;
      }
    }
    const patch: Record<string, unknown> = {
      account_id: v.account_id, amount: v.amount, category_id: categoryId, description: emptyToNull(v.description),
    };
    if (v.occurred_at) patch.occurred_at = new Date(v.occurred_at).toISOString();
    if (v.receipt_path) patch.receipt_path = v.receipt_path;
    const { error } = await supabase.from("ledger_entries").update(patch).eq("id", id);
    if (error) throw error;
    done();
  });
}

export async function addTransfer(fd: FormData): Promise<Result> {
  return safe(async () => {
    await requireAction("treasury.write");
    const o = formObj(fd);
    const v = z.object({
      from: z.string().uuid("اختر حساب المصدر"), to: z.string().uuid("اختر حساب الوجهة"),
      amount: z.coerce.number().positive("المبلغ يجب أن يكون أكبر من صفر"), note: z.string().optional(),
      occurred_at: z.string().optional(), reference_no: z.string().max(80).optional(),
    }).parse(o);
    if (v.from === v.to) throw new Error("اختر حسابين مختلفين");
    const supabase = await createClient();
    const { error } = await supabase.rpc("record_internal_transfer", { p_from: v.from, p_to: v.to, p_amount: v.amount, p_note: emptyToNull(v.note), p_occurred_at: emptyToNull(v.occurred_at), p_reference: emptyToNull(v.reference_no) });
    if (error) throw error;
    done();
  });
}

export async function reconcile(fd: FormData): Promise<Result> {
  return safe(async () => {
    await requireAction("treasury.write");
    const o = formObj(fd);
    const v = z.object({
      account_id: z.string().uuid(), actual: z.coerce.number().min(0, "الرصيد الفعلي غير صالح"), note: z.string().optional(),
    }).parse(o);
    const supabase = await createClient();
    const { error } = await supabase.rpc("reconcile_account", { p_account: v.account_id, p_actual: v.actual, p_note: emptyToNull(v.note), p_adjust: o.adjust === "on" });
    if (error) throw error;
    done();
  });
}

/** Sets the cash/card balances to the numbers the office really has: each changed account gets one adjustment entry for the difference. */
export async function setBalances(fd: FormData): Promise<Result> {
  return safe(async () => {
    await requireAction("treasury.write");
    const o = formObj(fd);
    const supabase = await createClient();
    const { data: bal } = await supabase.from("account_balances").select("account_id,balance");
    const cur = new Map((bal ?? []).map((b) => [b.account_id as string, Number(b.balance)]));
    let changed = 0;
    for (const [k, raw] of Object.entries(o)) {
      if (!k.startsWith("bal_") || String(raw).trim() === "") continue;
      const id = k.slice(4);
      const target = Number(raw);
      if (!z.string().uuid().safeParse(id).success || !Number.isFinite(target)) throw new Error("مبلغ غير صالح");
      const now = cur.get(id);
      if (now === undefined || Math.abs(target - now) < 0.005) continue;
      const { error } = await supabase.rpc("reconcile_account", { p_account: id, p_actual: target, p_note: emptyToNull(String(o.note ?? "")) ?? "تعديل الرصيد يدوياً", p_adjust: true });
      if (error) throw error;
      changed++;
    }
    if (!changed) throw new Error("لم يتغير أي رصيد");
    done();
  });
}

export async function voidEntry(id: string): Promise<Result> {
  return safe(async () => {
    await requireAction("treasury.write");
    const supabase = await createClient();
    const { error } = await supabase.rpc("void_ledger_entry", { p_id: id });
    if (error) throw error;
    done();
  });
}

/** Owner only: take a movement off the home page list (or put it back). Never changes balances or the books. */
async function setDashboardHidden(id: string, hidden: boolean): Promise<Result> {
  return safe(async () => {
    const s = await requireAction("treasury.view");
    if (s.profile.role !== "owner") throw new Error("هذا الإجراء لصاحب العمل فقط");
    const { error } = await createAdminClient().from("ledger_entries").update({ dashboard_hidden: hidden }).eq("id", id);
    if (error) throw new Error("تعذر التنفيذ");
    await logActivity(s.userId, hidden ? "dashboard_hide" : "dashboard_show", "ledger_entries", { entityId: id });
    done();
  });
}
export async function hideFromDashboard(id: string): Promise<Result> { return setDashboardHidden(id, true); }
export async function showOnDashboard(id: string): Promise<Result> { return setDashboardHidden(id, false); }

export async function saveAccount(fd: FormData): Promise<Result> {
  return safe(async () => {
    await requireAction("settings.manage");
    const v = z.object({
      id: z.string().optional(), name: z.string().min(2, "الاسم مطلوب"),
      kind: z.enum(["cash", "bank", "other"]), opening_balance: z.coerce.number().default(0), is_external: z.string().optional(),
    }).parse(formObj(fd));
    const supabase = await createClient();
    if (v.id) {
      const { error } = await supabase.from("accounts").update({ name: v.name, is_external: v.is_external === "on" }).eq("id", v.id);
      if (error) throw error;
    } else {
      const { error } = await supabase.from("accounts").insert({ name: v.name, kind: v.is_external === "on" ? "other" : v.kind, opening_balance: v.is_external === "on" ? 0 : v.opening_balance, is_external: v.is_external === "on" });
      if (error) throw error;
    }
    done();
    revalidatePath("/settings/accounts");
  });
}

export async function saveCategory(fd: FormData): Promise<Result> {
  return safe(async () => {
    await requireAction("settings.manage");
    const v = z.object({ name: z.string().min(2, "الاسم مطلوب") }).parse(formObj(fd));
    const supabase = await createClient();
    const { error } = await supabase.from("expense_categories").insert({ name: v.name });
    if (error) throw error;
    revalidatePath("/settings/accounts");
  });
}

export async function getReceiptUrl(entryId: string): Promise<Result<{ url: string }>> {
  return safe(async () => {
    await requireAction("treasury.view");
    const supabase = await createClient();
    const { data, error } = await supabase.from("ledger_entries").select("receipt_path").eq("id", entryId).single();
    if (error || !data?.receipt_path) throw new Error("لا يوجد إيصال مرفق");
    const { signedDownload } = await import("@/lib/storage");
    return { url: await signedDownload(data.receipt_path, { seconds: 120 }) };
  });
}
