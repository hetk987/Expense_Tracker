import { prisma } from './prismaClient';
import { OWNER_ID } from './owner';
import { Budget, BudgetProgress, BudgetAlert, BudgetSummary, CreateBudgetRequest, PlaidTransaction } from '@/types';
import { filterOutCreditCardPaymentsPartial } from './chartUtils';
import { addWeeks, addMonths, addYears, differenceInDays, differenceInWeeks, differenceInMonths, differenceInYears } from 'date-fns';
import { EmailService } from './emailService';

export class BudgetService {
    /**
     * Creates a new budget
     */
    static async createBudget(userId: string, budgetData: CreateBudgetRequest): Promise<Budget> {
        const budget = await prisma.budget.create({
            data: {
                userId: OWNER_ID,
                name: budgetData.name,
                budgetType: budgetData.budgetType,
                targetValue: budgetData.targetValue,
                merchantName: budgetData.merchantName,
                accountId: budgetData.accountId,
                amount: budgetData.amount,
                period: budgetData.period,
                startDate: new Date(budgetData.startDate),
                endDate: budgetData.endDate ? new Date(budgetData.endDate) : undefined,
                alertThreshold: budgetData.alertThreshold || 80,
            },
            include: {
                account: true,
                alerts: true,
            },
        });

        return BudgetService.convertPrismaBudget(budget);
    }

    /**
     * Gets all budgets
     */
    static async getBudgets(userId: string, filters?: { budgetType?: string; isActive?: boolean }): Promise<Budget[]> {
        const where: any = { userId: OWNER_ID };

        if (filters?.budgetType) {
            where.budgetType = filters.budgetType;
        }

        if (filters?.isActive !== undefined) {
            where.isActive = filters.isActive;
        }

        const budgets = await prisma.budget.findMany({
            where,
            include: {
                account: true,
                alerts: {
                    orderBy: { triggeredAt: 'desc' },
                    take: 5,
                },
            },
            orderBy: { createdAt: 'desc' },
        });

        return budgets.map(BudgetService.convertPrismaBudget);
    }

    /**
     * Gets a specific budget by ID
     */
    static async getBudgetById(budgetId: string, userId: string): Promise<Budget | null> {
        const budget = await prisma.budget.findFirst({
            where: { id: budgetId, userId: OWNER_ID },
            include: {
                account: true,
                alerts: {
                    orderBy: { triggeredAt: 'desc' },
                },
            },
        });

        return budget ? BudgetService.convertPrismaBudget(budget) : null;
    }

    /**
     * Updates a budget
     */
    static async updateBudget(budgetId: string, userId: string, updates: Partial<CreateBudgetRequest>): Promise<Budget | null> {
        // First verify the budget exists
        const existingBudget = await prisma.budget.findFirst({
            where: { id: budgetId, userId: OWNER_ID },
        });

        if (!existingBudget) {
            return null;
        }

        // Build update data object, only including fields that are explicitly provided (not undefined)
        const updateData: any = {
            updatedAt: new Date(),
        };

        // Only include fields that are explicitly provided (not undefined)
        if (updates.name !== undefined) updateData.name = updates.name;
        if (updates.budgetType !== undefined) updateData.budgetType = updates.budgetType;
        if (updates.targetValue !== undefined) updateData.targetValue = updates.targetValue;
        if (updates.merchantName !== undefined) updateData.merchantName = updates.merchantName;
        if (updates.accountId !== undefined) updateData.accountId = updates.accountId;
        if (updates.amount !== undefined) updateData.amount = updates.amount;
        if (updates.period !== undefined) updateData.period = updates.period;
        if (updates.startDate !== undefined) updateData.startDate = new Date(updates.startDate);
        if (updates.endDate !== undefined) {
            updateData.endDate = updates.endDate ? new Date(updates.endDate) : null;
        }
        // Handle isActive if provided (even though it's not in CreateBudgetRequest type)
        if ('isActive' in updates && updates.isActive !== undefined) {
            updateData.isActive = (updates as any).isActive;
        }
        if (updates.alertThreshold !== undefined) updateData.alertThreshold = updates.alertThreshold;

        try {
            // Use only id in where clause since it's the unique field
            await prisma.budget.update({
                where: { id: budgetId },
                data: updateData,
            });

            return await this.getBudgetById(budgetId, userId);
        } catch (error: any) {
            // If budget not found, Prisma throws P2025
            if (error.code === 'P2025') {
                return null;
            }
            throw error;
        }
    }

