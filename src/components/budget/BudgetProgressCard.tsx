"use client";

import { useState, useMemo } from "react";
import { BudgetProgress } from "@/types";
import { formatCurrency } from "@/lib/utils";
import {
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  Calendar,
  DollarSign,
  Target,
  Clock,
  Edit,
  Trash2,
  ChevronDown,
  ChevronUp,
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
  className = "",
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

  // Determine status color and icon
  const getStatusInfo = () => {
    if (isOverBudget) {
      return {
        color: "text-negative-ink",
        bgColor: "bg-negative-tint",
        borderColor: "border-negative",
        icon: <AlertTriangle className="w-4 h-4" />,
        status: "Over Budget",
      };
    } else if (percentage >= budget.alertThreshold) {
      return {
        color: "text-warning-ink",
        bgColor: "bg-warning-tint",
        borderColor: "border-warning",
        icon: <AlertTriangle className="w-4 h-4" />,
        status: "Warning",
      };
    } else {
      return {
        color: "text-positive-ink",
        bgColor: "bg-positive-tint",
        borderColor: "border-positive",
        icon: <Target className="w-4 h-4" />,
        status: "On Track",
      };
    }
  };

  const statusInfo = getStatusInfo();

  // Progress bar color
  const getProgressBarColor = () => {
    if (isOverBudget) return "bg-negative";
    if (percentage >= budget.alertThreshold) return "bg-warning";
    return "bg-positive";
  };

  // Format period display
  const formatPeriod = () => {
    switch (budget.period) {
      case "WEEKLY":
        return "Weekly";
      case "MONTHLY":
        return "Monthly";
      case "YEARLY":
        return "Yearly";
      case "CUSTOM":
        return "Custom";
      default:
        return budget.period;
    }
  };

  // Format budget type display
  const formatBudgetType = () => {
    switch (budget.budgetType) {
      case "CATEGORY":
        return `Category: ${budget.targetValue}`;
      case "MERCHANT":
        return `Merchant: ${budget.merchantName}`;
      case "ACCOUNT":
        return `Account: ${budget.account?.name || "Unknown"}`;
      case "TOTAL":
        return "Total Spending";
      default:
        return budget.budgetType;
    }
  };

  return (
    <div
      // The card stays on surface; the status badge and progress bar carry the
      // colour. Tinting the whole card meant a grid of budgets read as three
      // competing washes rather than a list.
      className={`${className} rounded-2xl border border-border bg-surface p-6 shadow-soft transition-colors hover:border-border-strong`}
    >
      {/* Header */}
      <div className="flex items-start justify-between mb-4">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            {statusInfo.icon}
            <h3 className="font-semibold text-ink">{budget.name}</h3>
          </div>
          <p className="text-sm text-ink-muted">
            {formatBudgetType()} • {formatPeriod()}
          </p>
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-2">
          {onEdit && (
            <button
              onClick={onEdit}
              className="p-2 text-ink-subtle hover:text-ink-muted rounded-lg hover:bg-surface-sunken transition-colors"
              title="Edit budget"
            >
              <Edit className="w-4 h-4" />
            </button>
          )}
          {onDelete && (
            <button
              onClick={onDelete}
              className="p-2 text-ink-subtle hover:text-negative-ink rounded-lg hover:bg-surface-sunken transition-colors"
              title="Delete budget"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Status badge */}
      <div
        className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${statusInfo.color} ${statusInfo.bgColor} mb-4`}
      >
        {statusInfo.icon}
        {statusInfo.status}
      </div>

      {/* Progress bar */}
      <div className="mb-4">
        <div className="flex justify-between items-center mb-2">
          <span className="text-sm text-ink-muted">Progress</span>
          <span className="text-sm font-medium text-ink">
            {Math.round(percentage)}%
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-surface-sunken">
          <div
            className={`h-2 rounded-full transition-[width] duration-500 ${getProgressBarColor()}`}
            style={{ width: `${Math.min(percentage, 100)}%` }}
          />
        </div>
      </div>

      {/* Financial summary */}
      <div className="grid grid-cols-2 gap-4 mb-4">
        <div className="flex items-center gap-2">
          <DollarSign className="w-4 h-4 text-ink-subtle" />
          <div>
            <p className="text-xs text-ink-subtle">Spent</p>
            <p className="font-semibold text-ink">{formatCurrency(spent)}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Target className="w-4 h-4 text-ink-subtle" />
          <div>
            <p className="text-xs text-ink-subtle">Remaining</p>
            <p
              className={`font-semibold ${
                isOverBudget ? "text-negative-ink" : "text-ink"
              }`}
            >
              {isOverBudget
                ? `-${formatCurrency(Math.abs(remaining))}`
                : formatCurrency(remaining)}
            </p>
          </div>
        </div>
      </div>

      {/* Additional insights */}
      <div className="flex items-center justify-between text-xs text-ink-subtle">
        <div className="flex items-center gap-1">
          <Clock className="w-3 h-3" />
          <span>{daysRemaining} days left</span>
        </div>

        {projectedSpend > budget.amount && (
          <div className="flex items-center gap-1">
            <TrendingUp className="w-3 h-3 text-warning" />
            <span className="text-warning-ink">
              Projected: {formatCurrency(projectedSpend)}
            </span>
          </div>
        )}
      </div>

      {/* Budget amount */}
      <div className="mt-4 pt-4 border-t border-border">
        <div className="flex items-center justify-between">
          <span className="text-sm text-ink-muted">Budget Total</span>
          <span className="font-semibold text-ink">
            {formatCurrency(budget.amount)}
          </span>
        </div>
      </div>

      {/* Transactions accordion: section scoped by budget.id, content always in DOM to avoid wrong placement */}
      <section
        id={`transactions-section-${budget.id}`}
        role="region"
        aria-labelledby={`transactions-trigger-${budget.id}`}
        className="mt-4 pt-4 border-t border-border"
      >
        <button
          id={`transactions-trigger-${budget.id}`}
          type="button"
          onClick={() => setTransactionsExpanded((prev) => !prev)}
          aria-expanded={transactionsExpanded}
          aria-controls={`transactions-list-${budget.id}`}
          className="flex w-full items-center justify-between text-left text-sm text-ink-muted hover:text-ink transition-colors"
        >
          <span>Transactions ({transactions.length})</span>
          {transactionsExpanded ? (
            <ChevronUp className="h-4 w-4 shrink-0" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0" />
          )}
        </button>
        <div
          id={`transactions-list-${budget.id}`}
          role="region"
          aria-hidden={!transactionsExpanded}
          className={`mt-3 grid grid-cols-1 md:grid-cols-2 gap-4 overflow-hidden transition-[max-height] duration-200 ${
            transactionsExpanded ? "max-h-[2000px]" : "max-h-0 mt-0"
          }`}
        >
          {transactions.length === 0 ? (
            <p className="col-span-full text-sm text-ink-subtle py-2">
              No transactions in this period.
            </p>
          ) : (
            sortedTransactions.map((transaction) => {
              const transactionPercent =
                budget.amount === 0
                  ? 0
                  : (transaction.amount / budget.amount) * 100;
              const barWidth = Math.min(transactionPercent, 100);
              return (
                <div
                  key={transaction.plaidTransactionId}
                  className="p-4 bg-surface rounded-lg shadow-sm min-w-0"
                >
                  <div className="flex items-center justify-between gap-2 mb-2 min-w-0">
                    <span className="text-sm font-medium text-ink truncate min-w-0">
                      {transaction.name}
                    </span>
                    <span className="text-sm text-ink-muted shrink-0">
                      {formatCurrency(transaction.amount)}
                    </span>
                  </div>
                  <div className="space-y-1 min-w-0">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-sunken">
                      <div
                        className="h-1.5 min-w-0 rounded-full bg-ink-subtle"
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                    <span className="text-xs text-ink-subtle">
                      {transactionPercent.toFixed(1)}% of budget
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
