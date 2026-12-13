import { NextRequest, NextResponse } from "next/server";
import { PlaidService } from "@/lib/plaidService";
import { BudgetService } from "@/lib/budgetService";
import { verifyPlaidWebhook } from "@/lib/plaidWebhook";
import { OWNER_ID, OWNER_EMAIL, OWNER_NAME } from "@/lib/owner";

export const maxDuration = 60;

/**
 * Public (no Clerk session) — so every request must carry a valid
 * Plaid-Verification JWT over the exact raw body, or it is rejected.
 */
export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const verified = await verifyPlaidWebhook(
    rawBody,
    request.headers.get("plaid-verification"),
  );
  if (!verified) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = JSON.parse(rawBody);
    const { synced } = await PlaidService.handleWebhook(body);

    if (synced) {
      try {
        await BudgetService.checkBudgetAlerts(
          OWNER_ID,
          OWNER_EMAIL,
          OWNER_NAME,
        );
      } catch (alertError) {
        // Log but don't fail the webhook processing if alert check fails
        console.error(
          "Error checking alerts after webhook processing:",
          alertError,
        );
      }
    }

    return NextResponse.json({ message: "Webhook processed successfully" });
  } catch (error) {
    console.error("Webhook Error:", error);
    // Non-2xx makes Plaid retry the delivery.
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
