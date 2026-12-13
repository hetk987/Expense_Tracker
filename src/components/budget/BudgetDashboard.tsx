"use client";

import { useState, useEffect } from "react";
import {
  Budget,
  BudgetProgress,
  BudgetSummary,
  CreateBudgetRequest,
  PlaidAccount,
} from "@/types";
import {
  getAllBudgetProgress,
  getBudgetSummary,
  createBudget,
  updateBudget,
  deleteBudget,
  getAccounts,
  getCategories,
} from "@/app/actions";
import { formatCurrency } from "@/lib/utils";
import { StatCard } from "@/components/ui/stat-card";
import { Card } from "@/components/ui/card";
import Skeleton from "@/components/ui/skeleton";
import EmptyState from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import BudgetProgressCard from "./BudgetProgressCard";
import BudgetCreationModal from "./BudgetCreationModal";
import BudgetAlertPanel from "./BudgetAlertPanel";
import {
  Plus,
  Filter,
  TrendingUp,
  TrendingDown,
  Target,
  AlertTriangle,
  DollarSign,
  PieChart,
  BarChart3,
  Calendar,
  RefreshCw,
} from "lucide-react";

interface BudgetDashboardProps {
  className?: string;
}

export default function BudgetDashboard({
  className = "",
}: BudgetDashboardProps) {
  // State
  const [budgetProgress, setBudgetProgress] = useState<BudgetProgress[]>([]);
  const [budgetSummary, setBudgetSummary] = useState<BudgetSummary | null>(
    null,
  );
  const [accounts, setAccounts] = useState<PlaidAccount[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modal state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<Budget | null>(null);
  const [modalLoading, setModalLoading] = useState(false);

  // Filter state
  const [filter, setFilter] = useState<
    "all" | "active" | "exceeded" | "warning"
  >("all");

  // Load initial data
  useEffect(() => {
    loadDashboardData();
  }, []);

  const loadDashboardData = async () => {
    try {
      setLoading(true);
      const [progressResult, summaryResult, accountsResult, categoriesResult] =
        await Promise.all([
          getAllBudgetProgress(),
          getBudgetSummary(),
          getAccounts(),
          getCategories(),
        ]);

      const progressData = Array.isArray(progressResult) ? progressResult : [];
      const summaryData =
        summaryResult && !("error" in summaryResult) ? summaryResult : null;
      const accountsData = Array.isArray(accountsResult) ? accountsResult : [];
      const categoriesData = Array.isArray(categoriesResult)
        ? categoriesResult
        : [];

      setBudgetProgress(progressData);
      setBudgetSummary(summaryData);
      setAccounts(accountsData);
      setCategories(categoriesData.map((c) => c.category));
    } catch (error) {
      console.error("Error loading budget dashboard data:", error);
    } finally {
      setLoading(false);
    }
  };

  const refreshData = async () => {
    setRefreshing(true);
    await loadDashboardData();
    setRefreshing(false);
  };

  const handleCreateBudget = async (budgetData: CreateBudgetRequest) => {
    try {
      setModalLoading(true);
      const result = await createBudget(budgetData);
      if ("error" in result) throw new Error(result.error);
      await loadDashboardData();
      setIsCreateModalOpen(false);
    } catch (error) {
      console.error("Error creating budget:", error);
      throw error;
    } finally {
      setModalLoading(false);
    }
  };

  const handleUpdateBudget = async (
    budgetId: string,
    updates: Partial<CreateBudgetRequest>,
  ) => {
    try {
      setModalLoading(true);
      const result = await updateBudget(budgetId, updates);
      if (result && "error" in result) throw new Error(result.error);
      await loadDashboardData();
      setEditingBudget(null);
    } catch (error) {
      console.error("Error updating budget:", error);
      throw error;
    } finally {
      setModalLoading(false);
    }
  };

  const handleDeleteBudget = async (budgetId: string) => {
    if (!confirm("Are you sure you want to delete this budget?")) return;

    try {
      const result = await deleteBudget(budgetId);
      if (result && "error" in result) throw new Error(result.error);
      await loadDashboardData();
    } catch (error) {
      console.error("Error deleting budget:", error);
    }
  };

  // Filter budgets based on current filter
  const filteredBudgets = budgetProgress.filter((progress) => {
    switch (filter) {
      case "active":
        return progress.budget.isActive;
      case "exceeded":
        return progress.isOverBudget;
      case "warning":
        return (
          progress.percentage >= progress.budget.alertThreshold &&
          !progress.isOverBudget
        );
      default:
        return true;
    }
  });

  const getFilterCount = (filterType: typeof filter) => {
    switch (filterType) {
      case "active":
        return budgetProgress.filter((p) => p.budget.isActive).length;
      case "exceeded":
        return budgetProgress.filter((p) => p.isOverBudget).length;
      case "warning":
        return budgetProgress.filter(
          (p) => p.percentage >= p.budget.alertThreshold && !p.isOverBudget,
        ).length;
      default:
        return budgetProgress.length;
    }
  };

  if (loading) {
    return (
      <div className={`${className} space-y-6`}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-[104px] rounded-2xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-64 rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={`${className} space-y-6`}>
      <div className="flex items-center justify-end gap-2">
        <Button
          variant="ghost"
          size="icon"
          onClick={refreshData}
          disabled={refreshing}
          title="Refresh data"
          aria-label="Refresh data"
        >
          <RefreshCw
            className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
          />
        </Button>
        <Button onClick={() => setIsCreateModalOpen(true)}>
          <Plus className="h-4 w-4" />
          Create budget
        </Button>
      </div>

      {budgetSummary && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          <StatCard
            label="Total budgets"
            value={budgetSummary.totalBudgets}
            icon={Target}
          />
          <StatCard
            label="Active"
            value={budgetSummary.activeBudgets}
            icon={TrendingUp}
            tone="positive"
          />
          <StatCard
            label="Over budget"
            value={budgetSummary.exceededBudgets}
            icon={AlertTriangle}
            tone={budgetSummary.exceededBudgets > 0 ? "negative" : "neutral"}
          />
          <StatCard
            label="Avg. adherence"
            value={`${Math.round(budgetSummary.averageAdherence)}%`}
            icon={PieChart}
          />
        </div>
      )}

      {/* Filters */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2">
        {[
          { key: "all" as const, label: "All Budgets", icon: Target },
          {
            key: "active" as const,
            label: "Active",
            icon: TrendingUp,
          },
          {
            key: "exceeded" as const,
            label: "Over Budget",
            icon: AlertTriangle,
          },
          {
            key: "warning" as const,
            label: "Warning",
            icon: Calendar,
          },
        ].map(({ key, label, icon: Icon }) => {
          const count = getFilterCount(key);
          const isActive = filter === key;

          return (
            <button
              key={key}
              onClick={() => setFilter(key)}
              className={`flex items-center gap-2 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-sm transition-colors ${
                isActive
                  ? "border-primary bg-primary-tint text-primary-ink"
                  : "border-border bg-surface text-ink-muted hover:border-border-strong hover:text-ink"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{label}</span>
              <span
                className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                  isActive
                    ? "bg-primary-tint text-primary-ink"
                    : "bg-surface-sunken text-ink-muted"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Budget Alerts Panel */}
      <BudgetAlertPanel />

      {/* Budget Progress Cards */}
      {filteredBudgets.length > 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {filteredBudgets.map((progress) => (
            <BudgetProgressCard
              key={progress.budget.id}
              progress={progress}
              onEdit={() => setEditingBudget(progress.budget)}
              onDelete={() => handleDeleteBudget(progress.budget.id)}
            />
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState
            icon={Target}
            title={filter === "all" ? "No budgets yet" : `No ${filter} budgets`}
            description={
              filter === "all"
                ? "Create your first budget to start tracking your spending."
                : `You don't have any ${filter} budgets right now.`
            }
            action={
              filter === "all"
                ? {
                    label: "Create your first budget",
                    onClick: () => setIsCreateModalOpen(true),
                  }
                : undefined
            }
          />
        </Card>
      )}

      {/* Modals */}
      <BudgetCreationModal
        isOpen={isCreateModalOpen || !!editingBudget}
        onClose={() => {
          setIsCreateModalOpen(false);
          setEditingBudget(null);
        }}
        onSave={handleCreateBudget}
        onUpdate={handleUpdateBudget}
        budget={editingBudget}
        accounts={accounts}
        categories={categories}
        loading={modalLoading}
      />
    </div>
  );
}
