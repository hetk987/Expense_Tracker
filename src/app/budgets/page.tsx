"use client";

import AuthWrapper from "@/components/AuthWrapper";
import BudgetDashboard from "@/components/budget/BudgetDashboard";
import PageHeader from "@/components/ui/page-header";

export default function BudgetsPage() {
    return (
        <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
            <AuthWrapper>
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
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
