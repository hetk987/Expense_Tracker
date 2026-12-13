import { NextRequest, NextResponse } from "next/server";
import { PlaidService } from "@/lib/plaidService";
import { ownerOnly } from "@/lib/owner";
import { plaidErrorMessage } from "@/lib/plaidClient";

/**
 * Body (optional): { itemId } — our PlaidItem.id. When given, the token opens
 * Link in update mode to repair that login instead of linking a new card.
 */
export async function POST(request: NextRequest) {
  const unauthorized = await ownerOnly();
  if (unauthorized) return unauthorized;

  try {
    const body = await request.json().catch(() => ({}));
    const itemId =
      typeof body?.itemId === "string" && body.itemId ? body.itemId : undefined;

    const linkToken = await PlaidService.createLinkToken(itemId);
    return NextResponse.json({ link_token: linkToken });
  } catch (error) {
    console.error("Error creating link token:", plaidErrorMessage(error));
    return NextResponse.json(
      { error: "Failed to create link token" },
      { status: 500 },
    );
  }
}
