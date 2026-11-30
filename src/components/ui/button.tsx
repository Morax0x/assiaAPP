import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-ctl text-[15px] font-medium transition-[background-color,border-color,box-shadow,transform,color] duration-150 active:translate-y-px disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-navy text-white shadow-[0_1px_2px_rgba(10,28,55,0.3),inset_0_1px_0_rgba(255,255,255,0.14)] hover:bg-navy-hover hover:shadow-[0_6px_16px_-8px_rgba(10,28,55,0.55),inset_0_1px_0_rgba(255,255,255,0.14)]",
        accent: "bg-orange text-white shadow-[0_1px_2px_rgba(160,50,10,0.35),inset_0_1px_0_rgba(255,255,255,0.2)] hover:bg-orange-hover hover:shadow-[0_8px_18px_-8px_rgba(207,72,17,0.6),inset_0_1px_0_rgba(255,255,255,0.2)]",
        outline: "border border-line-strong bg-surface text-ink shadow-[0_1px_1px_rgba(13,22,38,0.04)] hover:border-ink-3/50 hover:bg-bg",
        ghost: "text-ink-2 hover:bg-mute-soft hover:text-ink",
        danger: "border border-line-strong bg-surface text-bad hover:border-bad/40 hover:bg-bad-soft",
      },
      size: {
        sm: "h-9 px-3.5",
        md: "h-11 px-4.5",
        lg: "h-12 px-6 text-base",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
  },
);
Button.displayName = "Button";
export { buttonVariants };
