import { LoginForm } from "./login-form";
import { isDemo } from "@/lib/mode";
import { LogoMark } from "@/components/layout/logo";
import { ShieldCheck, FolderLock, BellRing } from "lucide-react";

export const metadata = { title: "تسجيل الدخول" };

const POINTS = [
  { icon: FolderLock, text: "معاملاتك ومستندات عملائك في مكان واحد منظّم" },
  { icon: BellRing, text: "تنبيهات تجديد قبل انتهاء المستندات بوقت كافٍ" },
  { icon: ShieldCheck, text: "صلاحيات دقيقة وسجل كامل لكل عملية" },
];

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <div className="grid min-h-dvh bg-bg lg:grid-cols-[1.05fr_1fr]">
      {/* Brand panel */}
      <aside className="hero relative hidden flex-col justify-between p-12 lg:flex">
        <div className="flex items-center gap-3">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-white shadow-[0_10px_24px_-10px_rgba(0,0,0,0.6)]">
            <LogoMark className="!size-8 !bg-transparent !p-0" />
          </span>
          <div className="leading-tight">
            <div className="text-lg font-bold tracking-tight">آسيا</div>
            <div className="text-xs text-white/60">لخدمات رجال الأعمال</div>
          </div>
        </div>

        <div className="max-w-md">
          <h2 className="text-[2.6rem] font-bold leading-[1.2] tracking-tight">إدارة المكتب،<br />بإتقان ووضوح.</h2>
          <p className="mt-4 text-[15px] leading-8 text-white/70">منصّة واحدة لمتابعة المعاملات والعملاء والمستندات والحسابات.</p>
          <ul className="mt-9 space-y-4">
            {POINTS.map((p) => (
              <li key={p.text} className="flex items-center gap-3.5 text-[15px] text-white/85">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/[0.07]">
                  <p.icon className="size-[18px] text-gold" strokeWidth={1.6} />
                </span>
                {p.text}
              </li>
            ))}
          </ul>
        </div>

        <div className="text-xs text-white/45">© آسيا لخدمات رجال الأعمال</div>
      </aside>

      {/* Form */}
      <main className="flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-[24rem]">
          <div className="mb-8 flex flex-col items-center gap-3 text-center lg:items-start lg:text-start">
            <LogoMark className="size-12 lg:hidden" />
            <div>
              <h1 className="text-[1.65rem] font-bold tracking-tight">تسجيل الدخول</h1>
              <p className="mt-1.5 text-[15px] text-ink-3">دخول المالك والمدير</p>
            </div>
          </div>
          <div className="rounded-card border border-line bg-surface p-6 shadow-[var(--shadow-card)]">
            <LoginForm next={next ?? "/dashboard"} passkeys={!isDemo()} />
          </div>
          <p className="mt-4 rounded-card border border-line bg-gold-soft/60 px-4 py-3.5 text-center text-sm leading-7 text-ink-2 lg:text-start">
            <b className="text-ink">موظف؟</b> لا تحتاج بريداً ولا كلمة مرور. افتح الرابط الذي ثبّته المكتب في مجموعة الموظفين، واختر اسمك.
          </p>
        </div>
      </main>
    </div>
  );
}
