import React from "react";
import { LucideIcon } from "lucide-react";
import { Button } from "./button";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description: string;
  action?: {
    label: string;
    href?: string;
    onClick?: () => void;
    variant?: "default" | "outline" | "ghost";
  };
  secondaryAction?: {
    label: string;
    href?: string;
    onClick?: () => void;
  };
  className?: string;
}

const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon,
  title,
  description,
  action,
  secondaryAction,
  className,
}) => {
  return (
    <div className={cn("px-6 py-14 text-center", className)}>
      {Icon && (
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-surface-sunken">
          <Icon className="h-7 w-7 text-ink-subtle" strokeWidth={1.75} />
        </div>
      )}

      <h3 className="font-display text-xl text-ink mb-2">
        {title}
      </h3>

      <p className="mx-auto mb-7 max-w-sm text-sm leading-relaxed text-ink-muted">
        {description}
      </p>

      <div className="flex gap-3 justify-center">
        {action && (
          <Button
            variant={action.variant || "default"}
            size="default"
            onClick={action.onClick}
            asChild={!!action.href}
          >
            {action.href ? (
              <a href={action.href}>{action.label}</a>
            ) : (
              action.label
            )}
          </Button>
        )}

        {secondaryAction && (
          <Button
            variant="ghost"
            size="default"
            onClick={secondaryAction.onClick}
            asChild={!!secondaryAction.href}
          >
            {secondaryAction.href ? (
              <a href={secondaryAction.href}>{secondaryAction.label}</a>
            ) : (
              secondaryAction.label
            )}
          </Button>
        )}
      </div>
    </div>
  );
};

export default EmptyState;
