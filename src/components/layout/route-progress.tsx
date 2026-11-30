"use client";
import * as React from "react";
import { usePathname } from "next/navigation";

/** Thin brand-coloured bar at the top: starts when an internal link is clicked, completes when the new page arrives. */
export function RouteProgress() {
  const path = usePathname();
  const [w, setW] = React.useState(0);
  const [on, setOn] = React.useState(false);
  const timer = React.useRef<ReturnType<typeof setInterval> | null>(null);

  const stop = React.useCallback(() => { if (timer.current) { clearInterval(timer.current); timer.current = null; } }, []);

  React.useEffect(() => {
    const click = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement | null)?.closest?.("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const u = new URL(a.href, location.href);
      if (u.origin !== location.origin || (u.pathname === location.pathname && u.search === location.search)) return;
      stop();
      setOn(true); setW(12);
      timer.current = setInterval(() => setW((x) => (x < 85 ? x + (90 - x) * 0.12 : x)), 160);
    };
    document.addEventListener("click", click);
    return () => { document.removeEventListener("click", click); stop(); };
  }, [stop]);

  React.useEffect(() => {
    stop();
    setW(100);
    const t = setTimeout(() => { setOn(false); setW(0); }, 260);
    return () => clearTimeout(t);
  }, [path, stop]);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[3px] print:hidden" style={{ opacity: on ? 1 : 0, transition: "opacity 200ms" }}>
      <div className="h-full rounded-e-full bg-orange shadow-[0_0_10px_rgba(241,90,39,0.6)]" style={{ width: `${w}%`, transition: "width 220ms ease-out" }} />
    </div>
  );
}
