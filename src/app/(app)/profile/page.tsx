import Link from "next/link";
import { CalendarDays, FileText, FolderOpen, Mail, Phone, ShieldCheck, StickyNote, Users } from "lucide-react";
import { Card, CardHeader, PageHeader } from "@/components/ui/card";
import { Badge, STATUS_TONE } from "@/components/ui/badge";
import { requirePage } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ROLE_LABEL, TXN_STATUS_LABEL } from "@/lib/permissions";
import { fmtDate, money } from "@/lib/utils";
import { ProfileForm } from "./profile-form";
import { AvatarUploader } from "./avatar-uploader";
import { PasskeyManager } from "@/components/auth/passkey-buttons";
import { listMyPasskeys } from "@/modules/auth/passkeys";
import { isDemo } from "@/lib/mode";

export const metadata = { title: "ملفي الشخصي" };

export default async function ProfilePage() {
  const s = await requirePage();
  const supabase = await createClient();
  const me = s.userId;
  const [{ count: txns }, { count: clients }, { count: docs }, { count: notes }, { data: recent }] = await Promise.all([
    supabase.from("transactions").select("id", { count: "exact", head: true }).eq("created_by", me).is("deleted_at", null),
    supabase.from("clients").select("id", { count: "exact", head: true }).eq("created_by", me).is("deleted_at", null),
    supabase.from("documents").select("id", { count: "exact", head: true }).eq("uploaded_by", me).is("deleted_at", null),
    supabase.from("notes").select("id", { count: "exact", head: true }).eq("created_by", me),
    supabase.from("transactions_list").select("id,ref_no,title,client_name,status,total,created_at,created_by").eq("created_by", me).order("created_at", { ascending: false }).limit(5),
  ]);
  const myKeys = await listMyPasskeys();
  const p = s.profile as unknown as { full_name: string; phone: string | null; role: string; created_at: string };
  const stats = [
    { label: "معاملاتي", n: txns ?? 0, icon: FileText, tint: "bg-navy-soft text-navy" },
    { label: "عملائي", n: clients ?? 0, icon: Users, tint: "bg-ok-soft text-ok" },
    { label: "مستنداتي", n: docs ?? 0, icon: FolderOpen, tint: "bg-warn-soft text-warn" },
    { label: "ملاحظاتي", n: notes ?? 0, icon: StickyNote, tint: "bg-orange-soft text-orange" },
  ];
  return (
    <>
      <PageHeader title="ملفي الشخصي" description="بياناتك ونشاطك في النظام." />

      <section className="relative mb-6 overflow-hidden rounded-[22px] bg-[#0f2a4d] p-5 text-white shadow-[0_24px_48px_-28px_rgba(15,42,77,0.7)] md:p-7">
        <div className="pointer-events-none absolute -end-20 -top-20 size-64 rounded-full bg-orange/25 blur-3xl" />
        <div className="relative flex flex-wrap items-center gap-5">
          <AvatarUploader name={p.full_name} src={(s.profile as { avatar?: string | null }).avatar ?? null} />
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-2xl font-bold md:text-3xl">{p.full_name}</h2>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-white/75">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 font-medium text-white"><ShieldCheck className="size-4" strokeWidth={1.75} />{ROLE_LABEL[p.role] ?? p.role}</span>
              {p.phone && <span className="inline-flex items-center gap-1.5"><Phone className="size-4" strokeWidth={1.75} /><span className="num" dir="ltr">{p.phone}</span></span>}
              {s.email && !s.email.endsWith(".local") && <span className="inline-flex items-center gap-1.5"><Mail className="size-4" strokeWidth={1.75} /><span dir="ltr">{s.email}</span></span>}
              <span className="inline-flex items-center gap-1.5"><CalendarDays className="size-4" strokeWidth={1.75} />عضو منذ <span className="num">{fmtDate(p.created_at)}</span></span>
            </div>
          </div>
        </div>
      </section>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((x) => (
          <Card key={x.label} className="flex items-center gap-3.5 p-4">
            <span className={`flex size-11 shrink-0 items-center justify-center rounded-2xl ${x.tint}`}><x.icon className="size-5" strokeWidth={1.75} /></span>
            <div className="min-w-0">
              <div className="text-2xl font-bold leading-none num">{x.n}</div>
              <div className="mt-1 truncate text-xs text-ink-3">{x.label}</div>
            </div>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader title="بياناتي" />
          <div className="p-4"><ProfileForm name={p.full_name} phone={p.phone ?? ""} /></div>
        </Card>
        <Card className="lg:col-span-3">
          <CardHeader title="آخر معاملاتي" />
          {!recent?.length ? (
            <p className="px-4 py-10 text-center text-sm text-ink-3">لم تسجّل معاملات بعد.</p>
          ) : (
            <ul className="divide-y divide-line">
              {recent.map((t) => (
                <li key={t.id}>
                  <Link href={`/transactions/${t.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-bg">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium" dir="auto">{t.title}</div>
                      <div className="truncate text-xs text-ink-3"><span dir="auto">{t.client_name}</span> · <span className="num">{t.ref_no}</span> · <span className="num">{fmtDate(t.created_at)}</span></div>
                    </div>
                    <div className="text-end">
                      <div className="text-sm font-semibold num">{money(t.total)}</div>
                      <Badge tone={STATUS_TONE[t.status]} className="mt-0.5">{TXN_STATUS_LABEL[t.status]}</Badge>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="lg:col-span-5">
          <CardHeader title="الدخول ببصمة الوجه أو الإصبع" />
          <PasskeyManager initial={myKeys.ok ? myKeys.data ?? [] : []} enabled={!isDemo()} />
        </Card>
      </div>
    </>
  );
}
