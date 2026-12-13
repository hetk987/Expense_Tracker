import { cn } from "@/lib/utils";

/**
 * The single page measure. Every screen used to declare its own container
 * (`container px-6`, `max-w-3xl`, `max-w-7xl px-4`), so the header logo and
 * page content sat on different grids.
 */
export function Container({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("mx-auto w-full max-w-6xl px-5 sm:px-8", className)}
      {...props}
    />
  );
}
