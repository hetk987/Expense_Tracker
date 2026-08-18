import * as React from "react";
import { cn } from "@/lib/utils";

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?:
    | "default"
    | "secondary"
    | "outline"
    | "positive"
    | "negative"
    | "warning";
}

const variantClasses: Record<NonNullable<BadgeProps["variant"]>, string> = {
  default: "border-transparent bg-primary-tint text-primary-ink",
  secondary: "border-transparent bg-surface-sunken text-ink-muted",
  outline: "border-border-strong text-ink-muted",
  positive: "border-transparent bg-positive-tint text-positive-ink",
  negative: "border-transparent bg-negative-tint text-negative-ink",
  warning: "border-transparent bg-warning-tint text-warning-ink",
};

function Badge({ className, variant = "default", ...props }: BadgeProps) {
  return (
    <div
      className={cn(
        // Every variant declares its own border color; filled ones use
        // transparent so they don't render a stray 1px edge.
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-[0.01em]",
        variantClasses[variant],
        className
      )}
      {...props}
    />
  );
}

export { Badge };
