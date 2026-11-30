"use client";
import * as React from "react";
import * as D from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

export function DialogContent({
  title, description, children, className,
}: { title: string; description?: string; children: React.ReactNode; className?: string }) {
  return (
    <D.Portal>
      <D.Overlay className="dlg-overlay fixed inset-0 z-50 bg-ink/45 backdrop-blur-[2px]" />
      <D.Content
        onInteractOutside={(e) => { if (document.documentElement.dataset.picking) e.preventDefault(); }}
        onFocusOutside={(e) => { if (document.documentElement.dataset.picking) e.preventDefault(); }}
        className={cn(
          "dlg-content fixed z-50 flex flex-col border border-line bg-surface shadow-[0_24px_60px_-20px_rgba(18,26,43,0.45)] outline-none",
          "inset-x-0 bottom-0 max-h-[88dvh] rounded-t-[22px]",
          "md:inset-auto md:left-1/2 md:top-1/2 md:max-h-[86dvh] md:w-[calc(100%-2rem)] md:max-w-lg md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-card",
          className,
        )}
      >
        <span aria-hidden className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line-strong md:hidden" />
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
          <div>
            <D.Title className="text-[15px] font-semibold text-ink">{title}</D.Title>
            {description ? (
              <D.Description className="mt-0.5 text-xs text-ink-3">{description}</D.Description>
            ) : (
              <D.Description className="sr-only">{title}</D.Description>
            )}
          </div>
          <D.Close className="rounded-md p-1 text-ink-3 hover:bg-mute-soft" aria-label="إغلاق">
            <X className="size-4" strokeWidth={1.75} />
          </D.Close>
        </div>
        <div className="min-h-0 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{children}</div>
      </D.Content>
    </D.Portal>
  );
}
