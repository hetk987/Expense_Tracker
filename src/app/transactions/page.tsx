"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardToolbar,
} from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import CategoryDonutChart from "@/components/charts/CategoryDonutChart";
import CategoryBarChart from "@/components/charts/CategoryBarChart";
import ChartErrorBoundary from "@/components/charts/ChartErrorBoundary";
import {
  ChartLoadingSpinner,
  ChartErrorFallback,
} from "@/components/charts/ChartPlaceholder";
import {
  CreditCard,
  Filter,
  Search,
  DollarSign,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  BarChart3,
  PieChart,
  TrendingUp,
  X,
  AlertTriangle,
  Activity,
} from "lucide-react";
import {
  getDashboardData,
  updateTransactionAction,
  deleteTransactionAction,
} from "@/app/actions";
import { plaidApi, describeSyncFailures } from "@/lib/api";
import ConfirmationModal from "@/components/ui/confirmation-modal";
import {
  PlaidTransaction,
  PlaidAccount,
  TransactionFilters,
  CategoryStats,
  UpdateTransactionPayload,
} from "@/types";
import {
  ANALYTICS_TRANSACTION_LIMIT,
  formatCurrency,
  formatDate,
  getCurrentYearRange,
  getInitialFilters,
  toDateString,
} from "@/lib/utils";
import {
  processCategoryData,
  processTimeSeriesData,
  calculateCreditCardMetrics,
  processAccountData,
} from "@/lib/chartUtils";
import { getAccountColor } from "@/lib/accountColors";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import AuthWrapper from "@/components/AuthWrapper";
import PageHeader from "@/components/ui/page-header";
import {
  TransactionSkeleton,
  TransactionsPageSkeleton,
} from "@/components/ui/skeleton";
import EmptyState from "@/components/ui/empty-state";
import { useDebounce } from "@/hooks/useDebounce";
import SpendingBarChart from "@/components/charts/SpendingBarChart";
import TransactionList from "@/components/transactions/TransactionList";

