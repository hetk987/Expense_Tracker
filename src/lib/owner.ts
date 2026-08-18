import { auth } from '@clerk/nextjs/server';

export const OWNER_ID = process.env.OWNER_USER_ID!;
export const OWNER_EMAIL = process.env.OWNER_EMAIL!;
export const OWNER_NAME = process.env.OWNER_NAME ?? 'Het';

/**
 * Confirms the signed-in Clerk user is the app's single owner.
 * Throws for anyone else, including unauthenticated requests.
 */
export async function requireOwner(): Promise<string> {
    const { userId } = await auth();
    if (!userId || userId !== OWNER_ID) {
        throw new Error('Unauthorized');
    }
    return userId;
}
