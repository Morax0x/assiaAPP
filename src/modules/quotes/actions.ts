"use server";
import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAction } from "@/lib/auth";
import { safe, formObj, emptyToNull, type Result } from "@/lib/action";
import { itemTotals, parseItems } from "@/lib/items";
import { signedDownload } from "@/lib/storage";

const schema = z.object({
  client_id: z.string().optional(), client_name: z.string().optional(), client_phone: z.string().optional(),
  valid_until: z.string().optional(), lang: z.enum(["ar", "en"]).default("ar"),
  discount: z.coerce.number().min(0, "الخصم لا يمكن أن يكون سالباً").default(0),
  notes: z.string().optional(), internal_notes: z.string().optional(),
  invoice_no: z.string().regex(/^\d{0,9}$/, "رقم الفاتورة أرقام فقط").optional(),
});

function parse(fd: FormData) {
  const o = formObj(fd);
  const v = schema.parse(o);
  const items = parseItems(o.items_json);
  const { govt, fee } = itemTotals(items);
  if (v.discount > govt + fee) throw new Error("الخصم أكبر من إجمالي عرض السعر");
  if (!v.client_id && !(v.client_name && v.client_name.trim().length >= 2)) throw new Error("اختر العميل أو اكتب اسمه");
  return {
    items,
    invoiceNo: v.invoice_no ? Number(v.invoice_no) : null,
    row: {
      client_id: emptyToNull(v.client_id), client_name: v.client_id ? null : emptyToNull(v.client_name), client_phone: v.client_id ? null : emptyToNull(v.client_phone),
      valid_until: emptyToNull(v.valid_until), lang: v.lang, discount: v.discount, notes: emptyToNull(v.notes), internal_notes: emptyToNull(v.internal_notes),
    },
  };
}

export async function createQuote(fd: FormData): Promise<Result<never>> {
  const r = await safe(async () => {
    await requireAction("invoices.write");
    const s = await requireAction("txn.write");
    const { row, items } = parse(fd);
    const supabase = await createClient();
    const { data, error } = await supabase.from("quotes").insert({ ...row, created_by: s.userId }).select("id").single();
    if (error) throw error;
    const { error: ie } = await supabase.rpc("set_quote_items", { p_quote: data.id, p_items: items });
    if (ie) throw ie;
    revalidatePath("/quotes");
    return data.id as string;
  });
  if (!r.ok) return r as Result<never>;
  redirect(`/quotes/${r.data}`);
}

/**
 * New invoice straight away: the customer can be a registered client or just a name (a client file is created quietly).
 * Internally: a quote -> a transaction -> an invoice number, then the printable invoice opens.
 */
export async function createInvoice(fd: FormData): Promise<Result<never>> {
  const r = await safe(async () => {
    await requireAction("invoices.write");
    const s = await requireAction("txn.write");
    const { row, items, invoiceNo } = parse(fd);
    const supabase = await createClient();
    const { data, error } = await supabase.from("quotes").insert({ ...row, valid_until: null, internal_notes: row.internal_notes ?? "فاتورة مباشرة", created_by: s.userId }).select("id").single();
    if (error) throw error;
    const { error: ie } = await supabase.rpc("set_quote_items", { p_quote: data.id, p_items: items });
    if (ie) throw ie;
    const { data: tid, error: ce } = await supabase.rpc("convert_quote", { p_quote: data.id });
    if (ce) throw ce;
    const { error: ve } = await supabase.rpc("issue_invoice", invoiceNo ? { p_txn: tid, p_no: invoiceNo } : { p_txn: tid });
    if (ve) throw ve;
    ["/quotes", "/transactions", "/clients", "/dashboard", "/invoices"].forEach((p) => revalidatePath(p));
    return tid as string;
  });
  if (!r.ok) return r as Result<never>;
  redirect(`/print/${r.data}`);
}

export async function updateQuote(id: string, fd: FormData): Promise<Result<never>> {
  const r = await safe(async () => {
    await requireAction("invoices.write");
    await requireAction("txn.write");
    const { row, items } = parse(fd);
    const supabase = await createClient();
    const { error } = await supabase.from("quotes").update(row).eq("id", id);
    if (error) throw error;
    const { error: ie } = await supabase.rpc("set_quote_items", { p_quote: id, p_items: items });
    if (ie) throw ie;
    revalidatePath("/quotes");
    revalidatePath(`/quotes/${id}`);
  });
  if (!r.ok) return r as Result<never>;
  redirect(`/quotes/${id}`);
}

export async function setQuoteStatus(id: string, status: string): Promise<Result> {
  return safe(async () => {
    await requireAction("invoices.write");
    await requireAction("txn.write");
    if (!["draft", "sent", "accepted", "rejected"].includes(status)) throw new Error("حالة غير صالحة");
    const supabase = await createClient();
    const { error } = await supabase.from("quotes").update({ status }).eq("id", id);
    if (error) throw error;
    revalidatePath(`/quotes/${id}`);
    revalidatePath("/quotes");
  });
}

export async function convertQuoteAction(id: string): Promise<Result<never>> {
  const r = await safe(async () => {
    await requireAction("invoices.write");
    await requireAction("txn.write");
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("convert_quote", { p_quote: id });
    if (error) throw error;
    ["/quotes", "/transactions", "/clients", "/dashboard"].forEach((p) => revalidatePath(p));
    return data as string;
  });
  if (!r.ok) return r as Result<never>;
  redirect(`/transactions/${r.data}`);
}

export async function deleteQuote(id: string): Promise<Result<never>> {
  const r = await safe(async () => {
    await requireAction("invoices.write");
    await requireAction("txn.write");
    const supabase = await createClient();
    const { error } = await supabase.from("quotes").update({ deleted_at: new Date().toISOString() }).eq("id", id);
    if (error) throw error;
    revalidatePath("/quotes");
  });
  if (!r.ok) return r as Result<never>;
  redirect("/quotes");
}

/** Attaches the office's own ready-made quotation file (already uploaded) to a quote. */
export async function setQuoteAttachment(id: string, path: string, name: string): Promise<Result> {
  return safe(async () => {
    await requireAction("invoices.write");
    await requireAction("txn.write");
    if (!path || path.includes("..") || path.startsWith("/")) throw new Error("مسار الملف غير صالح");
    const supabase = await createClient();
    const { error } = await supabase.from("quotes").update({ attachment_path: path, attachment_name: name.slice(0, 160) }).eq("id", id);
    if (error) throw error;
    revalidatePath(`/quotes/${id}`);
  });
}

export async function removeQuoteAttachment(id: string): Promise<Result> {
  return safe(async () => {
    await requireAction("invoices.write");
    await requireAction("txn.write");
    const supabase = await createClient();
    const { error } = await supabase.from("quotes").update({ attachment_path: null, attachment_name: null }).eq("id", id);
    if (error) throw error;
    revalidatePath(`/quotes/${id}`);
  });
}

export async function getQuoteAttachmentUrl(id: string, download = false): Promise<Result<{ url: string }>> {
  return safe(async () => {
    await requireAction();
    const supabase = await createClient();
    const { data } = await supabase.from("quotes").select("attachment_path,attachment_name").eq("id", id).is("deleted_at", null).maybeSingle();
    if (!data?.attachment_path) throw new Error("لا يوجد ملف مرفق");
    return { url: await signedDownload(data.attachment_path as string, { seconds: 120, downloadName: download ? (data.attachment_name as string | null) ?? undefined : undefined }) };
  });
}
