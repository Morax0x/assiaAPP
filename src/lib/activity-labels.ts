/** Arabic wording for the activity log. Shared by the full log and the per-person activity card. */
import type { Tone } from "@/components/ui/badge";

export const ENTITY: Record<string, string> = {
  transactions: "معاملة", ledger_entries: "حركة خزينة", documents: "مستند", clients: "عميل", share_links: "رابط مشاركة",
  reconciliations: "جرد", office_settings: "إعدادات المكتب", profiles: "مستخدم", role_permissions: "صلاحيات",
  notes: "ملاحظة", reminders: "تذكير", service_templates: "خدمة", quotes: "عرض سعر", session: "جلسة",
};

export const ACTION: Record<string, string> = {
  insert: "إنشاء", update: "تعديل", delete: "حذف", soft_delete: "حذف", restore: "استرجاع",
  login: "دخول", logout: "خروج", login_failed: "محاولة دخول فاشلة",
  pin_reset: "إعادة رمز الدخول", password_changed: "تغيير كلمة المرور", sessions_revoked: "إنهاء الجلسات",
  permissions_changed: "تغيير صلاحيات", user_created: "إضافة مستخدم", user_deleted: "حذف مستخدم", user_archived: "أرشفة مستخدم",
  dashboard_hide: "إخفاء حركة من الرئيسية", dashboard_show: "إظهار حركة في الرئيسية",
  alert_ignored: "تجاهل تنبيه مستند",
};

export const ACTION_TONE: Record<string, Tone> = {
  insert: "ok", login: "ok", user_created: "ok", restore: "ok",
  update: "navy", logout: "mute",
  delete: "bad", soft_delete: "bad", login_failed: "bad", user_deleted: "bad", user_archived: "bad",
  dashboard_hide: "warn", dashboard_show: "ok", alert_ignored: "warn",
  pin_reset: "warn", password_changed: "warn", sessions_revoked: "warn", permissions_changed: "warn",
};

export const KINDS = [
  { key: "all", label: "الكل" },
  { key: "login", label: "الدخول والخروج", actions: ["login", "logout", "login_failed"] },
  { key: "edit", label: "العمليات والتعديلات", actions: ["insert", "update", "delete", "soft_delete", "restore", "alert_ignored"] },
  { key: "admin", label: "إدارة المستخدمين", actions: ["pin_reset", "password_changed", "sessions_revoked", "permissions_changed", "user_created", "user_deleted", "user_archived", "dashboard_hide", "dashboard_show"] },
] as const;

export type AuditRow = {
  id: number | string; at: string; user_id: string | null; action: string; entity: string; entity_id: string | null;
  old_data: Record<string, unknown> | null; new_data: Record<string, unknown> | null;
};

export function describe(a: AuditRow, names: Map<string, string>): string {
  const n = a.new_data, o = a.old_data;
  const d = (n ?? o ?? {}) as Record<string, unknown>;
  if (a.entity === "session") return a.action === "login_failed" && !a.user_id ? String(d.title ?? "") : String(d.title ?? "");
  if (a.entity === "profiles" && !["update", "delete"].includes(a.action)) {
    const who = a.entity_id ? names.get(a.entity_id) : null;
    return [who, d.title as string | undefined].filter(Boolean).join(" · ");
  }
  if (a.entity === "profiles" && a.action === "update") {
    const changed = n && o ? ["full_name", "job_title", "phone", "is_active", "role", "notes"].filter((k) => n[k] !== o[k]) : [];
    const FIELD: Record<string, string> = { full_name: "الاسم", job_title: "المسمى", phone: "الهاتف", is_active: "الحالة", role: "الدور", notes: "الملاحظات" };
    const who = (d.full_name as string | undefined) ?? "";
    return changed.length ? `${who} · ${changed.map((k) => FIELD[k]).join("، ")}` : who || "الصورة الشخصية";
  }
  if (a.action === "alert_ignored") return String(d.title ?? "");
  const label = (d.ref_no ?? d.title ?? d.name ?? d.full_name ?? d.description ?? d.text ?? "") as string;
  if (a.entity === "ledger_entries" && d.amount) return `${d.kind}: ${d.amount}${d.voided_at && a.action === "update" ? " · إلغاء" : ""}`;
  if (a.entity === "transactions" && a.action === "update" && n && o && n.status !== o.status) return `${label}: ${o.status} ← ${n.status}`;
  return String(label);
}
