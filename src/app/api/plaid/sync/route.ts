import { NextRequest, NextResponse } from "next/server";
import { PlaidService } from "@/lib/plaidService";
import { BudgetService } from "@/lib/budgetService";
import { ownerOnly, OWNER_ID, OWNER_EMAIL, OWNER_NAME } from "@/lib/owner";

// A first sync replays an Item's full history (up to two years).
export const maxDuration = 60;

/**
 * Body (optional): { itemId } — our PlaidItem.id — to sync one Item, e.g.
 * right after repairing its login in Link update mode.
 *
 * Responds 200 with the per-Item summary even when some Items failed; `ok` is
 * false then and each failed Item carries its error.
 */
export async function POST(request: NextRequest) {
  const unauthorized = await ownerOnly();
  if (unauthorized) return unauthorized;

  try {
    const body = await request.json().catch(() => ({}));
    const itemId =
      typeof body?.itemId === "string" && body.itemId ? body.itemId : undefined;

    const summary = await PlaidService.syncTransactions(itemId);

    // Automatically check for budget alerts after transaction sync
    try {
      await BudgetService.checkBudgetAlerts(OWNER_ID, OWNER_EMAIL, OWNER_NAME);
    } catch (alertError) {
      // Log but don't fail the sync if alert check fails
      console.error(
        "Error checking alerts after transaction sync:",
        alertError,
      );
    }

    return NextResponse.json(summary);
  } catch (error) {
    console.error("Error syncing transactions:", error);
    return NextResponse.json(
      { error: "Failed to sync transactions" },
      { status: 500 },
    );
  }
}
