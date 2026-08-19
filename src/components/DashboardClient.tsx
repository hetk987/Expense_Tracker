"use client";

import { useState, useCallback, useEffect } from "react";
import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import CategoryPieChart from "@/components/charts/CategoryPieChart";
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
  Clock,
  CheckCircle,
} from "lucide-react";
import { plaidApi } from "@/lib/api";
import { PlaidAccount, PlaidTransaction } from "@/types";
import { formatCurrency, formatDate, getCurrentYearRange } from "@/lib/utils";
import {
  processTimeSeriesData,
  getTopSpendingCategories,
  getAllCategoriesWithCounts,
} from "@/lib/chartUtils";
import CategoryBarChart from "@/components/charts/CategoryBarChart";
import PageHeader from "@/components/ui/page-header";
import { DashboardSkeleton } from "@/components/ui/skeleton";
import EmptyState from "@/components/ui/empty-state";
import BudgetOverview from "@/components/budget/BudgetOverview";
import Image from "next/image";
import { getDashboardData, type DashboardData } from "@/app/actions";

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
  const [chartView, setChartView] = useState<"pie" | "bar" | "line">("pie");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [showAllCategories, setShowAllCategories] = useState(false);

  const loadDashboardData = useCallback(async () => {
    try {
      setLoading(true);
      const result = await getDashboardData({
        limit: 1000,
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
      await plaidApi.syncTransactions();
      await loadDashboardData();
    } catch (error) {
      console.error("Error syncing transactions:", error);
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
          (t) =>
            t.category && t.category.includes(selectedCategory) && t.amount > 0,
        );

  const timeSeriesData = processTimeSeriesData(
    filteredTransactions,
    getCurrentYearRange().startDate,
    getCurrentYearRange().endDate,
  );

  const topCategories = showAllCategories
    ? getAllCategoriesWithCounts(allTransactions)
    : getTopSpendingCategories(allTransactions);

  const totalSpending = filteredTransactions
    .filter((t) => t.amount > 0)
    .reduce((sum, t) => sum + Math.abs(t.amount), 0);

  const averageTransaction =
    filteredTransactions.length > 0
      ? totalSpending / filteredTransactions.length
      : 0;

  const largestTransaction =
    filteredTransactions.length > 0
      ? Math.max(
          ...filteredTransactions
            .filter((t) => t.amount > 0)
            .map((t) => Math.abs(t.amount)),
        )
      : 0;

  if (loading) {
    return (
      <div className="container mx-auto px-6 py-8">
        <DashboardSkeleton />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface-sunken">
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
                className={`h-5 w-5 ${syncing ? "animate-spin" : ""}`}
              />
              {syncing ? "Syncing..." : "Sync"}
            </Button>
            <Button size="sm" asChild className="flex items-center">
              <Link href="/accounts" className="flex items-center gap-2">
                <Plus className="h-5 w-5" />
                Add Card
              </Link>
            </Button>
          </>
        }
      />

      <div className="container mx-auto px-6 py-8">
        {allCategories.length > 1 && (
          <div className="mb-8">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-semibold text-ink">
                Filter by Category
              </h2>
              <div className="flex items-center gap-3">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowAllCategories(!showAllCategories)}
                  className={`${
                    showAllCategories
                      ? "bg-primary-tint text-primary-ink w-fit"
                      : ""
                  }`}
                >
                  {showAllCategories
                    ? "Show Expenses Only"
                    : "Show All Categories"}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelectedCategory("all")}
                  className={
                    selectedCategory === "all"
                      ? "bg-primary-tint text-primary-ink w-fit"
                      : ""
                  }
                >
                  View All
                </Button>
              </div>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-gray-100">
              {allCategories.map((category) => {
                const categoryText =
                  category === "all" ? "All Categories" : String(category);
                return (
                  <Button
                    key={String(category)}
                    variant={
                      selectedCategory === category ? "default" : "outline"
                    }
                    size="sm"
                    onClick={() => setSelectedCategory(String(category))}
                    className={`rounded-full px-3 py-2 transition-all duration-200 whitespace-nowrap flex-shrink-0 ${
                      selectedCategory === category
                        ? "bg-primary-ink text-surface shadow-lg"
                        : "hover:bg-surface-sunken"
                    } w-fit`}
                  >
                    {categoryText.replace(/_/g, "")}
                  </Button>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <Card className="group hover:shadow-apple-lg transition-all duration-300 hover:-translate-y-1 border-0">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-medium text-primary-ink">
                  Total Spending
                </CardTitle>
                <div className="w-10 h-10 bg-primary-ink/10 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform">
                  <DollarSign className="h-5 w-5 text-primary-ink" />
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-primary-ink">
                {formatCurrency(totalSpending)}
              </div>
              <p className="text-sm text-primary-ink mt-1">
                Across {filteredTransactions.length} transactions
              </p>
            </CardContent>
          </Card>

          <Card className="group hover:shadow-apple-lg transition-all duration-300 hover:-translate-y-1 border-0">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-medium text-positive-ink">
                  Average Transaction
                </CardTitle>
                <div className="w-10 h-10 bg-positive/10 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform">
                  <TrendingUp className="h-5 w-5 text-positive-ink" />
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-positive-ink">
                {formatCurrency(averageTransaction)}
              </div>
              <p className="text-sm text-positive-ink mt-1">Per transaction</p>
            </CardContent>
          </Card>

          <Card className="group hover:shadow-apple-lg transition-all duration-300 hover:-translate-y-1 border-0">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-medium text-primary-ink">
                  Largest Transaction
                </CardTitle>
                <div className="w-10 h-10 bg-primary-ink/10 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform">
                  <Activity className="h-5 w-5 text-primary-ink" />
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-primary-ink">
                {formatCurrency(largestTransaction)}
              </div>
              <p className="text-sm text-primary-ink mt-1">
                Highest single charge
              </p>
            </CardContent>
          </Card>

          <Card className="group hover:shadow-apple-lg transition-all duration-300 hover:-translate-y-1 border-0">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-medium text-primary-ink">
                  Linked Cards
                </CardTitle>
                <div className="w-10 h-10 bg-primary-ink/10 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform">
                  <CreditCard className="h-5 w-5 text-primary-ink" />
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-primary-ink">
                {accounts.length}
              </div>
              <p className="text-sm text-primary-ink mt-1">
                Connected accounts
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
          <Card className="border-0 shadow-apple-lg">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-xl font-semibold text-ink">
                    Spending by Category
                  </CardTitle>
                  <CardDescription className="text-ink-muted">
                    Visual breakdown of your expenses
                  </CardDescription>
                </div>
                <div className="flex gap-2 bg-surface-sunken rounded-xl p-1">
                  <Button
                    variant={chartView === "pie" ? "default" : "ghost"}
                    size="sm"
                    onClick={() => setChartView("pie")}
                    className="rounded-full"
                  >
                    <PieChart className="h-4 w-4" />
                  </Button>
                  <Button
                    variant={chartView === "bar" ? "default" : "ghost"}
                    size="sm"
                    onClick={() => setChartView("bar")}
                    className="rounded-full"
                  >
                    <BarChart3 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="h-80">
                {chartView === "pie" ? (
                  <CategoryPieChart data={topCategories} title="" />
                ) : (
                  <CategoryBarChart data={topCategories} title="" />
                )}
              </div>
            </CardContent>
          </Card>

          <Card className="border-0 shadow-apple-lg">
            <CardHeader>
              <CardTitle className="text-xl font-semibold text-ink">
                Spending Over Time
              </CardTitle>
              <CardDescription className="text-ink-muted">
                Track your spending trends and patterns
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-80">
                <SpendingBarChart data={timeSeriesData} title="" />
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-8">
          <div className="lg:col-span-1">
            <BudgetOverview />
          </div>
          <div className="lg:col-span-2" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <Card className="border-0 shadow-apple-lg">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2 text-ink">
                    <CreditCard className="h-5 w-5" />
                    Linked Credit Cards
                  </CardTitle>
                  <CardDescription className="text-ink-muted">
                    Your connected credit card accounts
                  </CardDescription>
                </div>
                {accounts.length > 0 && (
                  <Button variant="outline" size="sm" asChild>
                    <Link href="/accounts" className="flex items-center gap-2">
                      Manage
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {accounts.length === 0 ? (
                <EmptyState
                  icon={CreditCard}
                  title="No cards linked"
                  description="Link a card to start tracking expenses."
                  action={{
                    label: "Link a Card",
                    href: "/accounts",
                  }}
                />
              ) : (
                <div className="space-y-4">
                  {accounts.map((account) => (
                    <div
                      key={account.id}
                      className="flex items-center justify-between p-4 border border-border rounded-xl bg-surface-sunken hover:bg-surface-sunken transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl flex items-center justify-center">
                          <CreditCard className="h-5 w-5 text-primary-ink" />
                        </div>
                        <div>
                          <p className="font-medium text-ink">{account.name}</p>
                          <p className="text-sm text-ink-muted">
                            {account.type} • {account.subtype}
                          </p>
                        </div>
                      </div>
                      <Badge
                        variant="secondary"
                        className="bg-positive-tint text-positive-ink"
                      >
                        <CheckCircle className="h-3 w-3 mr-1" />
                        Active
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="border-0 shadow-apple-lg">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-ink">
                <Calendar className="h-5 w-5" />
                Recent Transactions
              </CardTitle>
              <CardDescription className="text-ink-muted">
                Your latest credit card activity
              </CardDescription>
            </CardHeader>
            <CardContent>
              {filteredTransactions.length === 0 ? (
                <EmptyState
                  icon={Calendar}
                  title="No transactions yet"
                  description="Sync your accounts to see your recent transactions and spending activity."
                  action={{
                    label: "Sync Transactions",
                    onClick: handleSyncTransactions,
                  }}
                  secondaryAction={{
                    label: "View All",
                    href: "/transactions",
                  }}
                />
              ) : (
                <div className="space-y-4">
                  {filteredTransactions.slice(0, 5).map((transaction) => (
                    <div
                      key={transaction.id}
                      className="flex items-center justify-between p-4 border border-border rounded-xl bg-surface-sunken hover:bg-surface-sunken transition-colors group"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl flex items-center justify-center">
                          <Image
                            src={transaction.categoryIcon || ""}
                            alt={transaction.name}
                            width={40}
                            height={40}
                          />
                        </div>
                        <div>
                          <p className="font-medium text-ink">
                            {transaction.name}
                          </p>
                          <p className="text-sm text-ink-muted">
                            {formatDate(transaction.date)}
                          </p>
                          {transaction.category &&
                            transaction.category.length > 0 && (
                              <p className="text-xs text-ink-subtle">
                                {transaction.category}
                              </p>
                            )}
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-medium text-negative-ink">
                          {formatCurrency(Math.abs(transaction.amount))}
                        </p>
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
                    </div>
                  ))}
                  <div className="pt-4">
                    <Button asChild variant="outline" className="w-full gap-2">
                      <Link
                        href="/transactions"
                        className="flex items-center gap-2"
                      >
                        View All Transactions
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
