import { NextRequest, NextResponse } from "next/server";
import { PlaidService } from "@/lib/plaidService";
import { ownerOnly } from "@/lib/owner";

export async function DELETE(request: NextRequest) {
  const unauthorized = await ownerOnly();
  if (unauthorized) return unauthorized;

  const accountId = request.nextUrl.searchParams.get("accountId");
  if (!accountId) {
    return NextResponse.json(
      { error: "accountId parameter is required" },
      { status: 400 },
    );
  }

  try {
    const result = await PlaidService.unlinkAccount(accountId);
    return NextResponse.json(result);
  } catch (error) {
    console.error("Error unlinking account:", error);
    return NextResponse.json(
      {
        error: "Failed to unlink account",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 },
    );
  }
}