    /**
     * Deletes a budget
     */
    static async deleteBudget(budgetId: string, userId: string): Promise<boolean> {
        const result = await prisma.budget.delete({
            where: { id: budgetId, userId: OWNER_ID },
        });

        return result !== null;
    }

    /**
     * Calculates budget progress and spending
     */
    static async calculateBudgetProgress(budgetId: string, userId: string): Promise<BudgetProgress | null> {
        const budget = await this.getBudgetById(budgetId, userId);
        if (!budget) return null;

        const { startDate, endDate } = this.getBudgetPeriodDates(budget);

        const transactions = await this.calculateSpentAmount(budget, startDate, endDate);
        const spent = transactions.reduce((sum, t) => sum + Math.abs(t.amount), 0);
        const remaining = budget.amount - spent;
        const percentage = budget.amount > 0 ? (spent / budget.amount) * 100 : 0;
        const daysRemaining = differenceInDays(endDate, new Date());
        const isOverBudget = spent > budget.amount;
        const projectedSpend = transactions.reduce((sum, t) => sum + Math.abs(t.amount), 0);

        return {
            budget,
            spent,
            remaining,
            percentage,
            daysRemaining: Math.max(0, daysRemaining),
            isOverBudget,
            projectedSpend,
            transactions,
        };
    }

    /**
     * Gets budget progress for all budgets
     */
    static async getAllBudgetProgress(userId: string): Promise<BudgetProgress[]> {
        const budgets = await this.getBudgets(userId, { isActive: true });
        const progressPromises = budgets.map(budget =>
            this.calculateBudgetProgress(budget.id, userId)
        );

        const results = await Promise.all(progressPromises);
        return results.filter((progress): progress is BudgetProgress => progress !== null);
    }

    /**
     * Gets budget summary statistics
     */
    static async getBudgetSummary(userId: string): Promise<BudgetSummary> {
        const budgets = await this.getBudgets(userId);
        const progressList = await this.getAllBudgetProgress(userId);

        const activeBudgets = budgets.filter(b => b.isActive).length;
        const exceededBudgets = progressList.filter(p => p.isOverBudget).length;
        const totalBudgetAmount = budgets.reduce((sum, b) => sum + b.amount, 0);
        const totalSpent = progressList.reduce((sum, p) => sum + p.spent, 0);
        const averageAdherence = progressList.length > 0
            ? progressList.reduce((sum, p) => sum + (p.percentage > 100 ? 0 : 100), 0) / progressList.length
            : 0;

        return {
            totalBudgets: budgets.length,
            activeBudgets,
            exceededBudgets,
            totalBudgetAmount,
            totalSpent,
            averageAdherence,
        };
    }

    /**
     * Checks for budget alerts and creates them if needed
     */
    static async checkBudgetAlerts(userId: string, userEmail?: string, userName?: string): Promise<BudgetAlert[]> {
        const progressList = await this.getAllBudgetProgress(userId);
        const newAlerts: BudgetAlert[] = [];
        const emailService = new EmailService();

        for (const progress of progressList) {
            const budget = progress.budget;
            const percentage = progress.percentage;

            // Check if we need to create alerts
            let alertType: "WARNING" | "EXCEEDED" | "APPROACHING" | null = null;

            if (percentage >= 100) {
                alertType = "EXCEEDED";
            } else if (percentage >= budget.alertThreshold) {
                alertType = "WARNING";
            } else if (percentage >= budget.alertThreshold - 10) {
                alertType = "APPROACHING";
            }

            if (alertType) {
                // Check if we already have a recent alert of this type
                const recentAlert = await prisma.budgetAlert.findFirst({
                    where: {
                        budgetId: budget.id,
                        alertType,
                        triggeredAt: {
                            gte: new Date(Date.now() - 24 * 60 * 60 * 1000), // Last 24 hours
                        },
                    },
                });

                if (!recentAlert) {
                    const alert = await prisma.budgetAlert.create({
                        data: {
                            budgetId: budget.id,
                            alertType,
                            amount: progress.spent,
                            percentage: Math.round(percentage),
                        },
                        include: {
                            budget: true,
                        },
                    });

                    const convertedAlert = BudgetService.convertPrismaAlert(alert);
                    newAlerts.push(convertedAlert);

                    // Send email notification if email and name are provided
                    if (userEmail && userName) {
                        try {
                            await emailService.sendBudgetAlert(userEmail, userName, progress, alertType);
                            console.log(`Budget alert email sent to ${userEmail} for budget: ${budget.name}`);
                        } catch (error) {
                            console.error(`Failed to send budget alert email:`, error);
                        }
                    }
                }
            }
        }

        return newAlerts;
    }

