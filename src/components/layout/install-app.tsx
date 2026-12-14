"use client";
import * as React from "react";
import { Download, EllipsisVertical, Share, SquarePlus, Check } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
type G = typeof globalThis & { __installEvent?: InstallEvent | null };

// Chrome / Edge / Android fire this once; keep it so the menu button can use it later.
if (typeof window !== "undefined") {
  const g = window as unknown as G;
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); g.__installEvent = e as InstallEvent; });
  window.addEventListener("appinstalled", () => { g.__installEvent = null; });
}

function env() {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const inApp = /FBAN|FBAV|Instagram|Line\/|WhatsApp|Snapchat|TikTok|; wv\)|Twitter/.test(ua);
  const safari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
  const android = /Android/.test(ua);
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return { ios, inApp, safari, android, standalone };
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-navy text-sm font-bold text-white num">{n}</span>
      <span className="flex-1 text-[15px] leading-8 text-ink-2">{children}</span>
    </li>
  );
}

const Chip = ({ children }: { children: React.ReactNode }) => (
  <span className="mx-0.5 inline-flex items-center gap-1 rounded-lg border border-line bg-bg px-2 py-0.5 align-middle text-[13.5px] font-semibold text-ink">{children}</span>
);

/** Side-menu entry "تثبيت التطبيق": installs in one tap where the browser allows it, otherwise shows the simple steps. */
export function InstallAppButton({ className, iconOnly }: { className?: string; iconOnly?: boolean }) {
  const [e, setE] = React.useState<ReturnType<typeof env> | null>(null);
  const [open, setOpen] = React.useState(false);

  React.useEffect(() => {
    setE(env());
    const done = () => setE((x) => (x ? { ...x, standalone: true } : x));
    window.addEventListener("appinstalled", done);
    return () => window.removeEventListener("appinstalled", done);
  }, []);

  if (!e || e.standalone) return null;   // already installed (opened from the home screen)

  const native = () => (window as unknown as G).__installEvent ?? null;

  async function click(ev: React.MouseEvent) {
    const prompt = native();
    if (prompt && !e!.ios) {
      ev.preventDefault();
      setOpen(false);
      await prompt.prompt();
      const r = await prompt.userChoice.catch(() => null);
      if (r?.outcome === "accepted") toast.success("تم تثبيت التطبيق");
      (window as unknown as G).__installEvent = null;
    }
    // otherwise the dialog with the steps opens
  }

  const base = "flex min-h-11 w-full items-center gap-3 rounded-ctl px-3 py-2 text-[14.5px] leading-snug text-side-ink transition-colors hover:bg-side-hover hover:text-white";

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v || !native() || e.ios) setOpen(v); }}>
      <DialogTrigger asChild>
        <button type="button" onClick={click} title="تثبيت التطبيق" className={cn(base, iconOnly && "justify-center px-0", className)}>
          <Download className="size-[18px] shrink-0 text-orange" strokeWidth={1.75} />
          {!iconOnly && <span className="flex-1 text-start">تثبيت التطبيق</span>}
        </button>
      </DialogTrigger>
      <DialogContent title="تثبيت التطبيق على هاتفك" description="يصير لك أيقونة بين تطبيقاتك، ويفتح بملء الشاشة.">
        {e.inApp ? (
          <div className="space-y-4">
            <p className="rounded-xl bg-warn-soft px-4 py-3 text-[15px] leading-7 text-warn">أنت تفتح الرابط من داخل تطبيق آخر · مثل واتساب، والتثبيت لا يعمل من هناك.</p>
            <ol className="space-y-3">
              <Step n={1}>اضغط على النقاط أو أيقونة المشاركة في الأعلى أو الأسفل.</Step>
              <Step n={2}>اختر <Chip>فتح في {e.ios ? "Safari" : "Chrome"}</Chip></Step>
              <Step n={3}>ثم اضغط «تثبيت التطبيق» من القائمة هناك.</Step>
            </ol>
          </div>
        ) : e.ios ? (
          <div className="space-y-4">
            <ol className="space-y-3.5">
              <Step n={1}>افتح هذا الرابط في <b>Safari</b> {!e.safari && <span className="text-ink-3"> — المتصفح الأزرق ذو البوصلة</span>}</Step>
              <Step n={2}>اضغط زر المشاركة <Chip><Share className="size-4 text-navy" /> مشاركة</Chip> في أسفل الشاشة.</Step>
              <Step n={3}>مرّر للأسفل واضغط <Chip><SquarePlus className="size-4 text-navy" /> إضافة إلى الشاشة الرئيسية</Chip></Step>
              <Step n={4}>اضغط <Chip>إضافة</Chip> في الأعلى.</Step>
            </ol>
            <p className="flex items-start gap-2 rounded-xl bg-ok-soft px-4 py-3 text-sm leading-6 text-ok"><Check className="mt-0.5 size-4 shrink-0" />ستظهر أيقونة «آسيا» على شاشتك، افتحها منها دائماً.</p>
          </div>
        ) : native() ? (
          <Button className="w-full" onClick={click as unknown as () => void}>تثبيت الآن</Button>
        ) : (
          <div className="space-y-4">
            <ol className="space-y-3.5">
              <Step n={1}>{e.android ? <>اضغط على <Chip><EllipsisVertical className="size-4 text-navy" /> القائمة</Chip> في أعلى المتصفح.</> : <>افتح قائمة المتصفح — النقاط الثلاث أو أيقونة التثبيت في شريط العنوان.</>}</Step>
              <Step n={2}>اختر <Chip>تثبيت التطبيق</Chip> أو <Chip>إضافة إلى الشاشة الرئيسية</Chip></Step>
              <Step n={3}>أكّد بالضغط على «تثبيت».</Step>
            </ol>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
