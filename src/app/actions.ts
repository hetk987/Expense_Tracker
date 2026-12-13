"use server";

import { BudgetService } from "@/lib/budgetService";
import { PlaidService } from "@/lib/plaidService";
import { requireOwner, OWNER_EMAIL, OWNER_NAME } from "@/lib/owner";
import { convertPrismaTransactions, toDateOnly } from "@/lib/utils";
import type {
  Budget,
  BudgetProgress,
  BudgetAlert,
  BudgetSummary,
  CreateBudgetRequest,
  BudgetFilters,
  TransactionFilters,
  PlaidAccount,
  CategoryStats,
  PlaidTransaction,
  UpdateTransactionPayload,
} from "@/types";

// --- Dashboard / Plaid data (for RSC and client refetch) ---

export type DashboardData = {
  transactions: PlaidTransaction[];
  stats: {
    totalCount: number;
    totalSpending: number;
    averageAmount: number;
    largestAmount: number;
  };
  categories: CategoryStats[];
  accounts: PlaidAccount[];
  pagination: { total: number; limit: number; offset: number };
};

const iso = (d: Date | string | null | undefined): string | null =>
  d == null ? null : typeof d === "string" ? d : d.toISOString();

/**
 * Prisma account row → client shape. Callers must have selected through
 * ACCOUNT_PUBLIC_SELECT (no access token).
 */
function serializeAccount(a: any): PlaidAccount {
  return {
    ...a,
    createdAt: iso(a.createdAt)!,
    updatedAt: iso(a.updatedAt)!,
    item: a.item
      ? { ...a.item, lastSyncedAt: iso(a.item.lastSyncedAt) }
      : a.item,
  };
}

/**
 * Prisma transaction row → client shape. Calendar dates go out as
 * "YYYY-MM-DD" so the browser reads them as local days (a full UTC ISO
 * string rendered a day early west of UTC).
 */
function serializeTransaction(t: any): PlaidTransaction {
  const [converted] = convertPrismaTransactions([t]);
  return {
    ...converted,
    date: toDateOnly(converted.date),
    authorizedDate: converted.authorizedDate
      ? toDateOnly(converted.authorizedDate)
      : null,
    userEditedAt: iso(converted.userEditedAt),
    createdAt: iso(converted.createdAt)!,
    updatedAt: iso(converted.updatedAt)!,
    account: converted.account ? serializeAccount(converted.account) : undefined,
  } as PlaidTransaction;
}

export async function getAccounts(): Promise<
  PlaidAccount[] | { error: string }
> {
  try {
    await requireOwner();
    const accounts = await PlaidService.getAccounts();
    return accounts.map(serializeAccount);
  } catch (e) {
    console.error("getAccounts error:", e);
    return { error: e instanceof Error ? e.message : "Failed to get accounts" };
  }
}

export async function getCategories(
  filters: TransactionFilters = {},
): Promise<CategoryStats[] | { error: string }> {
  try {
    await requireOwner();
    return await PlaidService.getCategories(filters);
  } catch (e) {
    console.error("getCategories error:", e);
    return {
      error: e instanceof Error ? e.message : "Failed to get categories",
    };
  }
}

export async function getDashboardData(
  filters: TransactionFilters = {},
): Promise<DashboardData | { error: string }> {
  try {
    await requireOwner();
    const [transactionsData, categoriesData, accountsData] = await Promise.all([
      PlaidService.getTransactionsWithStats(filters),
      PlaidService.getCategories(filters),
      PlaidService.getAccounts(),
    ]);
    return {
      transactions: transactionsData.transactions.map(serializeTransaction),
      stats: transactionsData.stats,
      categories: categoriesData,
      accounts: accountsData.map(serializeAccount),
      pagination: {
        // Every row the list can page through — not the expense-only
        // stats.totalCount, which undercounted the pages.
        total: transactionsData.total,
        limit: filters.limit || 50,
        offset: filters.offset || 0,
      },
    };
  } catch (e) {
    console.error("getDashboardData error:", e);
    return {
      error: e instanceof Error ? e.message : "Failed to load dashboard data",
    };
  }
}

export async function updateTransactionAction(
  payload: UpdateTransactionPayload,
): Promise<PlaidTransaction | { error: string }> {
  try {
    await requireOwner();

    const { id, ...updates } = payload;
    const updated = await PlaidService.updateTransaction(id, updates);
    return serializeTransaction(updated);
  } catch (e) {
    console.error("updateTransactionAction error:", e);
    return {
      error: e instanceof Error ? e.message : "Failed to update transaction",
    };
  }
}

export async function deleteTransactionAction(
  id: string,
): Promise<{ success: boolean } | { error: string }> {
  try {
    await requireOwner();
    await PlaidService.deleteTransaction(id);
    return { success: true };
  } catch (e) {
    console.error("deleteTransactionAction error:", e);
    return {
      error: e instanceof Error ? e.message : "Failed to delete transaction",
    };
  }
}

// --- Budget actions ---

export async function getBudgets(
  filters?: BudgetFilters,
): Promise<Budget[] | { error: string }> {
  try {
    const userId = await requireOwner();
    return await BudgetService.getBudgets(userId, filters);
  } catch (e) {
    console.error("getBudgets error:", e);
    return { error: e instanceof Error ? e.message : "Failed to get budgets" };
  }
}