    /**
     * Gets unread budget alerts
     */
    static async getUnreadAlerts(userId: string): Promise<BudgetAlert[]> {
        const alerts = await prisma.budgetAlert.findMany({
            where: {
                budget: { userId: OWNER_ID },
                isRead: false,
            },
            include: {
                budget: true,
            },
            orderBy: { triggeredAt: 'desc' },
        });

        return alerts.map(BudgetService.convertPrismaAlert);
    }

    /**
     * Marks an alert as read
     */
    static async markAlertAsRead(alertId: string, userId: string): Promise<boolean> {
        const result = await prisma.budgetAlert.updateMany({
            where: {
                id: alertId,
                budget: { userId: OWNER_ID },
            },
            data: { isRead: true },
        });

        return result.count > 0;
    }

    /**
     * Deletes budget alerts
     */
    static async deleteBudgetAlerts(budgetId: string): Promise<boolean> {
        const result = await prisma.budgetAlert.deleteMany({
            where: { budgetId },
        });
        return result.count > 0;
    }

    /**
     * Resends email for an existing alert
     */
    static async resendAlertEmail(
        alertId: string,
        userId: string,
        userEmail: string,
        userName: string
    ): Promise<boolean> {
        try {
            // Get the alert with budget info
            const alert = await prisma.budgetAlert.findFirst({
                where: {
                    id: alertId,
                    budget: { userId: OWNER_ID },
                },
                include: {
                    budget: true,
                },
            });

            if (!alert) {
                return false;
            }

            // Get current budget progress
            const progress = await this.calculateBudgetProgress(alert.budgetId, userId);
            if (!progress) {
                return false;
            }

            // Send email using EmailService
            const emailService = new EmailService();
            const alertType = alert.alertType as 'WARNING' | 'EXCEEDED' | 'APPROACHING';

            const emailSent = await emailService.sendBudgetAlert(
                userEmail,
                userName,
                progress,
                alertType
            );

            if (emailSent) {
                console.log(`Alert email resent to ${userEmail} for budget: ${alert.budget.name}`);
            }

            return emailSent;
        } catch (error) {
            console.error('Error resending alert email:', error);
            return false;
        }
    }

    /**
     * Send weekly budget summary email
     */
    static async sendWeeklySummary(userId: string, userEmail: string, userName: string): Promise<boolean> {
        try {
            const progressList = await this.getAllBudgetProgress(userId);
            if (progressList.length === 0) {
                console.log('No budgets found for weekly summary');
                return false;
            }

            const emailService = new EmailService();
            const success = await emailService.sendWeeklyBudgetSummary(userEmail, userName, progressList);

            if (success) {
                console.log(`Weekly budget summary sent to ${userEmail}`);
            }

            return success;
        } catch (error) {
            console.error('Error sending weekly budget summary:', error);
            return false;
        }
    }

    /**
     * Helper: Calculate spent amount for a budget
     */
    private static async calculateSpentAmount(budget: Budget, startDate: Date, endDate: Date): Promise<PlaidTransaction[]> {
        let where: any = {
            date: { gte: startDate, lte: endDate },
            amount: { gt: 0 }, // Only expenses
        };

        // Apply budget-specific filters
        switch (budget.budgetType) {
            case 'CATEGORY':
                where.category = budget.targetValue;
                break;
            case 'MERCHANT':
                where.merchantName = { contains: budget.merchantName, mode: 'insensitive' };
                break;
            case 'ACCOUNT':
                where.accountId = budget.accountId;
                break;
            // 'TOTAL' includes all transactions (no additional filter)
        }

        const transactions = await prisma.plaidTransaction.findMany({
            where,
            select: { amount: true, name: true, merchantName: true, category: true },
        });

        // Convert Decimal amounts to numbers for compatibility with filterOutCreditCardPaymentsPartial
        const transactionsWithNumbers = transactions.map(t => ({
            ...t,
            amount: Number(t.amount)
        }));

        // Filter out credit card payments
        const filteredTransactions = filterOutCreditCardPaymentsPartial(transactionsWithNumbers);

        return filteredTransactions as PlaidTransaction[];
    }

