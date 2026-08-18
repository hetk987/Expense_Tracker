import { NextRequest, NextResponse } from 'next/server';
import { verifyCronSecret } from '@/lib/cronAuth';
import { BudgetService } from '@/lib/budgetService';
import { EmailService } from '@/lib/emailService';
import { OWNER_ID, OWNER_EMAIL, OWNER_NAME } from '@/lib/owner';

/**
 * Daily cron: checks budget alerts and emails the owner if any are triggered.
 */
async function handleRequest(request: NextRequest) {
    const authError = verifyCronSecret(request);
    if (authError) return authError;

    if (!EmailService.isConfigured()) {
        return NextResponse.json({
            success: false,
            message: 'Email service not configured. Set RESEND_API_KEY.',
        });
    }

    const alerts = await BudgetService.checkBudgetAlerts(OWNER_ID, OWNER_EMAIL, OWNER_NAME);

    return NextResponse.json({ success: true, alertsTriggered: alerts.length });
}

// Vercel Cron uses GET requests by default, but we also allow POST for manual triggering.
export async function GET(request: NextRequest) {
    return handleRequest(request);
}

export async function POST(request: NextRequest) {
    return handleRequest(request);
}
