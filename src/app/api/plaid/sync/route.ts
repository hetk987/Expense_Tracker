import { NextRequest, NextResponse } from 'next/server';
import { PlaidService } from '@/lib/plaidService';
import { BudgetService } from '@/lib/budgetService';
import { OWNER_ID, OWNER_EMAIL, OWNER_NAME } from '@/lib/owner';

export async function POST(request: NextRequest) {
    try {
        await PlaidService.syncTransactions();

        // Automatically check for budget alerts after transaction sync
        try {
            await BudgetService.checkBudgetAlerts(OWNER_ID, OWNER_EMAIL, OWNER_NAME);
        } catch (alertError) {
            // Log but don't fail the sync if alert check fails
            console.error('Error checking alerts after transaction sync:', alertError);
        }

        return NextResponse.json({ message: 'Transaction sync completed' });
    } catch (error) {
        console.error('Error syncing transactions:', error);
        return NextResponse.json(
            { error: 'Failed to sync transactions' },
            { status: 500 }
        );
    }
} 