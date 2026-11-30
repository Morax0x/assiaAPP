import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return <Image src="/logo.png" alt="آسيا" width={96} height={100} priority className={cn("logo-img size-8 object-contain", className)} />;
}

export function Brand({ compact, onDark }: { compact?: boolean; onDark?: boolean }) {
  return (
    <Link href="/dashboard" className="flex items-center gap-2.5" aria-label="الصفحة الرئيسية" title="الصفحة الرئيسية">
      {onDark ? <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-white"><LogoMark className="size-7" /></span> : <LogoMark />}
      {!compact && (
        <div className="leading-tight">
          <div className={cn("text-[15px] font-semibold", onDark ? "text-white" : "text-ink")}>آسيا</div>
          <div className={cn("text-[11px]", onDark ? "text-side-mute" : "text-ink-3")}>لخدمات رجال الأعمال</div>
        </div>
      )}
    </Link>
  );
}