    /**
     * Helper: Get budget period start and end dates
     * For recurring budgets (WEEKLY, MONTHLY, YEARLY), calculates the current active period
     * based on the original start date. For CUSTOM periods, uses explicit start/end dates.
     */
    private static getBudgetPeriodDates(budget: Budget): { startDate: Date; endDate: Date } {
        const originalStartDate = new Date(budget.startDate);
        let startDate: Date;
        let endDate: Date;

        // CUSTOM periods remain one-time budgets with explicit dates
        if (budget.period === 'CUSTOM' && budget.endDate) {
            return {
                startDate: originalStartDate,
                endDate: new Date(budget.endDate)
            };
        }

        // Calculate current period for recurring budgets (WEEKLY, MONTHLY, YEARLY)
        const now = new Date();

        switch (budget.period) {
            case 'WEEKLY':
                // Find which week we're in since original start
                const weeksSinceStart = differenceInWeeks(now, originalStartDate);
                startDate = addWeeks(originalStartDate, weeksSinceStart);
                endDate = addWeeks(startDate, 1);
                break;
            case 'MONTHLY':
                // Find which month we're in since original start
                const monthsSinceStart = differenceInMonths(now, originalStartDate);
                startDate = addMonths(originalStartDate, monthsSinceStart);
                endDate = addMonths(startDate, 1);
                break;
            case 'YEARLY':
                // Find which year we're in since original start
                const yearsSinceStart = differenceInYears(now, originalStartDate);
                startDate = addYears(originalStartDate, yearsSinceStart);
                endDate = addYears(startDate, 1);
                break;
            default:
                // Fallback to monthly calculation
                const monthsSinceStartFallback = differenceInMonths(now, originalStartDate);
                startDate = addMonths(originalStartDate, monthsSinceStartFallback);
                endDate = addMonths(startDate, 1);
        }

        return { startDate, endDate };
    }

    /**
     * Helper: Convert Prisma Budget to our Budget interface
     */
    private static convertPrismaBudget(budget: any): Budget {
        return {
            id: budget.id,
            userId: budget.userId,
            name: budget.name,
            budgetType: budget.budgetType,
            targetValue: budget.targetValue,
            merchantName: budget.merchantName,
            accountId: budget.accountId,
            amount: Number(budget.amount),
            period: budget.period,
            startDate: budget.startDate.toISOString(),
            endDate: budget.endDate?.toISOString(),
            isActive: budget.isActive,
            alertThreshold: budget.alertThreshold,
            createdAt: budget.createdAt.toISOString(),
            updatedAt: budget.updatedAt.toISOString(),
            account: budget.account ? {
                id: budget.account.id,
                plaidAccountId: budget.account.plaidAccountId,
                name: budget.account.name,
                mask: budget.account.mask,
                type: budget.account.type,
                subtype: budget.account.subtype,
                institutionId: budget.account.institutionId,
                color: budget.account.color,
                createdAt: budget.account.createdAt.toISOString(),
                updatedAt: budget.account.updatedAt.toISOString(),
            } : undefined,
            alerts: budget.alerts?.map(BudgetService.convertPrismaAlert),
        };
    }

    /**
     * Helper: Convert Prisma BudgetAlert to our BudgetAlert interface
     */
    private static convertPrismaAlert(alert: any): BudgetAlert {
        return {
            id: alert.id,
            budgetId: alert.budgetId,
            alertType: alert.alertType,
            triggeredAt: alert.triggeredAt.toISOString(),
            amount: Number(alert.amount),
            percentage: alert.percentage,
            isRead: alert.isRead,
            budget: alert.budget ? BudgetService.convertPrismaBudget(alert.budget) : undefined,
        };
    }
}
