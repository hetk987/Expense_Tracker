"use client";

import { useState, useCallback, useEffect } from "react";
import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardToolbar,
} from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { Container } from "@/components/ui/container";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import CategoryDonutChart from "@/components/charts/CategoryDonutChart";
import SpendingBarChart from "@/components/charts/SpendingBarChart";
import {
  CreditCard,
  Plus,
  RefreshCw,
  DollarSign,
  Calendar,
  BarChart3,
  PieChart,
  TrendingUp,
  Activity,
  ArrowRight,
  CheckCircle,
  AlertCircle,
} from "lucide-react";
import { plaidApi, describeSyncFailures } from "@/lib/api";
import { PlaidAccount, PlaidTransaction } from "@/types";
import {
  ANALYTICS_TRANSACTION_LIMIT,
  formatCurrency,
  getCurrentYearRange,
} from "@/lib/utils";
import {
  processTimeSeriesData,
  getTopSpendingCategories,
  getAllCategoriesWithCounts,
  calculateCreditCardMetrics,
} from "@/lib/chartUtils";
import CategoryBarChart from "@/components/charts/CategoryBarChart";
import PageHeader from "@/components/ui/page-header";
import { DashboardSkeleton } from "@/components/ui/skeleton";
import EmptyState from "@/components/ui/empty-state";
import BudgetOverview from "@/components/budget/BudgetOverview";
import { getDashboardData, type DashboardData } from "@/app/actions";
import TransactionList from "@/components/transactions/TransactionList";
import { getAccountColor } from "@/lib/accountColors";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type DashboardClientProps = {
  initialData: DashboardData | null;
};

