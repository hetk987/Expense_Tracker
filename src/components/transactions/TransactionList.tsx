"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { Clock } from "lucide-react";
import { format, isToday, isYesterday, isThisYear } from "date-fns";
import { PlaidTransaction } from "@/types";
import { getAccountColor } from "@/lib/accountColors";
import { isCreditCardPayment } from "@/lib/chartUtils";
import { createLocalDate, formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";

function getCategoryIcon(category: string): string {
  const categoryLower = (category ?? "").toLowerCase();
  if (categoryLower.includes("food") || categoryLower.includes("restaurant"))
    return "🍽️";
  if (categoryLower.includes("transport") || categoryLower.includes("travel"))
    return "🚗";
  if (categoryLower.includes("shopping") || categoryLower.includes("retail"))
    return "🛍️";
  if (categoryLower.includes("entertainment")) return "🎬";
  if (categoryLower.includes("health") || categoryLower.includes("medical"))
    return "🏥";
  if (categoryLower.includes("education")) return "📚";
  if (categoryLower.includes("loan") || categoryLower.includes("payment"))
    return "💳";
  return "💳";
}

/**
 * Merchant mark. Falls back to a category emoji when Plaid has no logo, or
 * when the logo 404s — the previous dashboard copy passed an empty string to
 * next/image in that case, which throws at runtime.
 */
export function TransactionIcon({
  transaction,
  size = 32,
}: {
  transaction: PlaidTransaction;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);
  const box = { width: size, height: size };

  if (!transaction.categoryIcon || failed) {
    return (
      <span
        style={box}
        className="flex shrink-0 items-center justify-center rounded-full bg-surface-sunken text-sm"
      >
        {getCategoryIcon(transaction.category)}
      </span>
    );
  }

  return (
    <span
      style={box}
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface-sunken"
    >
      <Image
        src={transaction.categoryIcon}
        width={size}
        height={size}
        alt=""
        className="rounded-full"
        onError={() => setFailed(true)}
      />
    </span>
  );
}

interface TransactionRowProps {
  transaction: PlaidTransaction;
  onSelect?: (transaction: PlaidTransaction) => void;
  /** Show the date inline — for contexts with no date grouping. */
  showDate?: boolean;
  className?: string;
}

/**
 * One ledger line. A button rather than a clickable div: the previous version
 * was a `<div onClick>`, which meant no keyboard focus, no Enter/Space, and no
 * role for a screen reader.
 */
export function TransactionRow({
  transaction,
  onSelect,
  showDate = false,
  className,
}: TransactionRowProps) {
  const isSpend = transaction.amount > 0;
  const accountColor = getAccountColor(transaction.account);

  const meta = [
    showDate ? format(createLocalDate(transaction.date), "MMM d") : undefined,
    transaction.category,
  ].filter(Boolean);

  const body = (
    <>
      <TransactionIcon transaction={transaction} />

      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-[14px] font-medium text-ink">
            {transaction.name}
          </span>
          {transaction.pending && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-warning-tint px-1.5 py-0.5 text-[10px] font-medium text-warning-ink">
              <Clock className="h-2.5 w-2.5" />
              Pending
            </span>
          )}
        </span>
        <span className="mt-0.5 flex items-center gap-1.5 text-[12px] text-ink-subtle">
          <span className="truncate">{meta.join(" · ")}</span>
          {transaction.account?.name && (
            <>
              <span aria-hidden>·</span>
              <span
                aria-hidden
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: accountColor }}
              />
              <span className="shrink-0">{transaction.account.name}</span>
            </>
          )}
        </span>
      </span>

      <span
        className={cn(
          "tabular shrink-0 font-display text-[15px]",
          isSpend ? "text-ink" : "text-positive-ink",
        )}
      >
        {isSpend ? "−" : "+"}
        {formatCurrency(Math.abs(transaction.amount))}
      </span>
    </>
  );

  const shared = cn(
    "flex w-full items-center gap-3 px-5 py-2.5 text-left transition-colors",
    className,
  );

  if (!onSelect) return <div className={shared}>{body}</div>;

  return (
    <button
      type="button"
      onClick={() => onSelect(transaction)}
      className={cn(
        shared,
        "hover:bg-surface-sunken focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary",
      )}
    >
      {body}
    </button>
  );
}

interface DayGroup {
  key: string;
  label: string;
  net: number;
  transactions: PlaidTransaction[];
}

function groupByDay(transactions: PlaidTransaction[]): DayGroup[] {
  const groups = new Map<string, DayGroup>();

  transactions.forEach((transaction) => {
    const date = createLocalDate(transaction.date);
    const key = format(date, "yyyy-MM-dd");

    let group = groups.get(key);
    if (!group) {
      const label = isToday(date)
        ? "Today"
        : isYesterday(date)
          ? "Yesterday"
          : format(date, isThisYear(date) ? "MMM d · EEE" : "MMM d, yyyy");
      group = { key, label, net: 0, transactions: [] };
      groups.set(key, group);
    }

    // Paying off a card isn't spending (and would otherwise cancel out the
    // day's purchases), so it's listed but left out of the subtotal — the
    // same rule the dashboard totals use. Refunds still net against the day.
    if (!isCreditCardPayment(transaction)) {
      group.net += transaction.amount;
    }
    group.transactions.push(transaction);
  });

  return Array.from(groups.values());
}

interface TransactionListProps {
  transactions: PlaidTransaction[];
  onSelect?: (transaction: PlaidTransaction) => void;
  /** Group into sticky day sections with a daily subtotal. */
  grouped?: boolean;
  className?: string;
}

/**
 * A ledger, not a stack of cards.
 *
 * Each row used to be its own `rounded-2xl border p-6` card in a `space-y-4`
 * column — 24px of padding plus 16px of gap per row, so about four
 * transactions fit a viewport. One container with hairline dividers is both
 * denser and easier to scan down, which is what a transaction list is for.
 */
export default function TransactionList({
  transactions,
  onSelect,
  grouped = true,
  className,
}: TransactionListProps) {
  const groups = useMemo(
    () => (grouped ? groupByDay(transactions) : []),
    [grouped, transactions],
  );

  if (!grouped) {
    return (
      <div className={cn("divide-y divide-border", className)}>
        {transactions.map((transaction) => (
          <TransactionRow
            key={transaction.id}
            transaction={transaction}
            onSelect={onSelect}
            showDate
          />
        ))}
      </div>
    );
  }

  return (
    <div className={className}>
      {groups.map((group, index) => (
        <section
          key={group.key}
          className="animate-slide-up"
          // Capped so a 100-row page does not stagger for five seconds.
          style={{ animationDelay: `${Math.min(index, 6) * 0.03}s` }}
        >
          <header className="sticky top-[var(--header-h)] z-[1] flex items-baseline justify-between gap-3 border-y border-border bg-surface-sunken/95 px-5 py-1.5 backdrop-blur-sm">
            <span className="eyebrow">{group.label}</span>
            <span className="tabular text-[12px] text-ink-muted">
              {/* A payments-only day nets to zero: show $0.00, not −$0.00. */}
              {Math.round(group.net * 100) > 0
                ? "−"
                : Math.round(group.net * 100) < 0
                  ? "+"
                  : ""}
              {formatCurrency(Math.abs(group.net))}
            </span>
          </header>
          <div className="divide-y divide-border">
            {group.transactions.map((transaction) => (
              <TransactionRow
                key={transaction.id}
                transaction={transaction}
                onSelect={onSelect}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
