import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { TransactionFilters } from "@/types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Row cap for views that aggregate a whole date range client-side (dashboard,
 * analytics tab, compare). The server's default page size is far smaller, so
 * these callers must pass this explicitly or their totals silently truncate.
 */
export const ANALYTICS_TRANSACTION_LIMIT = 10000;

/**
 * Utility function to parse URL search parameters into TransactionFilters
 * Eliminates redundant parameter parsing across API endpoints
 */
export function parseTransactionFilters(
  searchParams: URLSearchParams,
): TransactionFilters {
  const accountIdsParam = searchParams.get("accountIds");
  const accountIds = accountIdsParam
    ? accountIdsParam
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean)
    : undefined;

  return {
    accountId: searchParams.get("accountId") || undefined,
    accountIds,
    startDate: searchParams.get("startDate") || undefined,
    endDate: searchParams.get("endDate") || undefined,
    limit: searchParams.get("limit")
      ? parseInt(searchParams.get("limit")!)
      : undefined,
    offset: searchParams.get("offset")
      ? parseInt(searchParams.get("offset")!)
      : undefined,
    category: searchParams.get("category") || undefined,
    search: searchParams.get("search") || undefined,
    status: searchParams.get("status") || undefined,
    sortBy: searchParams.get("sortBy") as
      "date" | "amount" | "name" | undefined,
    sortOrder: searchParams.get("sortOrder") as "asc" | "desc" | undefined,
  };
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(amount);
}

export function formatDate(dateString: string): string {
  const date = createLocalDate(dateString);
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
}

/**
 * Creates a local date object from a date string, avoiding timezone conversion issues
 * @param dateStr - Date string in YYYY-MM-DD format or full ISO string
 * @param isEndDate - If true, sets time to end of day (23:59:59.999), otherwise start of day (00:00:00.000)
 * @returns Date object in local timezone
 */
export function createLocalDate(
  dateStr: string,
  isEndDate: boolean = false,
): Date {
  // If it's already a full ISO string, parse it and convert to local
  if (dateStr.includes("T")) {
    return new Date(dateStr);
  }

  // For date-only strings (YYYY-MM-DD), create a local date
  const [year, month, day] = dateStr.split("-").map(Number);
  if (isEndDate) {
    // For end dates, use end of day (23:59:59.999)
    return new Date(year, month - 1, day, 23, 59, 59, 999);
  } else {
    // For start dates, use start of day (00:00:00.000)
    return new Date(year, month - 1, day, 0, 0, 0, 0);
  }
}

/**
 * Transaction and budget dates are calendar dates stored as UTC midnight
 * (Plaid's "2026-12-13" → 2026-12-13T00:00:00Z). Database filters therefore
 * have to bound days in UTC too — local-midnight bounds shift by the server's
 * offset, so dev (Pacific) and prod (UTC) used to disagree at the edges.
 * Accepts "YYYY-MM-DD" or a full ISO string (only the date part is used).
 */
export function utcDayStart(dateStr: string): Date {
  return new Date(`${dateStr.slice(0, 10)}T00:00:00.000Z`);
}

/** End of the calendar day in UTC. See utcDayStart. */
export function utcDayEnd(dateStr: string): Date {
  return new Date(`${dateStr.slice(0, 10)}T23:59:59.999Z`);
}

/**
 * A stored calendar date as "YYYY-MM-DD". Sending the date-only string to the
 * client (rather than the full UTC ISO timestamp) is what keeps it from
 * rendering a day early west of UTC: createLocalDate and date-fns parseISO both
 * read a bare date as a local calendar day.
 */
export function toDateOnly(date: Date | string): string {
  return typeof date === "string"
    ? date.slice(0, 10)
    : date.toISOString().slice(0, 10);
}

/**
 * Converts a Date object to YYYY-MM-DD string format
 * @param date - Date object to convert
 * @returns Date string in YYYY-MM-DD format
 */
export function toDateString(date: Date): string {
  return date.toISOString().split("T")[0];
}

/**
 * Returns today's date as YYYY-MM-DD in UTC (for filter endDate defaults).
 */
export function getTodayDateString(): string {
  const now = new Date();
  const today = new Date(
    Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()),
  );
  return toDateString(today);
}

/**
 * Returns initial TransactionFilters (current year range, today as endDate).
 * Optional overrideStartDate (e.g. earliest transaction date) for startDate.
 */
export function getInitialFilters(
  overrideStartDate?: string | null,
): TransactionFilters {
  const yearRange = getCurrentYearRange();
  return {
    limit: 50,
    offset: 0,
    sortBy: "date",
    sortOrder: "desc",
    startDate: overrideStartDate ?? yearRange.startDate,
    endDate: getTodayDateString(),
  };
}

export function getCurrentYearRange() {
  const now = new Date();
  // Use UTC to avoid timezone issues
  const startOfYear = new Date(Date.UTC(now.getFullYear(), 0, 1)); // January 1st of current year
  const endOfYear = new Date(Date.UTC(now.getFullYear(), 11, 31)); // December 31st of current year

  return {
    startDate: toDateString(startOfYear),
    endDate: toDateString(endOfYear),
  };
}

/**
 * Simple utility to convert Prisma transactions with Decimal amounts to number amounts
 */
export function convertPrismaTransactions<T extends { amount: any }>(
  transactions: T[],
): (T & { amount: number })[] {
  return transactions.map((t) => ({ ...t, amount: Number(t.amount) }));
}
