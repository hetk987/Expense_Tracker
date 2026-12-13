/** Connection health of a Plaid Item (one bank login). */
export type PlaidItemStatus = "OK" | "LOGIN_REQUIRED" | "ERROR";

export interface PlaidItemInfo {
  id: string;
  institutionName: string | null;
  status: PlaidItemStatus | string;
  errorCode: string | null;
  lastSyncedAt: string | null;
}

export interface PlaidAccount {
  id: string;
  plaidAccountId: string;
  name: string;
  /** Institution's product name, e.g. "Sapphire Preferred". */
  officialName?: string | null;
  mask?: string | null;
  type: string;
  subtype?: string | null;
  institutionId: string;
  color?: string | null;
  createdAt: string;
  updatedAt: string;
  /** Present on getAccounts results; not on accounts nested in transactions. */
  item?: PlaidItemInfo | null;
}

export interface PlaidTransaction {
  id: string;
  plaidTransactionId: string;
  accountId: string;
  /** Plaid sign convention: positive = money out (a charge). */
  amount: number;
  currency: string;
  /** Posted calendar date, "YYYY-MM-DD". */
  date: string;
  name: string;
  merchantName?: string | null;
  /** Editable display category (initially Plaid's PFC primary). */
  category: string;
  categoryIcon?: string | null;
  pending: boolean;
  paymentChannel?: string | null;
  transactionType?: string | null;

  // Raw Plaid enrichment (read-only)
  merchantCategoryCode?: string | null;
  merchantEntityId?: string | null;
  website?: string | null;
  counterparties?: unknown;
  pfcPrimary?: string | null;
  pfcDetailed?: string | null;
  pfcConfidence?: string | null;
  /** Purchase calendar date, "YYYY-MM-DD". */
  authorizedDate?: string | null;
  storeNumber?: string | null;
  city?: string | null;
  region?: string | null;
  pendingTransactionId?: string | null;
  userEditedAt?: string | null;

  createdAt: string;
  updatedAt: string;
  account?: PlaidAccount;
}

// Payload used for updating an existing transaction from the UI.
// Uses primitive types compatible with the PlaidTransaction interface.
export interface UpdateTransactionPayload {
  id: string;
  amount?: number;
  name?: string;
  merchantName?: string;
  category?: string;
  date?: string;
  pending?: boolean;
  paymentChannel?: string;
  transactionType?: string;
}

export interface LinkTokenResponse {
  link_token: string;
}

export interface ExchangeTokenRequest {
  public_token: string;
}

export interface ExchangeTokenResponse {
  accounts: Pick<PlaidAccount, "id" | "name" | "type" | "subtype" | "mask">[];
  duplicateAccounts?: Pick<
    PlaidAccount,
    "id" | "name" | "type" | "subtype" | "mask"
  >[];
}

export interface ItemSyncResult {
  itemId: string;
  institutionName: string | null;
  ok: boolean;
  error?: string;
  added: number;
  modified: number;
  removed: number;
  stalePendingDeleted: number;
  postedNotReturned: number;
}

export interface SyncSummary {
  ok: boolean;
  items: ItemSyncResult[];
}

export interface TransactionFilters {
  accountId?: string;
  accountIds?: string[];
  startDate?: string;
  endDate?: string;
  limit?: number;
  offset?: number;
  category?: string;
  search?: string;
  status?: string;
  sortBy?: "date" | "amount" | "name";
  sortOrder?: "asc" | "desc";
}

export interface CategoryData {
  category: string;
  amount: number;
  count: number;
  percentage: number;
}

export interface TimeSeriesData {
  date: string;
  amount: number;
  count: number;
}

export interface ChartData {
  labels: string[];
  datasets: {
    label: string;
    data: number[];
    backgroundColor?: string[];
    borderColor?: string;
    borderWidth?: number;
  }[];
}

export interface CategoryStats {
  category: string;
  count: number;
  totalAmount: number;
  averageAmount: number;
}

// Budget-related interfaces
export interface Budget {
  id: string;
  userId: string;
  name: string;
  budgetType: "CATEGORY" | "MERCHANT" | "ACCOUNT" | "TOTAL";
  targetValue?: string;
  merchantName?: string;
  accountId?: string;
  amount: number;
  period: "MONTHLY" | "WEEKLY" | "YEARLY" | "CUSTOM";
  startDate: string;
  endDate?: string;
  isActive: boolean;
  alertThreshold: number;
  createdAt: string;
  updatedAt: string;
  account?: PlaidAccount;
  alerts?: BudgetAlert[];
}

export interface BudgetAlert {
  id: string;
  budgetId: string;
  alertType: "WARNING" | "EXCEEDED" | "APPROACHING";
  triggeredAt: string;
  amount: number;
  percentage: number;
  isRead: boolean;
  budget?: Budget;
}

export interface BudgetProgress {
  budget: Budget;
  spent: number;
  remaining: number;
  percentage: number;
  daysRemaining: number;
  isOverBudget: boolean;
  projectedSpend: number;
  transactions: PlaidTransaction[];
}

export interface BudgetFilters {
  budgetType?: string;
  period?: string;
  isActive?: boolean;
  accountId?: string;
}

export interface CreateBudgetRequest {
  name: string;
  budgetType: "CATEGORY" | "MERCHANT" | "ACCOUNT" | "TOTAL";
  targetValue?: string;
  merchantName?: string;
  accountId?: string;
  amount: number;
  period: "MONTHLY" | "WEEKLY" | "YEARLY" | "CUSTOM";
  startDate: string;
  endDate?: string;
  alertThreshold?: number;
}

export interface BudgetSummary {
  totalBudgets: number;
  activeBudgets: number;
  exceededBudgets: number;
  totalBudgetAmount: number;
  totalSpent: number;
  averageAdherence: number;
}

// Enhanced Analytics interfaces
export interface MonthlySpendingData {
  month: string;
  currentYear: number;
  previousYear: number;
  budgetAmount?: number;
  category?: string;
}

export interface DailySpendingData {
  date: string;
  amount: number;
  transactionCount: number;
}

export interface MerchantSpendingData {
  merchantName: string;
  totalAmount: number;
  transactionCount: number;
  averageAmount: number;
  trend: "up" | "down" | "stable";
  category: string;
}

export interface SpendingTrend {
  period: string;
  amount: number;
  change: number;
  changePercentage: number;
}

export interface FinancialHealthScore {
  score: number;
  budgetAdherence: number;
  savingsRate: number;
  spendingConsistency: number;
  recommendations: string[];
}