export default function TransactionsPage() {
  // Core data state
  const [transactions, setTransactions] = useState<PlaidTransaction[]>([]);
  const [allTransactions, setAllTransactions] = useState<PlaidTransaction[]>(
    [],
  );
  const [accounts, setAccounts] = useState<PlaidAccount[]>([]);
  const [availableCategories, setAvailableCategories] = useState<
    CategoryStats[]
  >([]);

  // Loading and error states
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // UI state
  const [activeTab, setActiveTab] = useState("transactions");
  const [chartView, setChartView] = useState<"pie" | "bar" | "line">("pie");
  const [searchTerm, setSearchTerm] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [chartLoading, setChartLoading] = useState(false);
  const [earliestTransactionDate, setEarliestTransactionDate] = useState<
    string | null
  >(null);

  // Unified filter state
  const [filters, setFilters] = useState<TransactionFilters>(getInitialFilters);

  // Pending filter state for changes that haven't been applied yet
  const [pendingFilters, setPendingFilters] =
    useState<TransactionFilters>(getInitialFilters);

  // Pagination state
  const [pagination, setPagination] = useState({
    total: 0,
    limit: 50,
    offset: 0,
  });

  // Transaction stats state
  const [transactionStats, setTransactionStats] = useState<{
    totalCount: number;
    totalSpending: number;
    averageAmount: number;
    largestAmount: number;
  }>({
    totalCount: 0,
    totalSpending: 0,
    averageAmount: 0,
    largestAmount: 0,
  });

  // Edit modal state
  const [editingTransaction, setEditingTransaction] =
    useState<PlaidTransaction | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  // Debounced search term
  const debouncedSearchTerm = useDebounce(searchTerm, 300);

  const pageSize = filters.limit || 50;

  // Memoized computed values
  const currentPage = useMemo(
    () => Math.floor((filters.offset || 0) / pageSize) + 1,
    [filters.offset, pageSize],
  );

  const totalPages = useMemo(
    () => Math.ceil(pagination.total / pageSize),
    [pagination.total, pageSize],
  );

  // Memoized chart data with error handling
  const chartData = useMemo(() => {
    try {
      const processedData = {
        creditCardMetrics: calculateCreditCardMetrics(allTransactions),
        categoryData: processCategoryData(allTransactions),
        accountData: processAccountData(allTransactions, accounts),
        timeSeriesData: processTimeSeriesData(
          allTransactions,
          filters.startDate || getCurrentYearRange().startDate,
          filters.endDate || getCurrentYearRange().endDate,
        ),
      };

      // Debug logging
      // console.log("Chart data processed:", {
      // allTransactionsCount: allTransactions.length,
      // paginatedTransactionsCount: transactions.length,
      // categoryDataCount: processedData.categoryData.length,
      // timeSeriesDataCount: processedData.timeSeriesData.length,
      // creditCardMetrics: processedData.creditCardMetrics,
      // });

      return processedData;
    } catch (error) {
      console.error("Error processing chart data:", error);
      return {
        creditCardMetrics: {
          totalSpending: 0,
          averageTransaction: 0,
          largestTransaction: 0,
          transactionCount: 0,
        },
        categoryData: [],
        accountData: [],
        timeSeriesData: [],
      };
    }
  }, [allTransactions, accounts, filters.startDate, filters.endDate]);

  // Memoized category options
  const categoryOptions = useMemo(() => {
    const uniqueCategories = new Set<string>();
    availableCategories.forEach((cat) => uniqueCategories.add(cat.category));
    chartData.categoryData.forEach((cat) => uniqueCategories.add(cat.category));
    return Array.from(uniqueCategories).sort();
  }, [availableCategories, chartData.categoryData]);

  /**
   * What is currently narrowing the list. Collapsing the filter panel must not
   * hide what is applied, so these render as chips beneath the toolbar and the
   * count rides on the Filters button.
   */
  const activeFilterChips = useMemo(() => {
    const chips: { key: string; label: string; color?: string }[] = [];
    if (filters.search)
      chips.push({ key: "search", label: `\u201c${filters.search}\u201d` });
    if (filters.startDate)
      chips.push({
        key: "from",
        label: `From ${formatDate(filters.startDate)}`,
      });
    if (filters.endDate)
      chips.push({ key: "to", label: `To ${formatDate(filters.endDate)}` });
    if (filters.category)
      chips.push({ key: "category", label: filters.category });
    if (filters.status && filters.status !== "all")
      chips.push({ key: "status", label: filters.status });
    filters.accountIds?.forEach((id) => {
      const account = accounts.find((a) => a.id === id);
      if (!account) return;
      chips.push({
        key: `account-${id}`,
        label: `${account.name}${account.mask ? ` \u2022\u2022\u2022\u2022${account.mask}` : ""}`,
        color: getAccountColor(account),
      });
    });
    return chips;
  }, [filters, accounts]);

  // Update filters and pending filters when search term changes
  useEffect(() => {
    const search = debouncedSearchTerm.trim() || undefined;

    setPendingFilters((prev) => ({
      ...prev,
      search,
      offset: 0,
    }));

    setFilters((prev) => ({
      ...prev,
      search,
      offset: 0,
    }));
  }, [debouncedSearchTerm]);

  // Load paginated data when filters change
  useEffect(() => {
    loadData();
  }, [filters]);

  // Initialize earliest transaction date on component mount
  useEffect(() => {
    const initializeEarliestDate = async () => {
      const earliestDate = await getEarliestTransactionDate();

      // Update filters with the earliest date if we got one and it's different
      setFilters((prev) => {
        if (prev.startDate !== earliestDate) {
          const updatedFilters = {
            ...prev,
            startDate: earliestDate,
            offset: 0, // Reset pagination when changing date range
          };
          // Also update pending filters to keep them in sync
          setPendingFilters(updatedFilters);
          return updatedFilters;
        }
        return prev;
      });
    };

    initializeEarliestDate();
  }, []); // Only run once on mount

  // Get earliest transaction date
  const getEarliestTransactionDate = useCallback(async () => {
    try {
      const now = new Date();
      const today = new Date(
        Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()),
      );

      // Create minimal filters to find the earliest transaction
      const earlyFilters: TransactionFilters = {
        startDate: "2020-01-01", // Start from a very early date
        endDate: toDateString(today),
        limit: 1,
        offset: 0,
        sortBy: "date" as const,
        sortOrder: "asc" as const, // Ascending to get the earliest
      };

      const result = await getDashboardData(earlyFilters);
      const dashboardData = result && !("error" in result) ? result : null;

      if (
        dashboardData?.transactions &&
        dashboardData.transactions.length > 0
      ) {
        const earliestDate = dashboardData.transactions[0].date;
        setEarliestTransactionDate(earliestDate);
        return earliestDate;
      }

      // Fallback to current year start if no transactions found
      return getCurrentYearRange().startDate;
    } catch (error) {
      console.error("Error getting earliest transaction date:", error);
      // Fallback to current year start on error
      return getCurrentYearRange().startDate;
    }
  }, []);

  // Load all transactions for analytics (no pagination)
  const loadAllTransactions = useCallback(async () => {
    try {
      // Create filters for all transactions (no limit/offset)
      const allTransactionsFilters: TransactionFilters = {
        ...filters,
        // The server's default page size would silently truncate analytics.
        limit: ANALYTICS_TRANSACTION_LIMIT,
        offset: 0,
      };

      const result = await getDashboardData(allTransactionsFilters);
      const allData = result && !("error" in result) ? result : null;
      if (allData) setAllTransactions(allData.transactions);
    } catch (error) {
      console.error("Error loading all transactions for analytics:", error);
      // Fallback to using paginated transactions if all transactions fail
      setAllTransactions(transactions);
    }
  }, [filters, transactions]);

  // Load full transaction list only when Analytics tab is active (avoids double fetch when only viewing list)
  useEffect(() => {
    if (activeTab === "analytics") {
      loadAllTransactions();
    }
  }, [activeTab, filters, loadAllTransactions]);

  // Optimized data loading for transactions list (paginated)
  const loadData = useCallback(async () => {
    try {
      setError(null);
      setLoading(true);
      setChartLoading(true);

      // Load paginated transactions for the list
      const result = await getDashboardData(filters);
      const dashboardData = result && !("error" in result) ? result : null;
      if (!dashboardData) {
        setError("Failed to load transactions");
        return;
      }
      setTransactions(dashboardData.transactions);
      setTransactionStats(dashboardData.stats);
      setAvailableCategories(dashboardData.categories);
      setAccounts(dashboardData.accounts);
      setPagination(dashboardData.pagination);
    } catch (error) {
      console.error("Error loading dashboard data:", error);
      setError(
        error instanceof Error ? error.message : "Failed to load transactions",
      );
    } finally {
      setLoading(false);
      setChartLoading(false);
    }
  }, [filters]);

  // Optimized sync function
  const handleSyncTransactions = useCallback(async () => {
    try {
      setError(null);
      setSyncing(true);
      setChartLoading(true);
      const summary = await plaidApi.syncTransactions();
      await loadData();
      const failure = describeSyncFailures(summary);
      if (failure) setError(failure);
    } catch (error) {
      console.error("Error syncing transactions:", error);
      setError(
        error instanceof Error ? error.message : "Failed to sync transactions",
      );
    } finally {
      setSyncing(false);
      setChartLoading(false);
    }
  }, [loadData]);

  // Pending filter change handler (dates, category, status, limit, etc.)
  const handlePendingFilterChange = useCallback(
    (key: keyof TransactionFilters, value: string | number) => {
      setPendingFilters((prev) => ({
        ...prev,
        [key]: value,
        offset: 0,
      }));
    },
    [],
  );

  const togglePendingAccountId = useCallback((accountId: string) => {
    setPendingFilters((prev) => {
      const current = prev.accountIds || [];
      const exists = current.includes(accountId);
      const next = exists
        ? current.filter((id) => id !== accountId)
        : [...current, accountId];

      return {
        ...prev,
        accountIds: next.length > 0 ? next : undefined,
        offset: 0,
      };
    });
  }, []);

  const clearPendingAccountIds = useCallback(() => {
    setPendingFilters((prev) => ({
      ...prev,
      accountIds: undefined,
      offset: 0,
    }));
  }, []);

  // Pagination handler
  const handlePageChange = useCallback((newOffset: number) => {
    setFilters((prev) => ({
      ...prev,
      offset: newOffset,
    }));
  }, []);

  // Clear all filters and reset to earliest transaction date
  const clearFilters = useCallback(() => {
    const resetFilters = {
      ...getInitialFilters(
        earliestTransactionDate || getCurrentYearRange().startDate,
      ),
      accountId: undefined,
      accountIds: undefined,
    };
    setFilters(resetFilters);
    setPendingFilters(resetFilters);
    setSearchTerm("");
  }, [earliestTransactionDate]);

  // Apply pending filters
  const applyFilters = useCallback(() => {
    setFilters(pendingFilters);
  }, [pendingFilters]);

  const handleOpenEditModal = useCallback((transaction: PlaidTransaction) => {
    setEditingTransaction(transaction);
    setEditError(null);
    setIsEditModalOpen(true);
  }, []);

  const handleCloseEditModal = useCallback(() => {
    if (isSavingEdit || isDeleting) return;
    setIsEditModalOpen(false);
    setEditingTransaction(null);
    setEditError(null);
  }, [isSavingEdit, isDeleting]);

  const handleSaveTransaction = useCallback(
    async (updates: Partial<UpdateTransactionPayload>) => {
      if (!editingTransaction) return;
      try {
        setIsSavingEdit(true);
        setEditError(null);

        const payload: UpdateTransactionPayload = {
          id: editingTransaction.id,
          ...updates,
        };

        const result = await updateTransactionAction(payload);
        if ("error" in result) {
          setEditError(result.error);
          return;
        }

        const updated = result as PlaidTransaction;

        setTransactions((prev) =>
          prev.map((t) => (t.id === updated.id ? updated : t)),
        );

        setAllTransactions((prev) =>
          prev.length > 0
            ? prev.map((t) => (t.id === updated.id ? updated : t))
            : prev,
        );

        handleCloseEditModal();
      } catch (error) {
        console.error("Error saving transaction:", error);
        setEditError(
          error instanceof Error ? error.message : "Failed to save transaction",
        );
      } finally {
        setIsSavingEdit(false);
      }
    },
    [editingTransaction, handleCloseEditModal],
  );

  const handleDeleteTransaction = useCallback(async () => {
    if (!editingTransaction) return;
    try {
      setIsDeleting(true);
      setEditError(null);

      const result = await deleteTransactionAction(editingTransaction.id);
      if ("error" in result) {
        setEditError(result.error);
        return;
      }

      setTransactions((prev) =>
        prev.filter((t) => t.id !== editingTransaction.id),
      );
      setAllTransactions((prev) =>
        prev.length > 0
          ? prev.filter((t) => t.id !== editingTransaction.id)
          : prev,
      );

      handleCloseEditModal();
    } catch (error) {
      console.error("Error deleting transaction:", error);
      setEditError(
        error instanceof Error ? error.message : "Failed to delete transaction",
      );
    } finally {
      setIsDeleting(false);
    }
  }, [editingTransaction, handleCloseEditModal]);

  if (loading) {
    return (
      <AuthWrapper>
        <div>
          <PageHeader
            title="Transactions"
            description="Manage and analyze your spending"
          />
          <div className="mx-auto w-full max-w-6xl px-5 sm:px-8 pb-20">
            <TransactionsPageSkeleton />
          </div>
        </div>
      </AuthWrapper>
    );
  }

  return (
    <AuthWrapper>
      <div>
        <PageHeader
          title="Transactions"
          description="Manage and analyze your spending"
          actions={
            <>
              <Button
                onClick={handleSyncTransactions}
                disabled={syncing}
                size="lg"
                className="gap-2"
              >
                <RefreshCw
                  className={`h-5 w-5 ${syncing ? "animate-spin" : ""}`}
                />
                {syncing ? "Syncing..." : "Sync"}
              </Button>
            </>
          }
        />

        <div className="mx-auto w-full max-w-6xl px-5 sm:px-8 pb-20">
          {/* Enhanced Stats Cards */}
          <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
            {[
              {
                label: "Transactions",
                value: transactionStats.totalCount,
                caption: "In range",
                icon: CreditCard,
              },
              {
                label: "Total spent",
                value: formatCurrency(transactionStats.totalSpending),
                caption: "In range",
                icon: DollarSign,
                tone: "negative" as const,
              },
              {
                label: "Average",
                value: formatCurrency(transactionStats.averageAmount),
                caption: "Per transaction",
                icon: TrendingUp,
              },
              {
                label: "Largest",
                value: formatCurrency(transactionStats.largestAmount),
                caption: "Single charge",
                icon: Activity,
              },
            ].map((stat) => (
              <StatCard key={stat.label} {...stat} />
            ))}
          </div>

          {/* Toolbar. This was a full Card with its own heading, description
              and permanently-expanded control grid — roughly 200px of chrome
              above the first transaction. */}
          <div className="mb-5 space-y-3">
            <div className="flex items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
                <Input
                  placeholder="Search transactions, merchants, or categories..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9 pr-9"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm("")}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-ink-subtle transition-colors hover:bg-surface-sunken hover:text-ink"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <Button
                variant="outline"
                onClick={() => setShowFilters(!showFilters)}
                aria-expanded={showFilters}
                className="shrink-0 gap-2"
              >
                <Filter className="h-4 w-4" />
                Filters
                {activeFilterChips.length > 0 && (
                  <span className="tabular rounded-full bg-primary-tint px-1.5 text-[11px] font-medium text-primary-ink">
                    {activeFilterChips.length}
                  </span>
                )}
              </Button>
            </div>

            {showFilters && (
              <Card className="space-y-4 p-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="space-y-1">
                    <label className="eyebrow">From</label>
                    <Input
                      type="date"
                      value={pendingFilters.startDate?.split("T")[0] || ""}
                      onChange={(e) =>
                        handlePendingFilterChange("startDate", e.target.value)
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="eyebrow">To</label>
                    <Input
                      type="date"
                      value={pendingFilters.endDate?.split("T")[0] || ""}
                      onChange={(e) =>
                        handlePendingFilterChange("endDate", e.target.value)
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="eyebrow">Category</label>
                    <Select
                      value={pendingFilters.category || "all"}
                      onValueChange={(value) =>
                        handlePendingFilterChange(
                          "category",
                          value === "all" ? "" : value,
                        )
                      }
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Category" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All categories</SelectItem>
                        {categoryOptions.map((category) => (
                          <SelectItem key={category} value={category}>
                            {category}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <label className="eyebrow">Status</label>
                    <Select
                      value={pendingFilters.status || "all"}
                      onValueChange={(value) =>
                        handlePendingFilterChange("status", value)
                      }
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Status" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All status</SelectItem>
                        <SelectItem value="completed">Completed</SelectItem>
                        <SelectItem value="pending">Pending</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {accounts.length > 0 && (
                  <div className="space-y-2">
                    <p className="eyebrow">Cards</p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant={
                          !pendingFilters.accountIds ||
                          pendingFilters.accountIds.length === 0
                            ? "default"
                            : "outline"
                        }
                        size="sm"
                        className="rounded-full px-3 text-xs"
                        onClick={clearPendingAccountIds}
                      >
                        All cards
                      </Button>
                      {accounts.map((account) => {
                        const selected =
                          pendingFilters.accountIds?.includes(account.id) ??
                          false;
                        return (
                          <Button
                            key={account.id}
                            type="button"
                            variant={selected ? "default" : "outline"}
                            size="sm"
                            className="rounded-full px-3 text-xs"
                            onClick={() => togglePendingAccountId(account.id)}
                          >
                            <span
                              className="mr-1.5 inline-block h-2 w-2 rounded-full"
                              style={{
                                backgroundColor: getAccountColor(account),
                              }}
                            />
                            {account.name}
                            {account.mask
                              ? ` \u2022\u2022\u2022\u2022${account.mask}`
                              : ""}
                          </Button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2 border-t border-border pt-3">
                  <Button variant="ghost" size="sm" onClick={clearFilters}>
                    Reset
                  </Button>
                  <Button size="sm" onClick={applyFilters}>
                    Apply filters
                  </Button>
                </div>
              </Card>
            )}

            {activeFilterChips.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {activeFilterChips.map((chip) => (
                  <Badge key={chip.key} variant="secondary">
                    {chip.color && (
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: chip.color }}
                      />
                    )}
                    {chip.label}
                  </Badge>
                ))}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearFilters}
                  className="h-6 px-2 text-xs"
                >
                  Clear all
                </Button>
              </div>
            )}
          </div>

          {/* Tabbed Interface */}
          <Tabs
            value={activeTab}
            onValueChange={setActiveTab}
            className="w-full"
          >
            <TabsList className="mb-5 grid w-full grid-cols-2">
              <TabsTrigger value="transactions">
                <CreditCard className="h-4 w-4" />
                Transactions
              </TabsTrigger>
              <TabsTrigger value="analytics">
                <BarChart3 className="h-4 w-4" />
                Analytics
              </TabsTrigger>
            </TabsList>

            {/* Transactions Tab */}
            <TabsContent value="transactions" className="space-y-6">
              <Card>
                <CardHeader
                  action={
                    <Select
                      value={String(filters.limit)}
                      onValueChange={(value) => {
                        const limit = parseInt(value);
                        setFilters((prev) => ({ ...prev, limit, offset: 0 }));
                        setPendingFilters((prev) => ({
                          ...prev,
                          limit,
                          offset: 0,
                        }));
                      }}
                    >
                      <SelectTrigger className="w-32">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="25">25 per page</SelectItem>
                        <SelectItem value="50">50 per page</SelectItem>
                        <SelectItem value="100">100 per page</SelectItem>
                      </SelectContent>
                    </Select>
                  }
                >
                  <CardTitle>Transaction history</CardTitle>
                  <CardDescription>
                    {transactions.length} of {pagination.total} transactions
                  </CardDescription>
                </CardHeader>

                {loading ? (
                  <CardContent>
                    <TransactionSkeleton />
                  </CardContent>
                ) : transactions.length === 0 ? (
                  <CardContent>
                    <EmptyState
                      icon={CreditCard}
                      title="No transactions found"
                      description={
                        searchTerm || filters.category || filters.startDate
                          ? "Try adjusting your search or filters to find what you're looking for."
                          : "Sync your accounts to get started with transaction tracking."
                      }
                      action={{
                        label: "Sync Transactions",
                        onClick: handleSyncTransactions,
                      }}
                      secondaryAction={{
                        label: "Clear Filters",
                        onClick: clearFilters,
                      }}
                    />
                  </CardContent>
                ) : (
                  <TransactionList
                    className="pb-1.5"
                    transactions={transactions}
                    onSelect={handleOpenEditModal}
                  />
                )}

                {pagination.total > pageSize && (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-6 py-4">
                    <div className="text-sm text-ink-subtle">
                      Showing {(currentPage - 1) * pageSize + 1} to{" "}
                      {Math.min(currentPage * pageSize, pagination.total)} of{" "}
                      {pagination.total}
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          handlePageChange(
                            Math.max(0, (filters.offset || 0) - pageSize),
                          )
                        }
                        disabled={(filters.offset || 0) === 0}
                        className="gap-2"
                      >
                        <ChevronLeft className="h-4 w-4" />
                        Previous
                      </Button>
                      <span className="px-3 text-sm text-ink-muted">
                        Page {currentPage} of {totalPages}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          handlePageChange((filters.offset || 0) + pageSize)
                        }
                        disabled={
                          (filters.offset || 0) + pageSize >= pagination.total
                        }
                        className="gap-2"
                      >
                        Next
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                )}
              </Card>
            </TabsContent>

            {/* Analytics Tab */}
            <TabsContent value="analytics" className="space-y-6">
              <ChartErrorBoundary
                fallback={
                  <Card className="p-6">
                    <div className="text-center py-8">
                      <div className="w-16 h-16 mx-auto mb-4 bg-negative-tint rounded-full flex items-center justify-center">
                        <AlertTriangle className="h-8 w-8 text-negative" />
                      </div>
                      <p className="text-ink-muted mb-2 font-medium">
                        Analytics failed to load
                      </p>
                      <p className="text-sm text-ink-subtle mb-4">
                        There was an issue loading the analytics section
                      </p>
                      <Button
                        onClick={() => window.location.reload()}
                        variant="outline"
                        size="sm"
                      >
                        Refresh Page
                      </Button>
                    </div>
                  </Card>
                }
              >
                {/* Trend runs full width: it is a time axis, and halving its
                    width halved the number of buckets that could be read. */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Spending trends</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="h-60">
                      {chartLoading ? (
                        <ChartLoadingSpinner />
                      ) : (
                        <ChartErrorBoundary fallback={<ChartErrorFallback />}>
                          <SpendingBarChart data={chartData.timeSeriesData} />
                        </ChartErrorBoundary>
                      )}
                    </div>
                  </CardContent>
                </Card>

                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  <Card>
                    <CardHeader
                      action={
                        <CardToolbar>
                          <Button
                            variant={chartView === "pie" ? "default" : "ghost"}
                            size="sm"
                            onClick={() => setChartView("pie")}
                            aria-label="Donut view"
                            aria-pressed={chartView === "pie"}
                          >
                            <PieChart className="h-4 w-4" />
                          </Button>
                          <Button
                            variant={chartView === "bar" ? "default" : "ghost"}
                            size="sm"
                            onClick={() => setChartView("bar")}
                            aria-label="Bar view"
                            aria-pressed={chartView === "bar"}
                          >
                            <BarChart3 className="h-4 w-4" />
                          </Button>
                        </CardToolbar>
                      }
                    >
                      <CardTitle className="text-lg">Top categories</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="h-60">
                        {chartLoading ? (
                          <ChartLoadingSpinner />
                        ) : (
                          <ChartErrorBoundary fallback={<ChartErrorFallback />}>
                            {chartView === "pie" ? (
                              <CategoryDonutChart
                                data={chartData.categoryData}
                                totalLabel="spent"
                              />
                            ) : (
                              <CategoryBarChart data={chartData.categoryData} />
                            )}
                          </ChartErrorBoundary>
                        )}
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle className="text-lg">
                        Spending by card
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="h-60">
                        {chartLoading ? (
                          <ChartLoadingSpinner />
                        ) : (
                          <ChartErrorBoundary fallback={<ChartErrorFallback />}>
                            <CategoryDonutChart
                              totalLabel="spent"
                              data={chartData.accountData.map((item) => ({
                                category: item.accountName,
                                amount: item.amount,
                                count: item.count,
                                percentage: item.percentage,
                              }))}
                              colors={chartData.accountData.map((item) =>
                                getAccountColor(
                                  accounts.find((a) => a.id === item.accountId),
                                ),
                              )}
                            />
                          </ChartErrorBoundary>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </ChartErrorBoundary>
            </TabsContent>
          </Tabs>

          {editingTransaction && isEditModalOpen && (
            <div className="fixed inset-0 z-40 flex items-center justify-center">
              <div
                className="fixed inset-0 bg-ink/40"
                onClick={handleCloseEditModal}
              />
              <div className="relative z-50 w-full max-w-lg mx-4 rounded-2xl bg-surface text-ink shadow-2xl border border-border">
                <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-surface-sunken rounded-t-2xl">
                  <div>
                    <h3 className="font-display text-lg text-ink">
                      Edit transaction
                    </h3>
                    <p className="text-xs text-ink-subtle mt-1">
                      Adjust details locally. Changes do not affect your bank or
                      Plaid.
                    </p>
                  </div>
                  <button
                    onClick={handleCloseEditModal}
                    className="text-ink-subtle hover:text-ink-muted"
                    disabled={isSavingEdit || isDeleting}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="px-6 py-4 space-y-4 max-h-[70vh] overflow-y-auto">
                  <div className="text-xs text-ink-muted">
                    <div className="font-medium text-ink">
                      {editingTransaction.account?.name}
                      {editingTransaction.account?.mask
                        ? ` ••••${editingTransaction.account.mask}`
                        : ""}
                    </div>
                    <div className="mt-1">
                      Transaction ID:{" "}
                      <span className="font-mono text-[11px] break-all">
                        {editingTransaction.id}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-ink-muted">
                        Name
                      </label>
                      <Input
                        defaultValue={editingTransaction.name}
                        onChange={(e) =>
                          setEditingTransaction(
                            (prev) =>
                              prev && {
                                ...prev,
                                name: e.target.value,
                              },
                          )
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-ink-muted">
                        Merchant
                      </label>
                      <Input
                        defaultValue={editingTransaction.merchantName || ""}
                        onChange={(e) =>
                          setEditingTransaction(
                            (prev) =>
                              prev && {
                                ...prev,
                                merchantName: e.target.value,
                              },
                          )
                        }
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-ink-muted">
                        Amount
                      </label>
                      <Input
                        type="number"
                        step="0.01"
                        defaultValue={Math.abs(
                          editingTransaction.amount,
                        ).toString()}
                        onChange={(e) => {
                          const value = parseFloat(e.target.value);
                          if (Number.isNaN(value)) return;
                          const sign = editingTransaction.amount >= 0 ? 1 : -1;
                          setEditingTransaction(
                            (prev) =>
                              prev && {
                                ...prev,
                                amount: sign * value,
                              },
                          );
                        }}
                      />
                      <p className="text-[11px] text-ink-subtle">
                        Positive amounts are treated as spending.
                      </p>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-ink-muted">
                        Date
                      </label>
                      <Input
                        type="date"
                        defaultValue={editingTransaction.date.split("T")[0]}
                        onChange={(e) =>
                          setEditingTransaction(
                            (prev) =>
                              prev && {
                                ...prev,
                                date: e.target.value,
                              },
                          )
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-ink-muted">
                        Status
                      </label>
                      <Select
                        defaultValue={
                          editingTransaction.pending ? "pending" : "completed"
                        }
                        onValueChange={(value) =>
                          setEditingTransaction(
                            (prev) =>
                              prev && {
                                ...prev,
                                pending: value === "pending",
                              },
                          )
                        }
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="completed">Completed</SelectItem>
                          <SelectItem value="pending">Pending</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-ink-muted">
                      Category
                    </label>
                    <Select
                      defaultValue={editingTransaction.category}
                      onValueChange={(value) =>
                        setEditingTransaction(
                          (prev) =>
                            prev && {
                              ...prev,
                              category: value,
                            },
                        )
                      }
                    >
                      <SelectTrigger className="h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {categoryOptions.map((category) => (
                          <SelectItem key={category} value={category}>
                            {category}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-ink-muted">
                        Payment channel
                      </label>
                      <Input
                        defaultValue={editingTransaction.paymentChannel || ""}
                        onChange={(e) =>
                          setEditingTransaction(
                            (prev) =>
                              prev && {
                                ...prev,
                                paymentChannel: e.target.value || undefined,
                              },
                          )
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-ink-muted">
                        Transaction type
                      </label>
                      <Input
                        defaultValue={editingTransaction.transactionType || ""}
                        onChange={(e) =>
                          setEditingTransaction(
                            (prev) =>
                              prev && {
                                ...prev,
                                transactionType: e.target.value || undefined,
                              },
                          )
                        }
                      />
                    </div>
                  </div>

                  {editError && (
                    <p className="text-xs text-negative-ink">{editError}</p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-border bg-surface-sunken/80 rounded-b-2xl">
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => setConfirmDeleteOpen(true)}
                    disabled={isSavingEdit || isDeleting}
                  >
                    {isDeleting ? "Deleting..." : "Delete"}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleCloseEditModal}
                    disabled={isSavingEdit || isDeleting}
                  >
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    onClick={() =>
                      handleSaveTransaction({
                        amount: editingTransaction.amount,
                        name: editingTransaction.name,
                        merchantName:
                          editingTransaction.merchantName ?? undefined,
                        category: editingTransaction.category,
                        date: editingTransaction.date,
                        pending: editingTransaction.pending,
                        paymentChannel:
                          editingTransaction.paymentChannel ?? undefined,
                        transactionType:
                          editingTransaction.transactionType ?? undefined,
                      })
                    }
                    disabled={isSavingEdit || isDeleting}
                    className="min-w-[110px]"
                  >
                    {isSavingEdit ? "Saving..." : "Save changes"}
                  </Button>
                </div>
              </div>
            </div>
          )}

          <ConfirmationModal
            isOpen={confirmDeleteOpen}
            onClose={() => !isDeleting && setConfirmDeleteOpen(false)}
            onConfirm={async () => {
              await handleDeleteTransaction();
              setConfirmDeleteOpen(false);
            }}
            title="Delete transaction"
            description={`Delete "${editingTransaction?.name ?? "this transaction"}" from your history? Plaid won't send it again unless it changes at the bank.`}
            confirmText="Delete"
            cancelText="Keep it"
            type="danger"
            loading={isDeleting}
          />
        </div>
      </div>
    </AuthWrapper>
  );
}
