import { notFound } from "next/navigation";
import Link from "next/link";
import { Card, CardHeader, BackLink } from "@/components/ui/card";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ActivityList } from "@/components/users/activity-list";
import type { AuditRow } from "@/lib/activity-labels";
import { ActionForm } from "@/components/ui/action-form";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requirePage } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { saveUserProfile } from "@/modules/users/actions";
import { fmtDateTime } from "@/lib/utils";
import { PermissionsEditor } from "../permissions-editor";
import { DeleteUserButton, RestoreUserButton, SecurityButtons } from "../user-actions";

export const metadata = { title: "بيانات مستخدم" };

export default async function UserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requirePage("users.manage");
  const supabase = await createClient();
  const { data: u } = await supabase.from("profiles").select("*").eq("id", id).maybeSingle();
  if (!u) notFound();
  const isOwnerAccount = u.role === "owner";
  const canEditProfile = !isOwnerAccount || s.profile.role === "owner";

  // Current permissions = role defaults, then this person's own choices on top
  const [{ data: roleP }, { data: mine }] = await Promise.all([
    supabase.from("role_permissions").select("permission,allowed").eq("role", u.role),
    supabase.from("user_permissions").select("permission,allowed").eq("user_id", id),
  ]);
  const m = new Map<string, boolean>((roleP ?? []).map((r) => [r.permission as string, !!r.allowed]));
  (mine ?? []).forEach((r) => m.set(r.permission as string, !!r.allowed));
  const current = isOwnerAccount ? PERMISSIONS.map((p) => p.key as string) : [...m].filter(([, v]) => v).map(([k]) => k);

  let email = "", lastSignIn: string | null = null;
  try {
    const { data } = await createAdminClient().auth.admin.getUserById(id);
    email = data?.user?.email ?? ""; lastSignIn = data?.user?.last_sign_in_at ?? null;
  } catch { /* demo mode */ }
  const autoEmail = email.includes("+u") || email.includes("+staff");
  const [{ data: lastLoginRow }, { data: acts }, { data: allNames }] = await Promise.all([
    supabase.from("audit_log").select("at").eq("user_id", id).eq("action", "login").order("at", { ascending: false }).limit(1),
    supabase.from("audit_log").select("*").eq("user_id", id).order("at", { ascending: false }).limit(12),
    supabase.from("profiles").select("id,full_name"),
  ]);
  const names = new Map((allNames ?? []).map((p) => [p.id as string, p.full_name as string]));
  const lastLogin = (lastLoginRow?.[0]?.at as string | undefined) ?? lastSignIn;
  const ROLE: Record<string, string> = { owner: "المالك", admin: "مدير", staff: "موظف" };

  return (
    <>
      <BackLink href="/settings/users" label="رجوع للمستخدمين" />
      <Card className="mb-5 overflow-hidden">
        <div className="hero h-24" />
        <div className="flex flex-wrap items-end gap-x-5 gap-y-3 px-6 pb-6">
          <Avatar name={u.full_name} src={u.avatar} className="relative z-10 -mt-12 size-24 text-4xl ring-4 ring-surface" />
          <div className="min-w-0 flex-1 basis-60 pt-2">
            <h1 className="truncate text-[1.7rem] font-bold leading-tight tracking-tight">{u.full_name}</h1>
            <p className="mt-1 text-[15px] text-ink-3">{[u.job_title, u.phone].filter(Boolean).join(" · ") || "لم تُضف بياناته بعد"}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <Badge tone="navy">{ROLE[u.role] ?? u.role}</Badge>
            <Badge tone={u.archived_at ? "mute" : u.is_active ? "ok" : "bad"}>{u.archived_at ? "مؤرشف" : u.is_active ? "يعمل" : "موقوف"}</Badge>
          </div>
        </div>
        <dl className="grid grid-cols-2 border-t border-line text-sm md:grid-cols-4">
          {[
            ["آخر دخول", lastLogin ? fmtDateTime(lastLogin) : "لم يدخل بعد"],
            ["أُضيف", fmtDateTime(u.created_at)],
            ["طريقة الدخول", isOwnerAccount ? "بريد وكلمة مرور" : autoEmail ? "رابط المكتب + رمز" : "رابط المكتب أو البريد"],
            ["الهاتف", u.phone ?? "—"],
          ].map(([k, v], i) => (
            <div key={k} className={`px-6 py-4 ${i > 0 ? "md:border-s md:border-line" : ""} ${i % 2 === 1 ? "max-md:border-s max-md:border-line" : ""} ${i > 1 ? "max-md:border-t max-md:border-line" : ""}`}>
              <dt className="text-xs text-ink-3">{k}</dt>
              <dd className="mt-1 font-semibold num">{v}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <div className="grid gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardHeader title="البيانات" />
            <div className="p-4">
              {canEditProfile ? (
                <ActionForm action={saveUserProfile.bind(null, id)} resetOnSuccess={false}>
                  <div className="space-y-3">
                    <Field label="الاسم"><Input name="full_name" defaultValue={u.full_name} required /></Field>
                    <Field label="المسمى (نص حر)"><Input name="job_title" defaultValue={u.job_title ?? ""} placeholder="مثال: محاسب" /></Field>
                    <Field label="الهاتف"><Input name="phone" defaultValue={u.phone ?? ""} dir="ltr" className="text-start" inputMode="tel" /></Field>
                    {!isOwnerAccount && (
                      <Field label="الحالة" hint="الموقوف لا يستطيع الدخول، وتبقى بياناته كما هي">
                        <Select name="status" defaultValue={u.is_active ? "active" : "inactive"} disabled={u.id === s.userId}>
                          <option value="active">يعمل</option><option value="inactive">موقوف</option>
                        </Select>
                      </Field>
                    )}
                    <Field label="ملاحظاتك عنه (لا يراها أحد غيرك)"><Textarea name="notes" defaultValue={u.notes ?? ""} /></Field>
                  </div>
                </ActionForm>
              ) : <p className="text-sm text-ink-3">لا تملك صلاحية تعديل حساب المالك.</p>}
            </div>
          </Card>
        </div>

        <div className="space-y-4 lg:col-span-3">
          <Card>
            <CardHeader title="ماذا يستطيع أن يفعل؟" />
            {isOwnerAccount ? <p className="p-4 text-[15px] text-ink-2">صاحب الحساب الرئيسي يملك كل الصلاحيات دائماً.</p> : <PermissionsEditor id={id} initial={current} />}
          </Card>
          <Card>
            <CardHeader title="آخر نشاطه" action={<Link href={`/settings/audit?u=${id}`} className="text-sm font-medium text-navy hover:underline">السجل الكامل</Link>} />
            <ActivityList rows={(acts ?? []) as AuditRow[]} names={names} showWho={false} />
          </Card>
          {!isOwnerAccount && (
            <Card>
              <CardHeader title="الأمان" />
              <SecurityButtons id={id} name={u.full_name} viaEmail={!autoEmail} />
            </Card>
          )}
          {!isOwnerAccount && u.id !== s.userId && (
            u.archived_at ? (
              <Card className="flex items-center justify-between gap-3 p-4"><span className="text-[15px] text-ink-2">هذا المستخدم مؤرشف</span><RestoreUserButton id={id} /></Card>
            ) : (
              <DeleteUserButton id={id} name={u.full_name} />
            )
          )}
        </div>
      </div>
    </>
  );
}
