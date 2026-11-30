import { cn } from "@/lib/utils";

/** Round profile picture, or the first letter of the name on a brand gradient. */
export function Avatar({ name, src, className }: { name: string; src?: string | null; className?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={name} className={cn("shrink-0 rounded-full object-cover", className)} />
  ) : (
    <span className={cn("flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-orange to-[#ff8a5c] font-bold text-white", className)}>
      {name.trim().charAt(0)}
    </span>
  );
}
