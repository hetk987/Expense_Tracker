import { NextRequest, NextResponse } from 'next/server';

/**
 * Verifies the CRON_SECRET on an inbound cron request.
 * Vercel Cron sends it as `Authorization: Bearer <secret>`; a `?secret=` query
 * param is also accepted for manual triggering, but avoid it for the real
 * schedule since query params land in access logs.
 */
export function verifyCronSecret(request: NextRequest): NextResponse | null {
    const authHeader = request.headers.get('authorization');
    const bearerSecret = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;
    const secret = bearerSecret || request.nextUrl.searchParams.get('secret');

    if (!secret || secret !== process.env.CRON_SECRET) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    return null;
}
