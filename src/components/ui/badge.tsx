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

/** A compact tag: tinted fill with a full hairline border in the status colour. Colour carries the meaning, so the text stays short. */
export function Badge({ tone = "mute", children, className }: { tone?: Tone; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center rounded-[7px] px-2.5 py-[3px] text-[12px] font-semibold leading-5 whitespace-nowrap ring-1 ring-inset ring-current/25", tones[tone], className)}>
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
