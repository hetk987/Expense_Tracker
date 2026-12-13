import { PlaidTransaction, CategoryData, TimeSeriesData } from "@/types";
import { OTHER_LABEL } from "@/lib/chartConfig";
import {
  format,
  parseISO,
  startOfDay,
  endOfDay,
  startOfWeek,
  startOfMonth,
  eachDayOfInterval,
  eachWeekOfInterval,
  eachMonthOfInterval,
  differenceInCalendarDays,
} from "date-fns";

/**
 * Plaid's personal_finance_category.primary value for paying down debt
 * already owed — not a purchase, so it doesn't belong in a "spent this
 * period" figure.
 *
 * Deliberately plural: Plaid's real taxonomy value is "LOAN_PAYMENTS", and an
 * earlier version of this filter checked the singular "LOAN_PAYMENT", which
 * never matched anything.
 *
 * This exists alongside the amount > 0 ("charge, not payment") sign
 * convention used everywhere else in this file, for a case sign alone
 * doesn't cover: on a credit card, a positive amount is a charge and a
 * negative one is a payment applied to the balance, so payments are already
 * excluded there by sign. But the debit that *funds* that payment — money
 * leaving checking to pay the card bill — is itself a positive, "charge-like"
 * transaction on the checking account, and Plaid tags it LOAN_PAYMENTS too.
 * Category is the only signal that catches that side of it.
 *
 * TRANSFER_IN / TRANSFER_OUT are deliberately NOT here: those can be
 * legitimate refunds or other money movement worth keeping visible, and the
 * sign convention already governs whether they count as a charge.
 */
export const NON_SPEND_CATEGORIES = new Set(["LOAN_PAYMENTS"]);

/**
 * Gets transfer/loan-payment transactions that are being filtered out (for
 * debugging/transparency).
 */
export function getCreditCardPayments(
  transactions: PlaidTransaction[],
): PlaidTransaction[] {
  return transactions.filter((transaction) => isCreditCardPayment(transaction));
}

/** A transfer or debt paydown — see NON_SPEND_CATEGORIES. */
export function isCreditCardPayment(transaction: PlaidTransaction): boolean {
  const category = transaction.category?.toUpperCase();
  return !!category && NON_SPEND_CATEGORIES.has(category);
}

/**
 * Filters out credit card payments from transactions for spending calculations
 */
export function filterOutCreditCardPayments(
  transactions: PlaidTransaction[],
): PlaidTransaction[] {
  return transactions.filter(
    (transaction) => !isCreditCardPayment(transaction),
  );
}

/**
 * Helper function to check if a partial transaction object is a credit card payment
 * Uses the same logic as isCreditCardPayment but works with partial transaction objects
g */
function isPartialCreditCardPayment(transaction: {
  name: string;
  merchantName?: string | null;
  category?: string;
}): boolean {
  const category = transaction.category?.toUpperCase();
  return !!category && NON_SPEND_CATEGORIES.has(category);
}

/**
 * Filters out credit card payments from partial transaction objects (for backend use)
 * Uses the same logic as isCreditCardPayment for consistency
 */
export function filterOutCreditCardPaymentsPartial<
  T extends {
    amount: number;
    name: string;
    merchantName?: string | null;
    category?: string;
  },
>(transactions: T[]): T[] {
  return transactions.filter(
    (transaction) => !isPartialCreditCardPayment(transaction),
  );
}

export function processCategoryData(
  transactions: PlaidTransaction[],
): CategoryData[] {
  const categoryMap = new Map<string, { amount: number; count: number }>();

  // Filter out credit card payments before processing
  const filteredTransactions = filterOutCreditCardPayments(transactions);

  // Process transactions
  filteredTransactions.forEach((transaction) => {
    if (transaction.amount > 0) {
      // Only process expenses (negative amounts)
      // Fix: Use full category name, not just first character
      const category = transaction.category || "Uncategorized";
      const current = categoryMap.get(category) || { amount: 0, count: 0 };

      categoryMap.set(category, {
        amount: current.amount + Math.abs(transaction.amount),
        count: current.count + 1,
      });
    }
  });

  // Convert to array and calculate percentages
  const totalAmount = Array.from(categoryMap.values()).reduce(
    (sum, item) => sum + item.amount,
    0,
  );

  const categoryData: CategoryData[] = Array.from(categoryMap.entries())
    .map(([category, { amount, count }]) => ({
      category,
      amount,
      count,
      percentage: totalAmount > 0 ? (amount / totalAmount) * 100 : 0,
    }))
    .sort((a, b) => b.amount - a.amount); // Sort by amount descending

  return categoryData;
}

