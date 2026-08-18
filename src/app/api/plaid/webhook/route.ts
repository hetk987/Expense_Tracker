import { NextRequest, NextResponse } from 'next/server';
import { PlaidService } from '@/lib/plaidService';
import { BudgetService } from '@/lib/budgetService';
import { OWNER_ID, OWNER_EMAIL, OWNER_NAME } from '@/lib/owner';

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        await PlaidService.handleWebhook(body);

        // Automatically check for budget alerts after webhook transaction updates
        try {
            await BudgetService.checkBudgetAlerts(OWNER_ID, OWNER_EMAIL, OWNER_NAME);
        } catch (alertError) {
            // Log but don't fail the webhook processing if alert check fails
            console.error('Error checking alerts after webhook processing:', alertError);
        }

        return NextResponse.json({ message: 'Webhook processed successfully' });
    } catch (error) {
        console.error('Webhook Error:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
} 