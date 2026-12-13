-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "PlaidAccount" (
    "id" TEXT NOT NULL,
    "plaidAccountId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mask" TEXT,
    "type" TEXT NOT NULL,
    "subtype" TEXT,
    "institutionId" TEXT NOT NULL,
    "linkTokenId" TEXT NOT NULL,
    "accessToken" TEXT NOT NULL,
    "color" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlaidAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlaidTransaction" (
    "id" TEXT NOT NULL,
    "plaidTransactionId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "date" TIMESTAMP(3) NOT NULL,
    "name" TEXT NOT NULL,
    "merchantName" TEXT,
    "category" TEXT NOT NULL,
    "categoryIcon" TEXT,
    "pending" BOOLEAN NOT NULL DEFAULT false,
    "paymentChannel" TEXT,
    "transactionType" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlaidTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlaidLinkToken" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlaidLinkToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Budget" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "budgetType" TEXT NOT NULL,
    "targetValue" TEXT,
    "merchantName" TEXT,
    "accountId" TEXT,
    "amount" DECIMAL(12,2) NOT NULL,
    "period" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "alertThreshold" INTEGER NOT NULL DEFAULT 80,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Budget_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BudgetAlert" (
    "id" TEXT NOT NULL,
    "budgetId" TEXT NOT NULL,
    "alertType" TEXT NOT NULL,
    "triggeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "amount" DECIMAL(12,2) NOT NULL,
    "percentage" INTEGER NOT NULL,
    "isRead" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "BudgetAlert_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PlaidAccount_plaidAccountId_key" ON "PlaidAccount"("plaidAccountId");

-- CreateIndex
CREATE INDEX "PlaidAccount_plaidAccountId_idx" ON "PlaidAccount"("plaidAccountId");

-- CreateIndex
CREATE INDEX "PlaidAccount_institutionId_idx" ON "PlaidAccount"("institutionId");

-- CreateIndex
CREATE UNIQUE INDEX "PlaidTransaction_plaidTransactionId_key" ON "PlaidTransaction"("plaidTransactionId");

-- CreateIndex
CREATE INDEX "PlaidTransaction_accountId_idx" ON "PlaidTransaction"("accountId");

-- CreateIndex
CREATE INDEX "PlaidTransaction_date_idx" ON "PlaidTransaction"("date");

-- CreateIndex
CREATE INDEX "PlaidTransaction_pending_idx" ON "PlaidTransaction"("pending");

-- CreateIndex
CREATE INDEX "PlaidTransaction_accountId_date_idx" ON "PlaidTransaction"("accountId", "date");

-- CreateIndex
CREATE INDEX "PlaidTransaction_category_amount_idx" ON "PlaidTransaction"("category", "amount");

-- CreateIndex
CREATE INDEX "PlaidTransaction_accountId_category_idx" ON "PlaidTransaction"("accountId", "category");

-- CreateIndex
CREATE INDEX "PlaidTransaction_date_pending_idx" ON "PlaidTransaction"("date", "pending");

-- CreateIndex
CREATE INDEX "PlaidTransaction_name_idx" ON "PlaidTransaction"("name");

-- CreateIndex
CREATE INDEX "PlaidTransaction_merchantName_idx" ON "PlaidTransaction"("merchantName");

-- CreateIndex
CREATE UNIQUE INDEX "PlaidLinkToken_token_key" ON "PlaidLinkToken"("token");

-- CreateIndex
CREATE INDEX "PlaidLinkToken_token_idx" ON "PlaidLinkToken"("token");

-- CreateIndex
CREATE INDEX "PlaidLinkToken_expiresAt_idx" ON "PlaidLinkToken"("expiresAt");

-- CreateIndex
CREATE INDEX "Budget_userId_idx" ON "Budget"("userId");

-- CreateIndex
CREATE INDEX "Budget_budgetType_idx" ON "Budget"("budgetType");

-- CreateIndex
CREATE INDEX "Budget_targetValue_idx" ON "Budget"("targetValue");

-- CreateIndex
CREATE INDEX "Budget_merchantName_idx" ON "Budget"("merchantName");

-- CreateIndex
CREATE INDEX "Budget_startDate_endDate_idx" ON "Budget"("startDate", "endDate");

-- CreateIndex
CREATE INDEX "BudgetAlert_budgetId_idx" ON "BudgetAlert"("budgetId");

-- CreateIndex
CREATE INDEX "BudgetAlert_triggeredAt_idx" ON "BudgetAlert"("triggeredAt");

-- AddForeignKey
ALTER TABLE "PlaidAccount" ADD CONSTRAINT "PlaidAccount_linkTokenId_fkey" FOREIGN KEY ("linkTokenId") REFERENCES "PlaidLinkToken"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlaidTransaction" ADD CONSTRAINT "PlaidTransaction_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "PlaidAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Budget" ADD CONSTRAINT "Budget_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "PlaidAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BudgetAlert" ADD CONSTRAINT "BudgetAlert_budgetId_fkey" FOREIGN KEY ("budgetId") REFERENCES "Budget"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