export type TimeBucket = "day" | "week" | "month";

/**
 * Granularity follows the span. A year of daily points is ~365 bars in a 260px
 * card — a solid block, not a trend — so wide ranges roll up.
 */
export function bucketForRange(start: Date, end: Date): TimeBucket {
  const days = differenceInCalendarDays(end, start) + 1;
  if (days <= 45) return "day";
  if (days <= 400) return "week";
  return "month";
}

const BUCKET_START: Record<TimeBucket, (d: Date) => Date> = {
  day: startOfDay,
  week: (d) => startOfWeek(d),
  month: startOfMonth,
};

const BUCKET_LABEL: Record<TimeBucket, string> = {
  day: "MMM d",
  week: "MMM d",
  month: "MMM yyyy",
};

export function processTimeSeriesData(
  transactions: PlaidTransaction[],
  startDate: string,
  endDate: string,
): TimeSeriesData[] {
  const start = startOfDay(parseISO(startDate));

  // Future days hold no data by definition. The dashboard asks for the calendar
  // year, so an un-clamped end date padded the right third of the chart with
  // guaranteed-zero days.
  const today = endOfDay(new Date());
  const requestedEnd = endOfDay(parseISO(endDate));
  const end = requestedEnd > today ? today : requestedEnd;
  if (end < start) return [];

  const bucket = bucketForRange(start, end);
  const bucketStart = BUCKET_START[bucket];
  // Annotated rather than inferred: the three date-fns generics form a union
  // TypeScript will not treat as callable.
  const eachBucket: (interval: { start: Date; end: Date }) => Date[] =
    bucket === "day"
      ? eachDayOfInterval
      : bucket === "week"
        ? eachWeekOfInterval
        : eachMonthOfInterval;

  // Keyed by ISO date so ordering is lexicographic; the label is only applied
  // on the way out. The previous version sorted with parseISO() over an
  // already-formatted "MMM dd" string, which is Invalid Date — that comparator
  // never ordered anything and only worked by accident of Map insertion order.
  const buckets = new Map<string, { amount: number; count: number }>();
  eachBucket({ start, end }).forEach((date) => {
    buckets.set(format(bucketStart(date), "yyyy-MM-dd"), {
      amount: 0,
      count: 0,
    });
  });

  filterOutCreditCardPayments(transactions).forEach((transaction) => {
    // Same "amount > 0 is spend" convention processCategoryData uses. Without
    // this gate, a negative-amount transaction — a refund, a paycheck, a
    // credit-card payment being applied — got Math.abs()'d into a positive
    // contribution here, so incoming money still inflated "spent this week."
    if (transaction.amount <= 0) return;

    const date = parseISO(transaction.date);
    if (date < start || date > end) return;

    const key = format(bucketStart(date), "yyyy-MM-dd");
    const current = buckets.get(key);
    if (!current) return;

    buckets.set(key, {
      amount: current.amount + transaction.amount,
      count: current.count + 1,
    });
  });

  return Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, { amount, count }]) => ({
      date: format(parseISO(key), BUCKET_LABEL[bucket]),
      amount,
      count,
    }));
}

export function getTopSpendingCategories(
  transactions: PlaidTransaction[],
): CategoryData[] {
  const categoryData = processCategoryData(transactions);
  return categoryData;
}

export function getAllCategoriesWithCounts(
  transactions: PlaidTransaction[],
): CategoryData[] {
  const categoryMap = new Map<
    string,
    { amount: number; count: number; income: number; expenses: number }
  >();

  transactions.forEach((transaction) => {
    const category = transaction.category || "Uncategorized";
    const current = categoryMap.get(category) || {
      amount: 0,
      count: 0,
      income: 0,
      expenses: 0,
    };

    if (transaction.amount > 0) {
      // Income/positive amounts
      current.income += transaction.amount;
      current.amount += transaction.amount;
    } else {
      // Expenses/negative amounts
      current.expenses += Math.abs(transaction.amount);
      current.amount += Math.abs(transaction.amount);
    }

    current.count += 1;

    categoryMap.set(category, current);
  });

  // Convert to array and sort by transaction count descending
  const categoryData: CategoryData[] = Array.from(categoryMap.entries())
    .map(([category, { amount, count, income, expenses }]) => ({
      category,
      amount,
      count,
      percentage: 0, // We'll calculate this based on what the user wants to see
    }))
    .sort((a, b) => b.count - a.count); // Sort by transaction count

  return categoryData;
}

