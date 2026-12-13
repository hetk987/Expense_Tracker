import { NextRequest, NextResponse } from "next/server";
import { PlaidService } from "@/lib/plaidService";
import { ownerOnly } from "@/lib/owner";
import { plaidErrorMessage } from "@/lib/plaidClient";

// Linking runs a first sync, which can take a while for a large history.
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const unauthorized = await ownerOnly();
  if (unauthorized) return unauthorized;

  try {
    const body = await request.json().catch(() => ({}));
    const publicToken = body?.public_token;

    if (typeof publicToken !== "string" || !publicToken) {
      return NextResponse.json(
        { error: "Public token is required" },
        { status: 400 },
      );
    }

    // Response holds client-safe account fields only — no access token.
    const result = await PlaidService.exchangePublicToken(publicToken);
    return NextResponse.json(result);
  } catch (error) {
    console.error("Error exchanging public token:", plaidErrorMessage(error));
    return NextResponse.json(
      { error: "Failed to exchange public token" },
      { status: 500 },
    );
  }
}
