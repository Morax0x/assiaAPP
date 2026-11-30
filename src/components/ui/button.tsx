import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-ctl text-[15px] font-medium transition-[background-color,border-color,box-shadow,transform] active:translate-y-px disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-navy text-white shadow-[0_1px_2px_rgba(16,40,80,0.25),inset_0_1px_0_rgba(255,255,255,0.12)] hover:bg-navy-hover",
        accent: "bg-orange text-white shadow-[0_1px_2px_rgba(180,60,20,0.3),inset_0_1px_0_rgba(255,255,255,0.18)] hover:bg-orange-hover",
        outline: "border border-line-strong bg-surface text-ink shadow-[0_1px_1px_rgba(16,24,40,0.04)] hover:bg-bg",
        ghost: "text-ink-2 hover:bg-mute-soft hover:text-ink",
        danger: "border border-line-strong bg-surface text-bad hover:bg-bad-soft",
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
