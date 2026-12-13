"use client";

import { useState, useMemo } from "react";
import { BudgetProgress } from "@/types";
import { cn, formatCurrency } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  TrendingUp,
  AlertTriangle,
  Target,
  Clock,
  Edit,
  Trash2,
  ChevronDown,
} from "lucide-react";

interface BudgetProgressCardProps {
  progress: BudgetProgress;
  onEdit?: () => void;
  onDelete?: () => void;
  className?: string;
}

export default function BudgetProgressCard({
  progress,
  onEdit,
  onDelete,
  className,
}: BudgetProgressCardProps) {
  const [transactionsExpanded, setTransactionsExpanded] = useState(false);
  const {
    budget,
    spent,
    remaining,
    percentage,
    daysRemaining,
    isOverBudget,
    projectedSpend,
    transactions,
  } = progress;

  const sortedTransactions = useMemo(
    () => [...transactions].sort((a, b) => b.amount - a.amount),
    [transactions],
  );

  const isWarning = !isOverBudget && percentage >= budget.alertThreshold;

  const status = isOverBudget
    ? { variant: "negative" as const, label: "Over budget", bar: "bg-negative" }
    : isWarning
      ? { variant: "warning" as const, label: "Warning", bar: "bg-warning" }
      : { variant: "positive" as const, label: "On track", bar: "bg-positive" };

  const StatusIcon = isOverBudget || isWarning ? AlertTriangle : Target;

  const periodLabel =
    {
      WEEKLY: "Weekly",
      MONTHLY: "Monthly",
      YEARLY: "Yearly",
      CUSTOM: "Custom",
    }[budget.period as string] ?? budget.period;

  const scopeLabel =
    {
      CATEGORY: `Category: ${budget.targetValue}`,
      MERCHANT: `Merchant: ${budget.merchantName}`,
      ACCOUNT: `Account: ${budget.account?.name || "Unknown"}`,
      TOTAL: "Total spending",
    }[budget.budgetType as string] ?? budget.budgetType;

  return (
    <Card
      // The card stays on surface; the status badge and progress bar carry the
      // colour. Tinting the whole card meant a grid of budgets read as three
      // competing washes rather than a list.
      className={cn(
        "p-5 transition-colors hover:border-border-strong",
        className,
      )}
    >
      {/* Title, status and actions share one row. The status used to sit on a
          line of its own below the header, and its icon rendered twice. */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate font-medium text-ink">{budget.name}</h3>
            <Badge variant={status.variant}>
              <StatusIcon className="h-3 w-3" />
              {status.label}
            </Badge>
          </div>
          <p className="mt-0.5 text-[13px] text-ink-subtle">
            {scopeLabel} · {periodLabel}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {onEdit && (
            <button
              onClick={onEdit}
              aria-label={`Edit ${budget.name}`}
              className="rounded-lg p-2 text-ink-subtle transition-colors hover:bg-surface-sunken hover:text-ink"
            >
              <Edit className="h-4 w-4" />
            </button>
          )}
          {onDelete && (
            <button
              onClick={onDelete}
              aria-label={`Delete ${budget.name}`}
              className="rounded-lg p-2 text-ink-subtle transition-colors hover:bg-surface-sunken hover:text-negative-ink"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Progress carries spent, budget and percentage in one line each, rather
          than a two-up figure grid plus a separate "Budget Total" footer
          repeating the same three numbers. */}
      <div className="mt-4 space-y-1.5">
        <div className="flex items-baseline justify-between gap-3">
          <span className="tabular text-[14px] text-ink">
            <span className="font-medium">{formatCurrency(spent)}</span>
            <span className="text-ink-subtle">
              {" "}
              of {formatCurrency(budget.amount)}
            </span>
          </span>
          <span className="tabular text-[14px] font-medium text-ink">
            {Math.round(percentage)}%
          </span>
        </div>

        <div className="h-2 w-full overflow-hidden rounded-full bg-surface-sunken">
          <div
            className={cn(
              "h-full rounded-full transition-[width] duration-500",
              status.bar,
            )}
            style={{ width: `${Math.min(percentage, 100)}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-ink-subtle">
          <span className={cn("tabular", isOverBudget && "text-negative-ink")}>
            {isOverBudget
              ? `${formatCurrency(Math.abs(remaining))} over`
              : `${formatCurrency(remaining)} left`}
          </span>
          <span aria-hidden>·</span>
          <span className="flex items-center gap-1">
            <Clock className="h-3 w-3" />
            {daysRemaining} days left
          </span>
          {projectedSpend > budget.amount && (
            <>
              <span aria-hidden>·</span>
              <span className="flex items-center gap-1 text-warning-ink">
                <TrendingUp className="h-3 w-3" />
                Projected {formatCurrency(projectedSpend)}
              </span>
            </>
          )}
        </div>
      </div>

      <section className="mt-4 border-t border-border pt-3">
        <button
          type="button"
          onClick={() => setTransactionsExpanded((prev) => !prev)}
          aria-expanded={transactionsExpanded}
          aria-controls={`transactions-list-${budget.id}`}
          className="flex w-full items-center justify-between text-left text-[13px] text-ink-muted transition-colors hover:text-ink"
        >
          <span>Transactions ({transactions.length})</span>
          <ChevronDown
            className={cn(
              "h-4 w-4 shrink-0 transition-transform",
              transactionsExpanded && "rotate-180",
            )}
          />
        </button>

        <div
          id={`transactions-list-${budget.id}`}
          aria-hidden={!transactionsExpanded}
          className={cn(
            "grid overflow-hidden transition-[max-height] duration-200",
            transactionsExpanded ? "mt-3 max-h-[2000px]" : "max-h-0",
          )}
        >
          {transactions.length === 0 ? (
            <p className="py-2 text-[13px] text-ink-subtle">
              No transactions in this period.
            </p>
          ) : (
            <ul className="divide-y divide-border rounded-lg bg-surface-sunken">
              {sortedTransactions.map((transaction) => (
                <li
                  key={transaction.plaidTransactionId}
                  className="flex items-baseline justify-between gap-3 px-3 py-2"
                >
                  <span className="min-w-0 truncate text-[13px] text-ink">
                    {transaction.name}
                  </span>
                  <span className="tabular shrink-0 text-[13px] text-ink-muted">
                    {formatCurrency(transaction.amount)}
                    <span className="ml-2 text-[11px] text-ink-subtle">
                      {budget.amount === 0
                        ? "0.0"
                        : ((transaction.amount / budget.amount) * 100).toFixed(
                            1,
                          )}
                      %
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </Card>
  );
}
