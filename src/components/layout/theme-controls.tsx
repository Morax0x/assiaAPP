"use client";
import * as React from "react";
import { Monitor, Moon, Palette, Sun } from "lucide-react";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type Theme = "system" | "light" | "dark";
type Fs = "sm" | "md" | "lg";
type FontKey = "plex" | "cairo" | "tajawal" | "almarai" | "readex" | "kufi";
const FONTS: { key: FontKey; label: string; css: string }[] = [
  { key: "almarai", label: "Almarai", css: "var(--font-almarai)" },
  { key: "plex", label: "IBM Plex", css: "var(--font-plex)" },
  { key: "cairo", label: "Cairo", css: "var(--font-cairo)" },
  { key: "tajawal", label: "Tajawal", css: "var(--font-tajawal)" },
  { key: "readex", label: "Readex", css: "var(--font-readex)" },
  { key: "kufi", label: "Noto Kufi", css: "var(--font-kufi)" },
];

function apply(theme: Theme, fs: Fs, font: FontKey = "almarai") {
  const dark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.documentElement.dataset.fs = fs;
  document.documentElement.dataset.font = font;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", dark ? "#0a111c" : "#0a1c37");
}

function read<T extends string>(key: string, fallback: T, allowed: T[]): T {
  try { const v = localStorage.getItem(key) as T | null; return v && allowed.includes(v) ? v : fallback; } catch { return fallback; }
}

export function useDisplayPrefs() {
  const [theme, setTheme] = React.useState<Theme>("light");
  const [fs, setFs] = React.useState<Fs>("md");
  const [font, setFont] = React.useState<FontKey>("almarai");
  React.useEffect(() => {
    setTheme(read<Theme>("theme", "light", ["system", "light", "dark"]));
    setFs(read<Fs>("fs", "md", ["sm", "md", "lg"]));
    setFont(read<FontKey>("font", "almarai", FONTS.map((f) => f.key)));
  }, []);
  React.useEffect(() => {
    if (theme !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const on = () => apply("system", fs, font);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [theme, fs, font]);
  const set = (t: Theme, f: Fs, ff: FontKey) => {
    setTheme(t); setFs(f); setFont(ff);
    try { localStorage.setItem("theme", t); localStorage.setItem("fs", f); localStorage.setItem("font", ff); } catch {}
    apply(t, f, ff);
  };
  return { theme, fs, font, setTheme: (t: Theme) => set(t, fs, font), setFs: (f: Fs) => set(theme, f, font), setFont: (ff: FontKey) => set(theme, fs, ff) };
}

const THEMES: { key: Theme; label: string; icon: typeof Sun }[] = [
  { key: "light", label: "فاتح", icon: Sun },
  { key: "dark", label: "داكن", icon: Moon },
  { key: "system", label: "تلقائي", icon: Monitor },
];
const SIZES: { key: Fs; label: string; cls: string }[] = [
  { key: "sm", label: "صغير", cls: "text-[13px]" },
  { key: "md", label: "متوسط", cls: "text-[16px]" },
  { key: "lg", label: "كبير", cls: "text-[20px]" },
];

/** Full panel (used in the mobile drawer and the settings page). */
export function DisplayPanel({ className, compact }: { className?: string; compact?: boolean }) {
  const { theme, fs, font, setTheme, setFs, setFont } = useDisplayPrefs();
  const row = (label: string, body: React.ReactNode) => (
    <div className={compact ? "flex items-center gap-2" : undefined}>
      <div className={cn("text-xs font-medium text-ink-2", compact ? "w-12 shrink-0" : "mb-1.5")}>{label}</div>
      <div className="grid flex-1 grid-cols-3 gap-1.5">{body}</div>
    </div>
  );
  return (
    <div className={cn(compact ? "space-y-2" : "space-y-4", className)}>
      {row("المظهر", THEMES.map((t) => (
        <button
          key={t.key} onClick={() => setTheme(t.key)} aria-pressed={theme === t.key} aria-label={t.label}
          className={cn("flex items-center justify-center gap-1 rounded-ctl border text-xs", compact ? "h-9" : "h-11 flex-col gap-0.5", theme === t.key ? "border-navy bg-navy-soft font-semibold text-navy" : "border-line text-ink-2 hover:bg-mute-soft")}
        >
          <t.icon className="size-4 shrink-0" strokeWidth={1.75} />{!compact && t.label}
        </button>
      )))}
      {!compact && (
        <div>
          <div className="mb-1.5 text-xs font-medium text-ink-2">نوع الخط</div>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {FONTS.map((f) => (
              <button
                key={f.key} type="button" onClick={() => setFont(f.key)} aria-pressed={font === f.key}
                className={cn("flex h-14 flex-col items-center justify-center rounded-ctl border leading-tight", font === f.key ? "border-navy bg-navy-soft text-navy" : "border-line text-ink-2 hover:bg-mute-soft")}
              >
                <span className="text-[17px] font-semibold" style={{ fontFamily: f.css }}>أهلاً بك 123</span>
                <span className="text-[11px] opacity-70" dir="ltr">{f.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {row("حجم الخط", SIZES.map((s) => (
        <button
          key={s.key} onClick={() => setFs(s.key)} aria-pressed={fs === s.key} aria-label={s.label}
          className={cn("flex items-center justify-center rounded-ctl border font-semibold", compact ? "h-9" : "h-11", compact ? (s.key === "sm" ? "text-[12px]" : s.key === "md" ? "text-[15px]" : "text-[18px]") : s.cls, fs === s.key ? "border-navy bg-navy-soft text-navy" : "border-line text-ink-2 hover:bg-mute-soft")}
        >
          أ
        </button>
      )))}
    </div>
  );
}

/** Top bar: light / dark toggle only (text size lives in the side menu). */
export function TopbarDisplay() {
  const { theme, setTheme } = useDisplayPrefs();
  const isDark = typeof document !== "undefined" ? document.documentElement.dataset.theme === "dark" : false;
  return (
    <div className="flex items-center">
      <button
        onClick={() => setTheme(isDark || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches) ? "light" : "dark")}
        className="flex size-10 items-center justify-center rounded-md text-ink-2 hover:bg-mute-soft"
        aria-label="تبديل الوضع الداكن" title="الوضع الداكن / الفاتح"
      >
        <Moon className="size-5 dark-hide" strokeWidth={1.75} />
        <Sun className="size-5 dark-show" strokeWidth={1.75} />
      </button>
    </div>
  );
}

/** One menu entry that opens the appearance choices (theme + text size) in a dialog. */
export function DisplayMenuButton({ className, iconOnly }: { className?: string; iconOnly?: boolean }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button type="button" title="المظهر وحجم الخط" className={cn("flex h-10 w-full items-center gap-2 rounded-ctl px-3 text-sm text-ink-2 hover:bg-mute-soft", className)}>
          <Palette className="size-4" strokeWidth={1.75} /> {!iconOnly && "المظهر وحجم الخط"}
        </button>
      </DialogTrigger>
      <DialogContent title="المظهر وحجم الخط" description="يُحفظ اختيارك على هذا الجهاز.">
        <DisplayPanel />
      </DialogContent>
    </Dialog>
  );
}
