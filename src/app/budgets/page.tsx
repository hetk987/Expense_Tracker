"use client";

import AuthWrapper from "@/components/AuthWrapper";
import BudgetDashboard from "@/components/budget/BudgetDashboard";
import PageHeader from "@/components/ui/page-header";

export default function BudgetsPage() {
  return (
    <div className="">
      <AuthWrapper>
        <div className="mx-auto w-full max-w-6xl px-5 sm:px-8 py-2">
          <PageHeader
            title="Budgets"
            description="Track spending against your goals"
          />

          <BudgetDashboard className="mt-8" />
        </div>
      </AuthWrapper>
    </div>
  );
}
