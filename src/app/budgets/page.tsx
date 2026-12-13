"use client";

import AuthWrapper from "@/components/AuthWrapper";
import BudgetDashboard from "@/components/budget/BudgetDashboard";
import PageHeader from "@/components/ui/page-header";
import { Container } from "@/components/ui/container";

export default function BudgetsPage() {
  return (
    <AuthWrapper>
      <PageHeader
        title="Budgets"
        description="Track spending against your goals"
      />
      <Container className="pb-20">
        <BudgetDashboard />
      </Container>
    </AuthWrapper>
  );
}
