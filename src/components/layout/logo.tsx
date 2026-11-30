import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return <Image src="/logo.png" alt="آسيا" width={96} height={100} priority className={cn("logo-img size-8 object-contain", className)} />;
}

export function Brand({ compact, onDark }: { compact?: boolean; onDark?: boolean }) {
  return (
    <Link href="/dashboard" className="flex items-center gap-2.5" aria-label="الصفحة الرئيسية" title="الصفحة الرئيسية">
      {onDark ? <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white shadow-[0_6px_14px_-6px_rgba(0,0,0,0.5)]"><LogoMark className="!size-7 !bg-transparent !p-0" /></span> : <LogoMark />}
      {!compact && (
        <div className="leading-tight">
          <div className={cn("text-base font-bold tracking-tight", onDark ? "text-white" : "text-ink")}>آسيا</div>
          <div className={cn("text-[11px]", onDark ? "text-side-mute" : "text-ink-3")}>لخدمات رجال الأعمال</div>
        </div>
      )}
    </Link>
  );
}