export default function DashboardClient({ initialData }: DashboardClientProps) {
  const [accounts, setAccounts] = useState<PlaidAccount[]>(
    initialData?.accounts ?? [],
  );
  const [allTransactions, setAllTransactions] = useState<PlaidTransaction[]>(
    initialData?.transactions ?? [],
  );
  const [loading, setLoading] = useState(!initialData);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [chartView, setChartView] = useState<"pie" | "bar" | "line">("pie");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [showAllCategories, setShowAllCategories] = useState(false);

  const loadDashboardData = useCallback(async () => {
    try {
      setLoading(true);
      const result = await getDashboardData({
        limit: ANALYTICS_TRANSACTION_LIMIT,
        ...getCurrentYearRange(),
      });
      if (result && !("error" in result)) {
        setAccounts(result.accounts);
        setAllTransactions(result.transactions);
      }
    } catch (error) {
      console.error("Error loading dashboard data:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!initialData) {
      loadDashboardData();
    }
  }, [initialData, loadDashboardData]);

  const handleSyncTransactions = async () => {
    try {
      setSyncing(true);
      setSyncError(null);
      const summary = await plaidApi.syncTransactions();
      await loadDashboardData();
      setSyncError(describeSyncFailures(summary));
    } catch (error) {
      console.error("Error syncing transactions:", error);
      setSyncError("Sync failed. Please try again.");
    } finally {
      setSyncing(false);
    }
  };

  const allCategories = [
    "all",
    ...Array.from(
      new Set(
        allTransactions
          .filter((t) => t.amount > 0)
          .flatMap((t) => t.category || [])
          .filter(Boolean),
      ),
    ),
  ];

  const filteredTransactions =
    selectedCategory === "all"
      ? allTransactions.filter((t) => t.amount > 0)
      : allTransactions.filter(
          (t) => t.category === selectedCategory && t.amount > 0,
        );

  const timeSeriesData = processTimeSeriesData(
    filteredTransactions,
    getCurrentYearRange().startDate,
    getCurrentYearRange().endDate,
  );

  const topCategories = showAllCategories
    ? getAllCategoriesWithCounts(allTransactions)
    : getTopSpendingCategories(allTransactions);

  // Same rules as the charts and the server stats: charges only, with card
  // and loan payments (LOAN_PAYMENTS) excluded so they aren't counted twice.
  const {
    totalSpending,
    averageTransaction,
    largestTransaction,
    transactionCount,
  } = calculateCreditCardMetrics(filteredTransactions);

  if (loading) {
    return (
      <Container className="pb-20">
        <DashboardSkeleton />
      </Container>
    );
  }

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description="Spending, trends, and where the money's going"
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={handleSyncTransactions}
              disabled={syncing}
              className="gap-2"
            >
              <RefreshCw
                className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`}
              />
              {syncing ? "Syncing..." : "Sync"}
            </Button>
            <Button size="sm" asChild>
              <Link href="/accounts" className="flex items-center gap-2">
                <Plus className="h-4 w-4" />
                Add card
              </Link>
            </Button>
          </>
        }
      />

      <Container className="pb-20">
        {syncError && (
          <div className="mb-6 rounded-2xl border border-negative bg-negative-tint p-4 text-sm text-negative-ink">
            {syncError}
          </div>
        )}

        {/* Scope bar. This was a horizontally-scrolling rail of every category
            sitting above the stats — filter chrome outranking the data it
            filters, and the first thing the page said. */}
        {allCategories.length > 1 && (
          <div className="mb-6 flex flex-wrap items-center gap-2">
            <span className="eyebrow">Showing</span>
            <Select
              value={selectedCategory}
              onValueChange={setSelectedCategory}
            >
              <SelectTrigger className="h-9 w-auto min-w-[11rem] gap-2">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All categories</SelectItem>
                {allCategories
                  .filter((category) => category !== "all")
                  .map((category) => (
                    <SelectItem key={String(category)} value={String(category)}>
                      {String(category).replace(/_/g, " ")}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
            <span className="text-sm text-ink-subtle">
              {transactionCount} charges this year
            </span>
            {selectedCategory !== "all" && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelectedCategory("all")}
              >
                Clear
              </Button>
            )}
          </div>
        )}

        <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          <StatCard
            label="Total spending"
            value={formatCurrency(totalSpending)}
            caption={`Across ${transactionCount} charges`}
            icon={DollarSign}
            tone="negative"
          />
          <StatCard
            label="Average"
            value={formatCurrency(averageTransaction)}
            caption="Per transaction"
            icon={TrendingUp}
          />
          <StatCard
            label="Largest"
            value={formatCurrency(largestTransaction)}
            caption="Highest single charge"
            icon={Activity}
          />
          <StatCard
            label="Linked cards"
            value={accounts.length}
            caption="Connected accounts"
            icon={CreditCard}
          />
        </div>

        {/* Full width: a time axis squeezed into half a row could only ever
            show half the buckets. */}
        <Card className="mb-8">
          <CardHeader>
            <CardTitle>Spending over time</CardTitle>
            <CardDescription>
              Rolled up to weeks across a full year, and stopping at today
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-64">
              <SpendingBarChart data={timeSeriesData} />
            </div>
          </CardContent>
        </Card>

        <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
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
              <CardTitle>Spending by category</CardTitle>
              <CardDescription>
                <button
                  type="button"
                  onClick={() => setShowAllCategories(!showAllCategories)}
                  className="underline decoration-border-strong underline-offset-4 transition-colors hover:text-ink"
                >
                  {showAllCategories
                    ? "All categories — show expenses only"
                    : "Expenses only — show all categories"}
                </button>
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-72">
                {chartView === "pie" ? (
                  <CategoryDonutChart data={topCategories} totalLabel="spent" />
                ) : (
                  <CategoryBarChart data={topCategories} />
                )}
              </div>
            </CardContent>
          </Card>

          <BudgetOverview />
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader
              action={
                <Button variant="outline" size="sm" asChild>
                  <Link
                    href="/transactions"
                    className="flex items-center gap-2"
                  >
                    View all
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              }
            >
              <CardTitle>Recent transactions</CardTitle>
              <CardDescription>Your latest card activity</CardDescription>
            </CardHeader>
            {filteredTransactions.length === 0 ? (
              <CardContent>
                <EmptyState
                  icon={Calendar}
                  title="No transactions yet"
                  description="Sync your accounts to see your recent activity."
                  action={{
                    label: "Sync Transactions",
                    onClick: handleSyncTransactions,
                  }}
                  secondaryAction={{ label: "View All", href: "/transactions" }}
                />
              </CardContent>
            ) : (
              <TransactionList
                className="pb-1.5"
                grouped={false}
                transactions={filteredTransactions.slice(0, 6)}
              />
            )}
          </Card>

          <Card>
            <CardHeader
              action={
                accounts.length > 0 ? (
                  <Button variant="outline" size="sm" asChild>
                    <Link href="/accounts" className="flex items-center gap-2">
                      Manage
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                ) : undefined
              }
            >
              <CardTitle>Linked cards</CardTitle>
              <CardDescription>Your connected accounts</CardDescription>
            </CardHeader>
            {accounts.length === 0 ? (
              <CardContent>
                <EmptyState
                  icon={CreditCard}
                  title="No cards linked"
                  description="Link a card to start tracking expenses."
                  action={{ label: "Link a Card", href: "/accounts" }}
                />
              </CardContent>
            ) : (
              <div className="divide-y divide-border pb-1.5">
                {accounts.map((account) => (
                  <div
                    key={account.id}
                    className="flex items-center justify-between gap-3 px-6 py-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        aria-hidden
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: getAccountColor(account) }}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-medium text-ink">
                          {account.name}
                        </p>
                        <p className="text-[12px] text-ink-subtle">
                          {account.type}
                          {account.subtype ? ` \u00b7 ${account.subtype}` : ""}
                        </p>
                      </div>
                    </div>
                    {!account.item || account.item.status === "OK" ? (
                      <Badge variant="positive">
                        <CheckCircle className="h-3 w-3" />
                        Active
                      </Badge>
                    ) : (
                      <Badge variant="warning">
                        <AlertCircle className="h-3 w-3" />
                        {account.item.status === "LOGIN_REQUIRED"
                          ? "Reconnect"
                          : "Sync error"}
                      </Badge>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </Container>
    </div>
  );
}