export async function getBudget(
  budgetId: string,
): Promise<Budget | null | { error: string }> {
  try {
    const userId = await requireOwner();
    return await BudgetService.getBudgetById(budgetId, userId);
  } catch (e) {
    console.error("getBudget error:", e);
    return { error: e instanceof Error ? e.message : "Failed to get budget" };
  }
}

export async function createBudget(
  budgetData: CreateBudgetRequest,
): Promise<Budget | { error: string }> {
  try {
    const userId = await requireOwner();
    const budget = await BudgetService.createBudget(userId, budgetData);
    try {
      await BudgetService.checkBudgetAlerts(userId, OWNER_EMAIL, OWNER_NAME);
    } catch {
      // ignore alert check failure
    }
    return budget;
  } catch (e) {
    console.error("createBudget error:", e);
    return {
      error: e instanceof Error ? e.message : "Failed to create budget",
    };
  }
}

export async function updateBudget(
  budgetId: string,
  updates: Partial<CreateBudgetRequest>,
): Promise<Budget | null | { error: string }> {
  try {
    const userId = await requireOwner();
    return await BudgetService.updateBudget(budgetId, userId, updates);
  } catch (e) {
    console.error("updateBudget error:", e);
    return {
      error: e instanceof Error ? e.message : "Failed to update budget",
    };
  }
}

export async function deleteBudget(
  budgetId: string,
): Promise<{ success: boolean } | { error: string }> {
  try {
    const userId = await requireOwner();
    await BudgetService.deleteBudgetAlerts(budgetId);
    const success = await BudgetService.deleteBudget(budgetId, userId);
    return { success };
  } catch (e) {
    console.error("deleteBudget error:", e);
    return {
      error: e instanceof Error ? e.message : "Failed to delete budget",
    };
  }
}

export async function getBudgetProgress(
  budgetId: string,
): Promise<BudgetProgress | null | { error: string }> {
  try {
    const userId = await requireOwner();
    return await BudgetService.calculateBudgetProgress(budgetId, userId);
  } catch (e) {
    console.error("getBudgetProgress error:", e);
    return {
      error: e instanceof Error ? e.message : "Failed to get budget progress",
    };
  }
}

export async function getAllBudgetProgress(): Promise<
  BudgetProgress[] | { error: string }
> {
  try {
    const userId = await requireOwner();
    return await BudgetService.getAllBudgetProgress(userId);
  } catch (e) {
    console.error("getAllBudgetProgress error:", e);
    return {
      error: e instanceof Error ? e.message : "Failed to get budget progress",
    };
  }
}

export async function getBudgetSummary(): Promise<
  BudgetSummary | { error: string }
> {
  try {
    const userId = await requireOwner();
    return await BudgetService.getBudgetSummary(userId);
  } catch (e) {
    console.error("getBudgetSummary error:", e);
    return {
      error: e instanceof Error ? e.message : "Failed to get budget summary",
    };
  }
}

export async function getBudgetAlerts(): Promise<
  BudgetAlert[] | { error: string }
> {
  try {
    const userId = await requireOwner();
    return await BudgetService.getUnreadAlerts(userId);
  } catch (e) {
    console.error("getBudgetAlerts error:", e);
    return { error: e instanceof Error ? e.message : "Failed to get alerts" };
  }
}

export async function markAlertAsRead(
  alertId: string,
): Promise<{ success: boolean } | { error: string }> {
  try {
    const userId = await requireOwner();
    const success = await BudgetService.markAlertAsRead(alertId, userId);
    return { success };
  } catch (e) {
    console.error("markAlertAsRead error:", e);
    return {
      error: e instanceof Error ? e.message : "Failed to mark alert as read",
    };
  }
}

export async function checkBudgetAlerts(): Promise<
  | { success: boolean; alerts: BudgetAlert[]; message: string }
  | { error: string }
> {
  try {
    const userId = await requireOwner();
    const alerts = await BudgetService.checkBudgetAlerts(
      userId,
      OWNER_EMAIL,
      OWNER_NAME,
    );
    return { success: true, alerts, message: "Alerts checked" };
  } catch (e) {
    console.error("checkBudgetAlerts error:", e);
    return { error: e instanceof Error ? e.message : "Failed to check alerts" };
  }
}

export async function resendAlertEmail(
  alertId: string,
): Promise<{ success: boolean; message: string } | { error: string }> {
  try {
    const userId = await requireOwner();
    const success = await BudgetService.resendAlertEmail(
      alertId,
      userId,
      OWNER_EMAIL,
      OWNER_NAME,
    );
    return { success, message: success ? "Email sent" : "Failed to send" };
  } catch (e) {
    console.error("resendAlertEmail error:", e);
    return { error: e instanceof Error ? e.message : "Failed to resend email" };
  }
}

export async function sendWeeklySummary(): Promise<
  { success: boolean; message: string } | { error: string }
> {
  try {
    const userId = await requireOwner();
    await BudgetService.sendWeeklySummary(userId, OWNER_EMAIL, OWNER_NAME);
    return { success: true, message: "Summary sent" };
  } catch (e) {
    console.error("sendWeeklySummary error:", e);
    return { error: e instanceof Error ? e.message : "Failed to send summary" };
  }
}

export async function updateAccountColor(
  accountId: string,
  color: string,
): Promise<{ success: boolean } | { error: string }> {
  try {
    await requireOwner();
    await PlaidService.updateAccountColor(accountId, color);
    return { success: true };
  } catch (e) {
    console.error("updateAccountColor error:", e);
    return { error: e instanceof Error ? e.message : "Failed to update color" };
  }
}
