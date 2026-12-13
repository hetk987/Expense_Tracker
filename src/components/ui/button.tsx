import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cn } from "@/lib/utils";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?:
    "default" | "destructive" | "outline" | "secondary" | "ghost" | "link";
  size?: "default" | "sm" | "lg" | "icon" | "xl";
  asChild?: boolean;
}

// Filled variants use the darker `-ink` step: white on the mid-tone fills is
// only ~3.7:1, which fails AA for label text.
const variantClasses: Record<NonNullable<ButtonProps["variant"]>, string> = {
  default: "bg-primary-ink text-surface hover:bg-primary-ink-hover shadow-soft",
  destructive:
    "bg-negative-ink text-surface hover:bg-negative-ink-hover shadow-soft",
  outline:
    "border border-border-strong bg-surface text-ink hover:bg-surface-sunken hover:border-ink-subtle",
  secondary: "bg-surface-sunken text-ink hover:bg-border",
  ghost: "text-ink-muted hover:bg-surface-sunken hover:text-ink",
  link: "text-primary-ink underline-offset-4 hover:underline",
};

const sizeClasses: Record<NonNullable<ButtonProps["size"]>, string> = {
  default: "h-10 px-4 py-2",
  sm: "h-9 px-3 text-[13px]",
  lg: "h-11 px-6",
  icon: "h-10 w-10",
  xl: "h-12 px-7 text-base",
};

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "default",
      size = "default",
      asChild = false,
      ...props
    },
    ref,
  ) => {
    // Slot merges props into the child, so `asChild` keeps the real element.
    // This used to render a plain <div>, which made every asChild button
    // non-focusable and stripped its button semantics.
    const Comp = asChild ? Slot : "button";

    return (
      <Comp
        className={cn(
          "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-colors",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-canvas",
          "disabled:pointer-events-none disabled:opacity-50",
          variantClasses[variant],
          sizeClasses[size],
          className,
        )}
        ref={ref}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";

export { Button };
