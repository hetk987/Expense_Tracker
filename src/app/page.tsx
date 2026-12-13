import { getDashboardData } from "@/app/actions";
import AuthWrapper from "@/components/AuthWrapper";
import DashboardClient from "@/components/DashboardClient";
import { ANALYTICS_TRANSACTION_LIMIT, getCurrentYearRange } from "@/lib/utils";

// Per-request, owner-only data: never prerender.
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  let initialData = null;
  try {
    const result = await getDashboardData({
      limit: ANALYTICS_TRANSACTION_LIMIT,
      ...getCurrentYearRange(),
    });
    if (result && !("error" in result)) {
      initialData = result;
    }
  } catch {
    initialData = null;
  }

  return (
    <AuthWrapper>
      <DashboardClient initialData={initialData} />
    </AuthWrapper>
  );
}
