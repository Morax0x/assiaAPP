import { cn } from "@/lib/utils";

const tones = {
  ok: "bg-ok-soft text-ok",
  warn: "bg-warn-soft text-warn",
  bad: "bg-bad-soft text-bad",
  mute: "bg-mute-soft text-mute",
  navy: "bg-navy-soft text-navy",
  orange: "bg-orange-soft text-orange-hover",
} as const;
export type Tone = keyof typeof tones;

/** A flat tag: tinted fill, bolder text and a solid edge in the status colour (instead of a round pill with a dot). */
export function Badge({ tone = "mute", children, className }: { tone?: Tone; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("relative inline-flex items-center overflow-hidden rounded-[6px] ps-3 pe-2.5 py-[3px] text-[12px] font-semibold leading-5 whitespace-nowrap before:absolute before:inset-y-0 before:start-0 before:w-[3px] before:bg-current", tones[tone], className)}>
      {children}
    </span>
  );
}

export const STATUS_TONE: Record<string, Tone> = {
  new: "navy",
  in_progress: "warn",
  awaiting_docs: "orange",
  completed: "ok",
  cancelled: "mute",
  paid: "ok",
  partial: "warn",
  unpaid: "bad",
  expired: "bad",
  critical: "warn",
  upcoming: "navy",
  valid: "ok",
};
