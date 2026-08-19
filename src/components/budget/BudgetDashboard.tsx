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
      <div className={`${className} bg-surface rounded-xl p-6`}>
        <div className="animate-pulse space-y-4">
          <div className="h-6 bg-border rounded w-1/4"></div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-24 bg-border rounded"></div>
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-64 bg-border rounded"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`${className} space-y-6`}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-ink">Budget Dashboard</h1>
          <p className="text-ink-muted mt-1">
            Track and manage your spending budgets
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={refreshData}
            disabled={refreshing}
            className="p-2 text-ink-subtle hover:text-ink-muted rounded-lg hover:bg-surface-sunken transition-colors"
            title="Refresh data"
          >
            <RefreshCw
              className={`w-5 h-5 ${refreshing ? "animate-spin" : ""}`}
            />
          </button>

          <button
            onClick={() => setIsCreateModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2 bg-primary-ink text-surface rounded-lg hover:bg-primary-ink transition-colors"
          >
            <Plus className="w-4 h-4" />
            Create Budget
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      {budgetSummary && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="bg-surface rounded-lg p-6 border border-border">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-ink-muted">Total Budgets</p>
                <p className="text-2xl font-bold text-ink">
                  {budgetSummary.totalBudgets}
                </p>
              </div>
              <Target className="w-8 h-8 text-primary-ink" />
            </div>
          </div>

          <div className="bg-surface rounded-lg p-6 border border-border">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-ink-muted">Active Budgets</p>
                <p className="text-2xl font-bold text-positive-ink">
                  {budgetSummary.activeBudgets}
                </p>
              </div>
              <TrendingUp className="w-8 h-8 text-positive-ink" />
            </div>
          </div>

          <div className="bg-surface rounded-lg p-6 border border-border">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-ink-muted">Over Budget</p>
                <p className="text-2xl font-bold text-negative-ink">
                  {budgetSummary.exceededBudgets}
                </p>
              </div>
              <AlertTriangle className="w-8 h-8 text-negative-ink" />
            </div>
          </div>

          <div className="bg-surface rounded-lg p-6 border border-border">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-ink-muted">Avg. Adherence</p>
                <p className="text-2xl font-bold text-ink">
                  {Math.round(budgetSummary.averageAdherence)}%
                </p>
              </div>
              <PieChart className="w-8 h-8 text-primary-ink" />
            </div>
          </div>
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
              className={`flex items-center gap-2 px-4 py-2 rounded-lg border transition-colors whitespace-nowrap ${
                isActive
                  ? "bg-primary-tint border-primary text-primary-ink"
                  : "bg-surface border-border text-ink-muted hover:bg-surface-sunken"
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
        <div className="bg-surface rounded-lg border border-border p-12 text-center">
          <Target className="w-16 h-16 text-ink-subtle mx-auto mb-4" />
          <h3 className="text-lg font-medium text-ink mb-2">
            {filter === "all" ? "No budgets yet" : `No ${filter} budgets`}
          </h3>
          <p className="text-ink-muted mb-6">
            {filter === "all"
              ? "Create your first budget to start tracking your spending"
              : `You don't have any ${filter} budgets right now`}
          </p>
          {filter === "all" && (
            <button
              onClick={() => setIsCreateModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-primary-ink text-surface rounded-lg hover:bg-primary-ink transition-colors"
            >
              <Plus className="w-4 h-4" />
              Create Your First Budget
            </button>
          )}
        </div>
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
