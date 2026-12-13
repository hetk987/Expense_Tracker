import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

export const OWNER_ID = process.env.OWNER_USER_ID!;
export const OWNER_EMAIL = process.env.OWNER_EMAIL!;
export const OWNER_NAME = process.env.OWNER_NAME ?? "Het";

/**
 * Confirms the signed-in Clerk user is the app's single owner.
 * Throws for anyone else, including unauthenticated requests.
 */
export async function requireOwner(): Promise<string> {
  const { userId } = await auth();
  if (!userId || !OWNER_ID || userId !== OWNER_ID) {
    throw new Error("Unauthorized");
  }
  return userId;
}

/**
 * Route-handler form of requireOwner. The middleware only checks that someone
 * is signed in; every non-public API route must also call this.
 * Returns a 401 response to send back, or null when the caller is the owner.
 */
export async function ownerOnly(): Promise<NextResponse | null> {
  try {
    await requireOwner();
    return null;
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
}
