import { NextResponse } from "next/server";
import { PlaidService } from "@/lib/plaidService";
import { ownerOnly } from "@/lib/owner";

export async function GET() {
  const unauthorized = await ownerOnly();
  if (unauthorized) return unauthorized;

  try {
    const accounts = await PlaidService.getAccounts();
    return NextResponse.json(accounts);
  } catch (error) {
    console.error("Error getting accounts:", error);
    return NextResponse.json(
      { error: "Failed to get accounts" },
      { status: 500 },
    );
  }
}