export function calculateCreditCardMetrics(transactions: PlaidTransaction[]) {
  // Filter out credit card payments before calculating metrics
  const filteredTransactions = filterOutCreditCardPayments(transactions);
  const expenses = filteredTransactions.filter((t) => t.amount > 0);
  const totalSpending = expenses.reduce(
    (sum, t) => sum + Math.abs(t.amount),
    0,
  );
  const averageTransaction =
    expenses.length > 0 ? totalSpending / expenses.length : 0;
  const largestTransaction =
    expenses.length > 0
      ? Math.max(...expenses.map((t) => Math.abs(t.amount)))
      : 0;

  return {
    totalSpending,
    averageTransaction,
    largestTransaction,
    transactionCount: expenses.length,
  };
}

export interface AccountSpendingData {
  accountId: string;
  accountName: string;
  amount: number;
  count: number;
  percentage: number;
}

/**
 * Groups spending by card/account instead of by category, for the
 * per-card spending chart.
 */
export function processAccountData(
  transactions: PlaidTransaction[],
  accounts: { id: string; name: string; mask?: string | null }[],
): AccountSpendingData[] {
  const accountMap = new Map<string, { amount: number; count: number }>();

  const filteredTransactions = filterOutCreditCardPayments(transactions);

  filteredTransactions.forEach((transaction) => {
    if (transaction.amount > 0) {
      const current = accountMap.get(transaction.accountId) || {
        amount: 0,
        count: 0,
      };
      accountMap.set(transaction.accountId, {
        amount: current.amount + Math.abs(transaction.amount),
        count: current.count + 1,
      });
    }
  });

  const totalAmount = Array.from(accountMap.values()).reduce(
    (sum, item) => sum + item.amount,
    0,
  );

  return Array.from(accountMap.entries())
    .map(([accountId, { amount, count }]) => {
      const account = accounts.find((a) => a.id === accountId);
      const accountName = account
        ? `${account.name}${account.mask ? ` ••••${account.mask}` : ""}`
        : "Unknown Card";
      return {
        accountId,
        accountName,
        amount,
        count,
        percentage: totalAmount > 0 ? (amount / totalAmount) * 100 : 0,
      };
    })
    .sort((a, b) => b.amount - a.amount);
}

export interface CollapseTailOptions {
  /** Hard cap on individually named slices before the rest folds in. */
  max?: number;
  /** Share of total below which a slice folds in, even under the cap. */
  minPercent?: number;
}

/**
 * Folds a long tail of small categories into a single "Other" bucket and
 * recomputes shares.
 *
 * A pie of every category a real account produces is a dozen sub-1% slivers
 * that are unreadable no matter how the arcs are stroked. Capping the slice
 * count is the actual fix; the arc styling only stops the borders from eating
 * what is left.
 */
export function collapseTail(
  data: CategoryData[],
  { max = 6, minPercent = 2 }: CollapseTailOptions = {},
): CategoryData[] {
  if (data.length === 0) return data;

  const sorted = [...data].sort((a, b) => b.amount - a.amount);
  const total = sorted.reduce((sum, item) => sum + item.amount, 0);
  if (total <= 0) return sorted;

  const share = (amount: number) => (amount / total) * 100;
  const withShare = (item: CategoryData): CategoryData => ({
    ...item,
    percentage: share(item.amount),
  });

  const kept: CategoryData[] = [];
  const folded: CategoryData[] = [];
  sorted.forEach((item, index) => {
    if (index < max && share(item.amount) >= minPercent) kept.push(item);
    else folded.push(item);
  });

  // Renaming one category to "Other" hides its name for no gain — it is a
  // single slice either way, and the legend spells out its amount regardless.
  if (folded.length <= 1) return sorted.map(withShare);

  const amount = folded.reduce((sum, item) => sum + item.amount, 0);
  return [
    ...kept.map(withShare),
    {
      category: OTHER_LABEL,
      amount,
      count: folded.reduce((sum, item) => sum + item.count, 0),
      percentage: share(amount),
    },
  ];
}
