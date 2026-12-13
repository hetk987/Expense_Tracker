import * as React from "react";
import { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";

interface StatCardProps {
  label: string;
  value: React.ReactNode;
  caption?: string;
  icon?: LucideIcon;
  /** Money direction, when the figure has one. Omit for neutral counts. */
  tone?: "neutral" | "positive" | "negative";
  className?: string;
}

const toneClasses = {
  neutral: "text-ink",
  positive: "text-positive-ink",
  negative: "text-negative",
} as const;

/**
 * One stat tile for the whole app. This replaced three separate
 * implementations of a blue/green/purple/orange gradient rotation — color
 * there was decoration, since the hue carried no meaning. Here the figure is
 * ink by default and only takes color when it has a direction.
 */
export function StatCard({
  label,
  value,
  caption,
  icon: Icon,
  tone = "neutral",
  className,
}: StatCardProps) {
  return (
    <Card className={cn("p-5", className)}>
      <div className="flex items-start justify-between gap-3">
        <p className="eyebrow">{label}</p>
        {Icon && (
          <Icon
            className="h-4 w-4 shrink-0 text-ink-subtle"
            strokeWidth={1.75}
          />
        )}
      </div>
      <p
        className={cn(
          "tabular mt-3 font-display text-[1.75rem] leading-none",
          toneClasses[tone],
        )}
      >
        {value}
      </p>
      {caption && <p className="mt-2 text-xs text-ink-subtle">{caption}</p>}
    </Card>
  );
}
