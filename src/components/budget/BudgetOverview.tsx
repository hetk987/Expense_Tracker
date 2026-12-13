"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { BudgetProgress, BudgetSummary } from "@/types";
import { getAllBudgetProgress, getBudgetSummary } from "@/app/actions";
import { formatCurrency, cn } from "@/lib/utils";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Skeleton from "@/components/ui/skeleton";
import EmptyState from "@/components/ui/empty-state";
import { Target, AlertTriangle, ArrowRight } from "lucide-react";

interface BudgetOverviewProps {
  className?: string;
}

export default function BudgetOverview({ className }: BudgetOverviewProps) {
  const [budgetProgress, setBudgetProgress] = useState<BudgetProgress[]>([]);
  const [budgetSummary, setBudgetSummary] = useState<BudgetSummary | null>(
    null,
  );
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadBudgetData();
  }, []);

  const loadBudgetData = async () => {
    try {
      const [progressResult, summaryResult] = await Promise.all([
        getAllBudgetProgress(),
        getBudgetSummary(),
      ]);

      setBudgetProgress(Array.isArray(progressResult) ? progressResult : []);
      setBudgetSummary(
        summaryResult && !("error" in summaryResult) ? summaryResult : null,
      );
    } catch (error) {
      console.error("Error loading budget overview:", error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <Card className={cn("p-6", className)}>
        <Skeleton className="mb-5 h-6 w-1/3" />
        <div className="space-y-3">
          {[...Array(3)].map((_, i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      </Card>
    );
  }

  if (!budgetSummary || budgetProgress.length === 0) {
    return (
      <Card className={className}>
        <CardHeader>
          <CardTitle>Budget overview</CardTitle>
        </CardHeader>
        <CardContent>
          <EmptyState
            icon={Target}
            title="No budgets yet"
            description="Create budgets to track spending against a target."
            action={{ label: "Create budget", href: "/budgets" }}
          />
        </CardContent>
      </Card>
    );
  }

  // Whatever needs attention first: over budget, then warning, then closest to
  // the line.
  const prioritizedBudgets = [...budgetProgress]
    .sort((a, b) => {
      if (a.isOverBudget !== b.isOverBudget) return a.isOverBudget ? -1 : 1;

      const aWarning = a.percentage >= a.budget.alertThreshold;
      const bWarning = b.percentage >= b.budget.alertThreshold;
      if (aWarning !== bWarning) return aWarning ? -1 : 1;

      return b.percentage - a.percentage;
    })
    .slice(0, 3);

  const statusTone = (progress: BudgetProgress) => {
    if (progress.isOverBudget) return "text-negative-ink";
    if (progress.percentage >= progress.budget.alertThreshold)
      return "text-warning-ink";
    return "text-positive-ink";
  };

  const barTone = (progress: BudgetProgress) => {
    if (progress.isOverBudget) return "bg-negative";
    if (progress.percentage >= progress.budget.alertThreshold)
      return "bg-warning";
    return "bg-positive";
  };

  return (
    <Card className={className}>
      <CardHeader
        action={
          <Button variant="outline" size="sm" asChild>
            <Link href="/budgets" className="flex items-center gap-2">
              View all
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        }
      >
        <CardTitle>Budget overview</CardTitle>
        <CardDescription>
          {formatCurrency(budgetSummary.totalSpent)} spent of{" "}
          {formatCurrency(budgetSummary.totalBudgetAmount)} budgeted
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* One treatment for all three figures. These used to be
            font-display, then text-2xl font-bold in a color, then font-display
            again — three styles for one row. Color is reserved for the figure
            that has a direction. */}
        <div className="grid grid-cols-3 gap-4 border-y border-border py-4">
          {[
            { label: "Active", value: budgetSummary.activeBudgets },
            {
              label: "Over budget",
              value: budgetSummary.exceededBudgets,
              tone:
                budgetSummary.exceededBudgets > 0
                  ? "text-negative-ink"
                  : undefined,
            },
            {
              label: "Avg. adherence",
              value: `${Math.round(budgetSummary.averageAdherence)}%`,
            },
          ].map((stat) => (
            <div key={stat.label}>
              <p className="eyebrow">{stat.label}</p>
              <p
                className={cn(
                  "tabular mt-1.5 font-display text-2xl leading-none text-ink",
                  stat.tone,
                )}
              >
                {stat.value}
              </p>
            </div>
          ))}
        </div>

        <div className="space-y-4">
          {prioritizedBudgets.map((progress) => (
            <div key={progress.budget.id} className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className="flex min-w-0 items-center gap-1.5">
                  {progress.isOverBudget && (
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-negative" />
                  )}
                  <span className="truncate text-[14px] font-medium text-ink">
                    {progress.budget.name}
                  </span>
                </span>
                <span
                  className={cn(
                    "tabular shrink-0 text-[13px] font-medium",
                    statusTone(progress),
                  )}
                >
                  {Math.round(progress.percentage)}%
                </span>
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-sunken">
                <div
                  className={cn(
                    "h-full rounded-full transition-[width] duration-500",
                    barTone(progress),
                  )}
                  style={{ width: `${Math.min(progress.percentage, 100)}%` }}
                />
              </div>

              <p className="tabular text-[12px] text-ink-subtle">
                {formatCurrency(progress.spent)} of{" "}
                {formatCurrency(progress.budget.amount)}
              </p>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
