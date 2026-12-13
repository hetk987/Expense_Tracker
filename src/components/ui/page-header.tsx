import React from "react";
import { cn } from "@/lib/utils";
import { Container } from "@/components/ui/container";

interface PageHeaderProps {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  className?: string;
}

/**
 * Sits on the canvas rather than in a bordered white band — the title should
 * read as the top of the page, not as another panel. The `breadcrumbs` and
 * `showBackButton` props were implemented but used by no page, so they're gone.
 */
const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  description,
  actions,
  className,
}) => {
  return (
    <Container className={cn("pt-10 pb-6 sm:pt-14 sm:pb-8", className)}>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-[2.25rem] leading-[1.08] text-ink sm:text-[2.75rem]">
            {title}
          </h1>
          {description && (
            <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-ink-muted">
              {description}
            </p>
          )}
        </div>

        {actions && (
          <div className="flex shrink-0 items-center gap-2">{actions}</div>
        )}
      </div>
    </Container>
  );
};

export default PageHeader;
