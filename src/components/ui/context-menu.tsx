"use client";
import * as React from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

export type MenuItem =
  | { separator: true }
  | { label: string; icon?: React.ReactNode; onSelect: () => void; disabled?: boolean; danger?: boolean; hint?: string };

/**
 * A right-click menu like Windows Explorer's. `bind(items)` returns the props to spread on any element:
 * right-click (or a long press on a phone) opens the menu at the pointer. Render `menu` once somewhere in the component.
 */
export function useContextMenu() {
  const [state, setState] = React.useState<{ x: number; y: number; items: MenuItem[] } | null>(null);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const close = React.useCallback(() => setState(null), []);

  const open = (x: number, y: number, items: MenuItem[]) => { if (items.length) setState({ x, y, items }); };
  const bind = (items: MenuItem[] | (() => MenuItem[])) => {
    const get = () => (typeof items === "function" ? items() : items);
    return {
      onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); e.stopPropagation(); open(e.clientX, e.clientY, get()); },
      onTouchStart: (e: React.TouchEvent) => {
        const t = e.touches[0];
        const { clientX, clientY } = t;
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => { open(clientX, clientY, get()); }, 550);
        e.stopPropagation();
      },
      onTouchMove: () => { if (timer.current) clearTimeout(timer.current); },
      onTouchEnd: () => { if (timer.current) clearTimeout(timer.current); },
    };
  };

  /** Opens the menu under a button (for a "⋯" button). */
  const show = (e: React.MouseEvent, items: MenuItem[]) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    open(r.left, r.bottom + 4, items);
  };

  const menu = state ? <MenuView x={state.x} y={state.y} items={state.items} onClose={close} /> : null;
  return { bind, show, menu };
}

function MenuView({ x, y, items, onClose }: { x: number; y: number; items: MenuItem[]; onClose: () => void }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [pos, setPos] = React.useState({ left: x, top: y });

  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setPos({
      left: Math.max(8, Math.min(x, window.innerWidth - r.width - 8)),
      top: Math.max(8, Math.min(y, window.innerHeight - r.height - 8)),
    });
  }, [x, y]);

  React.useEffect(() => {
    const away = (e: Event) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("contextmenu", away, true);
    document.addEventListener("keydown", key);
    window.addEventListener("scroll", onClose, true);
    window.addEventListener("resize", onClose);
    return () => {
      document.removeEventListener("pointerdown", away, true);
      document.removeEventListener("contextmenu", away, true);
      document.removeEventListener("keydown", key);
      window.removeEventListener("scroll", onClose, true);
      window.removeEventListener("resize", onClose);
    };
  }, [onClose]);

  return createPortal(
    <div
      ref={ref} role="menu" style={{ left: pos.left, top: pos.top }}
      className="fixed z-[70] min-w-52 overflow-hidden rounded-xl border border-line bg-surface p-1 text-sm shadow-[var(--shadow-pop)]"
    >
      {items.map((it, i) =>
        "separator" in it ? <div key={i} className="my-1 h-px bg-line" /> : (
          <button
            key={i} type="button" role="menuitem" disabled={it.disabled}
            onClick={() => { onClose(); it.onSelect(); }}
            className={cn(
              "flex h-10 w-full items-center gap-2.5 rounded-lg px-3 text-start transition-colors disabled:cursor-not-allowed disabled:opacity-40 [&_svg]:size-4 [&_svg]:shrink-0",
              it.danger ? "text-bad hover:bg-bad-soft" : "text-ink hover:bg-mute-soft",
            )}
          >
            {it.icon}<span className="flex-1">{it.label}</span>{it.hint && <span className="text-xs text-ink-3">{it.hint}</span>}
          </button>
        ),
      )}
    </div>,
    document.body,
  );
}
