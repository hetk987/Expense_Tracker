import React from "react";
import { cn } from "@/lib/utils";

interface SkeletonProps {
  className?: string;
}

const Skeleton: React.FC<SkeletonProps> = ({ className }) => {
  return (
    <div
      className={cn("animate-pulse rounded-lg bg-surface-sunken", className)}
    />
  );
};

/**
 * Skeletons mirror the real grids they stand in for. When they don't, the page
 * visibly reflows the moment data lands — which is the one thing a skeleton is
 * there to prevent.
 */
const StatStripSkeleton: React.FC = () => (
  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
    {[...Array(4)].map((_, i) => (
      <Skeleton key={i} className="h-[108px] rounded-2xl" />
    ))}
  </div>
);

export const DashboardSkeleton: React.FC = () => (
  <div className="animate-fade-in space-y-8">
    <StatStripSkeleton />
    <Skeleton className="h-72 rounded-2xl" />
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Skeleton className="h-80 rounded-2xl" />
      <Skeleton className="h-80 rounded-2xl" />
    </div>
  </div>
);

/** Ledger rows, not cards — matches TransactionList's rhythm. */
export const TransactionSkeleton: React.FC = () => (
  <div className="divide-y divide-border">
    {[...Array(8)].map((_, i) => (
      <div key={i} className="flex items-center gap-3 py-2.5">
        <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
        <div className="flex-1 space-y-1.5">
          <Skeleton className="h-3.5 w-1/3" />
          <Skeleton className="h-2.5 w-1/5" />
        </div>
        <Skeleton className="h-4 w-16 shrink-0" />
      </div>
    ))}
  </div>
);

export const TransactionsPageSkeleton: React.FC = () => (
  <div className="animate-fade-in space-y-6">
    <StatStripSkeleton />
    <Skeleton className="h-10 rounded-lg" />
    <div className="rounded-2xl border border-border bg-surface p-6 shadow-soft">
      <TransactionSkeleton />
    </div>
  </div>
);

export const CardSkeleton: React.FC = () => (
  <div className="rounded-2xl border border-border p-6">
    <div className="space-y-4">
      <Skeleton className="h-6 w-48" />
      <Skeleton className="h-4 w-64" />
      <Skeleton className="h-32 w-full rounded-lg" />
    </div>
  </div>
);

export default Skeleton;
