"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import CategoryPieChart from "@/components/charts/CategoryPieChart";
import CategoryBarChart from "@/components/charts/CategoryBarChart";
import ChartErrorBoundary from "@/components/charts/ChartErrorBoundary";
import {
  ChartLoadingSpinner,
  ChartEmptyOrError,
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
  Clock,
  AlertTriangle,
  Activity,
  Check,
} from "lucide-react";
import {
  getDashboardData,
  updateTransactionAction,
  deleteTransactionAction,
} from "@/app/actions";
import { plaidApi } from "@/lib/api";
import {
  PlaidTransaction,
  PlaidAccount,
  TransactionFilters,
  CategoryStats,
  UpdateTransactionPayload,
} from "@/types";
import {
  formatCurrency,
  formatDate,
  getCurrentYearRange,
  getInitialFilters,
  getTodayDateString,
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
import { TransactionSkeleton } from "@/components/ui/skeleton";
import EmptyState from "@/components/ui/empty-state";
import { useDebounce } from "@/hooks/useDebounce";
import Image from "next/image";
import SpendingBarChart from "@/components/charts/SpendingBarChart";

// Chart error boundary is now imported from components

function getCategoryIcon(category: string): string {
  const categoryLower = category.toLowerCase();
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

const statCardVariants = {
  blue: {
    card: "",
    title: "text-primary-ink",
    value: "text-primary-ink",
    subtitle: "text-primary-ink",
    iconBg: "bg-primary-ink/10",
    icon: "text-primary-ink",
  },
  green: {
    card: "",
    title: "text-positive-ink",
    value: "text-positive-ink",
    subtitle: "text-positive-ink",
    iconBg: "bg-positive/10",
    icon: "text-positive-ink",
  },
  purple: {
    card: "",
    title: "text-primary-ink",
    value: "text-primary-ink",
    subtitle: "text-primary-ink",
    iconBg: "bg-primary-ink/10",
    icon: "text-primary-ink",
  },
  red: {
    card: "",
    title: "text-negative-ink",
    value: "text-negative-ink",
    subtitle: "text-negative-ink",
    iconBg: "bg-negative/10",
    icon: "text-negative-ink",
  },
} as const;

type StatCardVariant = keyof typeof statCardVariants;

function StatCard({
  variant,
  title,
  value,
  subtitle,
  icon: Icon,
}: {
  variant: StatCardVariant;
  title: string;
  value: React.ReactNode;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  const v = statCardVariants[variant];
  return (
    <Card
      className={`group hover:shadow-apple-lg transition-all duration-300 hover:-translate-y-1 border-0 ${v.card}`}
    >
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className={`text-sm font-medium ${v.title}`}>
            {title}
          </CardTitle>
          <div
            className={`w-10 h-10 ${v.iconBg} rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform`}
          >
            <Icon className={`h-5 w-5 ${v.icon}`} />
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className={`text-3xl font-bold ${v.value}`}>{value}</div>
        <p className={`text-sm ${v.subtitle} mt-1`}>{subtitle}</p>
      </CardContent>
    </Card>
  );
}

// Enhanced transaction icon component
const TransactionIcon = ({
  transaction,
}: {
  transaction: PlaidTransaction;
}) => {
  const [imageError, setImageError] = useState(false);
  const [imageLoading, setImageLoading] = useState(true);

  if (!transaction.categoryIcon || imageError) {
    return (
      <div className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl shadow-sm">
        {getCategoryIcon(transaction.category)}
      </div>
    );
  }

  return (
    <div className="relative">
      <div className="w-12 h-12 rounded-full flex items-center justify-center shadow-sm">
        {imageLoading && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary"></div>
          </div>
        )}
        <Image
          src={transaction.categoryIcon}
          width={48}
          height={48}
          alt={`${transaction.category} icon`}
          className={`rounded-full ${
            imageLoading ? "opacity-0" : "opacity-100"
          } transition-opacity`}
          onLoad={() => setImageLoading(false)}
          onError={() => {
            setImageError(true);
            setImageLoading(false);
          }}
        />
      </div>
      {transaction.pending && (
        <div className="absolute -top-1 -right-1 w-4 h-4 bg-warning rounded-full border-2 border-surface shadow-sm"></div>
      )}
    </div>
  );
};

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
        limit: undefined, // Remove limit to get all transactions
        offset: undefined, // Remove offset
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
      await plaidApi.syncTransactions();
      await loadData();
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
        <div className="min-h-screen bg-surface-sunken">
          <PageHeader
            title="Transactions"
            description="Manage and analyze your spending"
          />
          <div className="container mx-auto px-6 py-8">
            <TransactionSkeleton />
          </div>
        </div>
      </AuthWrapper>
    );
  }

  return (
    <AuthWrapper>
      <div className="min-h-screen bg-surface-sunken">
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

        <div className="container mx-auto px-6 py-8">
          {/* Enhanced Stats Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
            {[
              {
                variant: "blue" as const,
                title: "Total Transactions",
                value: transactionStats.totalCount,
                subtitle: "Transactions",
                icon: CreditCard,
              },
              {
                variant: "green" as const,
                title: "Total Spent",
                value: formatCurrency(transactionStats.totalSpending),
                subtitle: "Total Spent",
                icon: DollarSign,
              },
              {
                variant: "purple" as const,
                title: "Average Amount",
                value: formatCurrency(transactionStats.averageAmount),
                subtitle: "Average",
                icon: TrendingUp,
              },
              {
                variant: "red" as const,
                title: "Largest Amount",
                value: formatCurrency(transactionStats.largestAmount),
                subtitle: "Largest",
                icon: Activity,
              },
            ].map((stat) => (
              <StatCard
                key={stat.title}
                variant={stat.variant}
                title={stat.title}
                value={stat.value}
                subtitle={stat.subtitle}
                icon={stat.icon}
              />
            ))}
          </div>

          {/* Enhanced Search and Filters - Shared between tabs */}
          <Card className="p-6 border-0 shadow-apple-lg mb-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-lg font-semibold text-ink">Filters</h3>
                <p className="text-sm text-ink-subtle">
                  Filter data to analyze specific time periods and categories
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowFilters(!showFilters)}
                  className="gap-2"
                >
                  <Filter className="h-4 w-4" />
                  {showFilters ? "Hide" : "Show"} Advanced
                </Button>
              </div>
            </div>

            {/* Search Bar */}
            <div className="relative flex-1 mb-4">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-ink-subtle" />
              <Input
                placeholder="Search transactions, merchants, or categories..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10 pr-10 rounded-xl"
              />
              {searchTerm && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="absolute right-2 top-1/2 transform -translate-y-1/2 h-6 w-6 p-0"
                  onClick={() => setSearchTerm("")}
                >
                  <X className="h-3 w-3" />
                </Button>
              )}
            </div>

            {/* Advanced Filters */}
            {showFilters && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {/* Start Date Input */}
                  <Input
                    type="date"
                    placeholder="Start Date"
                    value={pendingFilters.startDate?.split("T")[0] || ""}
                    onChange={(e) =>
                      handlePendingFilterChange("startDate", e.target.value)
                    }
                    className="rounded-xl"
                  />

                  {/* End Date Input */}
                  <Input
                    type="date"
                    placeholder="End Date"
                    value={pendingFilters.endDate?.split("T")[0] || ""}
                    onChange={(e) =>
                      handlePendingFilterChange("endDate", e.target.value)
                    }
                    className="rounded-xl"
                  />

                  {/* Category Filter */}
                  <Select
                    value={pendingFilters.category || "all"}
                    onValueChange={(value) =>
                      handlePendingFilterChange(
                        "category",
                        value === "all" ? "" : value,
                      )
                    }
                  >
                    <SelectTrigger className="rounded-xl">
                      <SelectValue placeholder="Category" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Categories</SelectItem>
                      {categoryOptions.map((category) => (
                        <SelectItem key={category} value={category}>
                          {category}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  {/* Status Filter */}
                  <Select
                    value={pendingFilters.status || "all"}
                    onValueChange={(value) =>
                      handlePendingFilterChange("status", value)
                    }
                  >
                    <SelectTrigger className="rounded-xl">
                      <SelectValue placeholder="Status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Status</SelectItem>
                      <SelectItem value="completed">Completed</SelectItem>
                      <SelectItem value="pending">Pending</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Card / Account Filter */}
                {accounts.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-sm font-medium text-ink-muted">Cards</p>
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
                              className="inline-block w-2 h-2 rounded-full mr-1.5"
                              style={{
                                backgroundColor: getAccountColor(account),
                              }}
                            />
                            {account.name}
                            {account.mask ? ` ••••${account.mask}` : ""}
                          </Button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Apply Filters Button */}
                <div className="flex justify-end pb-2">
                  <Button
                    onClick={applyFilters}
                    className="gap-2 bg-primary-ink hover:bg-primary-ink text-surface"
                  >
                    <Filter className="h-4 w-4" />
                    Apply Filters
                  </Button>
                </div>
              </div>
            )}

            {/* Active Filters Display */}
            {(filters.startDate ||
              filters.endDate ||
              filters.category ||
              filters.status ||
              filters.search ||
              (filters.accountIds && filters.accountIds.length > 0)) && (
              <div className="flex items-center gap-2 pt-4 border-t border-border">
                <span className="text-sm font-medium text-ink-muted">
                  Active Filters:
                </span>
                {filters.search && (
                  <Badge
                    variant="secondary"
                    className="text-xs bg-surface-sunken text-ink-muted"
                  >
                    Search: {filters.search}
                  </Badge>
                )}
                {filters.startDate && (
                  <Badge
                    variant="secondary"
                    className="text-xs bg-surface-sunken text-ink-muted"
                  >
                    From: {formatDate(filters.startDate)}
                  </Badge>
                )}
                {filters.endDate && (
                  <Badge
                    variant="secondary"
                    className="text-xs bg-surface-sunken text-ink-muted"
                  >
                    To: {formatDate(filters.endDate)}
                  </Badge>
                )}
                {filters.category && (
                  <Badge
                    variant="secondary"
                    className="text-xs bg-surface-sunken text-ink-muted"
                  >
                    Category: {filters.category}
                  </Badge>
                )}
                {filters.status && filters.status !== "all" && (
                  <Badge
                    variant="secondary"
                    className="text-xs bg-surface-sunken text-ink-muted"
                  >
                    Status: {filters.status}
                  </Badge>
                )}
                {filters.accountIds && filters.accountIds.length > 0 && (
                  <>
                    {filters.accountIds.map((id) => {
                      const account = accounts.find((a) => a.id === id);
                      if (!account) return null;
                      return (
                        <Badge
                          key={id}
                          variant="secondary"
                          className="text-xs bg-surface-sunken text-ink-muted"
                        >
                          <span
                            className="inline-block w-2 h-2 rounded-full mr-1.5"
                            style={{
                              backgroundColor: getAccountColor(account),
                            }}
                          />
                          Card: {account.name}
                          {account.mask ? ` ••••${account.mask}` : ""}
                        </Badge>
                      );
                    })}
                  </>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearFilters}
                  className="text-xs h-6 px-2 text-ink-muted hover:text-ink"
                >
                  Clear All
                </Button>
              </div>
            )}
          </Card>

          {/* Tabbed Interface */}
          <Tabs
            value={activeTab}
            onValueChange={setActiveTab}
            className="w-full"
          >
            <TabsList className="grid w-full h-full grid-cols-2 mb-6 rounded-xl shadow-sm border border-border">
              <TabsTrigger
                value="transactions"
                className="flex w-full h-full items-center rounded-xl justify-center gap-2 font-medium transition-all duration-200 text-ink-muted hover:text-ink data-[state=active]: data-[state=active]: data-[state=active]: data-[state=active]:text-primary-ink data-[state=active]:shadow-sm"
              >
                <CreditCard className="h-4 w-4" />
                Transactions
              </TabsTrigger>
              <TabsTrigger
                value="analytics"
                className="flex w-full h-full items-center rounded-xl justify-center gap-2 font-medium transition-all duration-200 text-ink-muted hover:text-ink data-[state=active]: data-[state=active]: data-[state=active]: data-[state=active]:text-positive-ink data-[state=active]:shadow-sm"
              >
                <BarChart3 className="h-4 w-4" />
                Analytics
              </TabsTrigger>
            </TabsList>

            {/* Transactions Tab */}
            <TabsContent value="transactions" className="space-y-6">
              {/* Transactions List */}
              <Card className="border-0 shadow-apple-lg">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle className="text-ink">
                        Transaction History
                      </CardTitle>
                      <CardDescription className="text-ink-muted">
                        {transactions.length} of{""}
                        {pagination.total} transactions
                      </CardDescription>
                    </div>
                    <div className="flex items-center gap-2">
                      <Select
                        value={String(filters.limit)}
                        onValueChange={(value) => {
                          const limit = parseInt(value);
                          setFilters((prev) => ({
                            ...prev,
                            limit,
                            offset: 0,
                          }));
                          setPendingFilters((prev) => ({
                            ...prev,
                            limit,
                            offset: 0,
                          }));
                        }}
                      >
                        <SelectTrigger className="w-32 rounded-lg">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="25">25 per page</SelectItem>
                          <SelectItem value="50">50 per page</SelectItem>
                          <SelectItem value="100">100 per page</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  {loading ? (
                    <TransactionSkeleton />
                  ) : transactions.length === 0 ? (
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
                  ) : (
                    <div className="space-y-4">
                      {transactions.map((transaction, index) => (
                        <div
                          key={transaction.id}
                          className="group relative bg-surface rounded-2xl border border-border p-6 hover:shadow-apple-lg transition-all duration-200 hover:border-primary animate-slide-up cursor-pointer"
                          style={{
                            animationDelay: `${index * 0.05}s`,
                            borderLeftColor: getAccountColor(
                              transaction.account,
                            ),
                            borderLeftWidth: 4,
                          }}
                          onClick={() => handleOpenEditModal(transaction)}
                        >
                          <div className="flex items-stretch justify-between">
                            <div className="flex gap-4 flex-row">
                              <TransactionIcon transaction={transaction} />

                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 mb-1">
                                  <h3 className="font-semibold text-ink truncate">
                                    {transaction.name}
                                  </h3>
                                  {transaction.pending && (
                                    <Badge
                                      variant="outline"
                                      className="text-xs bg-warning-tint text-warning-ink border-warning"
                                    >
                                      <Clock className="h-3 w-3 mr-1" />
                                      Pending
                                    </Badge>
                                  )}
                                </div>

                                <div className="flex items-center gap-4 text-sm text-ink-subtle">
                                  <span>{formatDate(transaction.date)}</span>
                                  <span>•</span>
                                  <span>{transaction.account?.name}</span>
                                </div>

                                {transaction.merchantName && (
                                  <p className="text-sm text-ink-subtle mt-1">
                                    {transaction.merchantName}
                                  </p>
                                )}

                                <div className="flex gap-2 mt-3">
                                  <Badge
                                    variant="secondary"
                                    className="text-xs bg-surface-sunken text-ink-muted"
                                  >
                                    {transaction.category}
                                  </Badge>
                                </div>
                              </div>
                            </div>

                            <div className="text-right flex flex-col justify-center">
                              <div
                                className={`text-xl font-bold ${
                                  transaction.amount > 0
                                    ? "text-negative-ink"
                                    : "text-positive-ink"
                                }`}
                              >
                                {transaction.amount > 0 ? "-" : "+"}
                                {formatCurrency(Math.abs(transaction.amount))}
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Enhanced Pagination */}
                  {pagination.total > pageSize && (
                    <div className="flex items-center justify-between mt-6 pt-6 border-t border-border">
                      <div className="text-sm text-ink-subtle">
                        Showing{""}
                        {(currentPage - 1) * pageSize + 1}
                        {""}
                        to{""}
                        {Math.min(currentPage * pageSize, pagination.total)}
                        {""}
                        of {pagination.total}
                        {""}
                        transactions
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
                          className="rounded-lg gap-2"
                        >
                          <ChevronLeft className="h-4 w-4" />
                          Previous
                        </Button>
                        <span className="text-sm text-ink-muted px-3">
                          Page {currentPage} of{""}
                          {totalPages}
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
                          className="rounded-lg gap-2"
                        >
                          Next
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* Analytics Tab */}
            <TabsContent value="analytics" className="space-y-6">
              <ChartErrorBoundary
                fallback={
                  <Card className="p-6 border-0 shadow-apple-lg">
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
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <Card className="p-6 border-0 shadow-apple-lg">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-lg font-semibold text-ink">
                        Spending Trends
                      </h3>
                    </div>
                    <div className="h-64">
                      {chartLoading ? (
                        <ChartLoadingSpinner />
                      ) : chartData.timeSeriesData.length > 0 ? (
                        <ChartErrorBoundary fallback={<ChartErrorFallback />}>
                          <SpendingBarChart
                            data={chartData.timeSeriesData}
                            title=""
                          />
                        </ChartErrorBoundary>
                      ) : (
                        <ChartEmptyOrError
                          type="empty"
                          message="No trend data available"
                          subMessage="Sync transactions to see spending trends"
                          icon={TrendingUp}
                        />
                      )}
                    </div>
                  </Card>

                  <Card className="p-6 border-0 shadow-apple-lg">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-lg font-semibold text-ink">
                        Top Categories
                      </h3>
                      <div className="flex gap-2 bg-surface-sunken rounded-lg p-1">
                        <Button
                          variant={chartView === "pie" ? "default" : "ghost"}
                          size="sm"
                          onClick={() => setChartView("pie")}
                          className="rounded-lg"
                        >
                          <PieChart className="h-4 w-4" />
                        </Button>
                        <Button
                          variant={chartView === "bar" ? "default" : "ghost"}
                          size="sm"
                          onClick={() => setChartView("bar")}
                          className="rounded-lg"
                        >
                          <BarChart3 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                    <div className="h-64">
                      {chartLoading ? (
                        <ChartLoadingSpinner />
                      ) : chartData.categoryData.length > 0 ? (
                        <ChartErrorBoundary fallback={<ChartErrorFallback />}>
                          {chartView === "pie" ? (
                            <CategoryPieChart
                              data={chartData.categoryData}
                              title=""
                            />
                          ) : (
                            <CategoryBarChart
                              data={chartData.categoryData}
                              title=""
                            />
                          )}
                        </ChartErrorBoundary>
                      ) : (
                        <ChartEmptyOrError
                          type="empty"
                          message="No category data available"
                          subMessage="Sync transactions to see category breakdown"
                          icon={BarChart3}
                        />
                      )}
                    </div>
                  </Card>
                </div>

                <Card className="p-6 border-0 shadow-apple-lg mt-6">
                  <h3 className="text-lg font-semibold text-ink mb-4">
                    Spending by Card
                  </h3>
                  <div className="h-64">
                    {chartLoading ? (
                      <ChartLoadingSpinner />
                    ) : chartData.accountData.length > 0 ? (
                      <ChartErrorBoundary fallback={<ChartErrorFallback />}>
                        <CategoryPieChart
                          data={chartData.accountData.map((item) => ({
                            category: item.accountName,
                            amount: item.amount,
                            count: item.count,
                            percentage: item.percentage,
                          }))}
                          title=""
                          colors={chartData.accountData.map((item) =>
                            getAccountColor(
                              accounts.find((a) => a.id === item.accountId),
                            ),
                          )}
                        />
                      </ChartErrorBoundary>
                    ) : (
                      <ChartEmptyOrError
                        type="empty"
                        message="No card data available"
                        subMessage="Sync transactions to see spending by card"
                        icon={CreditCard}
                      />
                    )}
                  </div>
                </Card>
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
                    <h3 className="text-lg font-semibold text-ink">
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
                      Transaction ID:{""}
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
                    onClick={handleDeleteTransaction}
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
                        merchantName: editingTransaction.merchantName,
                        category: editingTransaction.category,
                        date: editingTransaction.date,
                        pending: editingTransaction.pending,
                        paymentChannel: editingTransaction.paymentChannel,
                        transactionType: editingTransaction.transactionType,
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
        </div>
      </div>
    </AuthWrapper>
  );
}
