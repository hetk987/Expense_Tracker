-- DropForeignKey
ALTER TABLE "PlaidAccount" DROP CONSTRAINT "PlaidAccount_linkTokenId_fkey";

-- AlterTable
ALTER TABLE "PlaidAccount" ADD COLUMN     "itemRef" TEXT,
ADD COLUMN     "officialName" TEXT,
ALTER COLUMN "linkTokenId" DROP NOT NULL,
ALTER COLUMN "accessToken" DROP NOT NULL;

-- AlterTable
ALTER TABLE "PlaidTransaction" ADD COLUMN     "authorizedDate" DATE,
ADD COLUMN     "city" TEXT,
ADD COLUMN     "counterparties" JSONB,
ADD COLUMN     "merchantCategoryCode" TEXT,
ADD COLUMN     "merchantEntityId" TEXT,
ADD COLUMN     "pendingTransactionId" TEXT,
ADD COLUMN     "pfcConfidence" TEXT,
ADD COLUMN     "pfcDetailed" TEXT,
ADD COLUMN     "pfcPrimary" TEXT,
ADD COLUMN     "region" TEXT,
ADD COLUMN     "storeNumber" TEXT,
ADD COLUMN     "userEditedAt" TIMESTAMP(3),
ADD COLUMN     "website" TEXT;

-- CreateTable
CREATE TABLE "PlaidItem" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "accessToken" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "institutionName" TEXT,
    "cursor" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OK',
    "errorCode" TEXT,
    "lastSyncedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlaidItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PlaidItem_itemId_key" ON "PlaidItem"("itemId");

-- CreateIndex
CREATE INDEX "PlaidAccount_itemRef_idx" ON "PlaidAccount"("itemRef");

-- CreateIndex
CREATE INDEX "PlaidTransaction_merchantCategoryCode_idx" ON "PlaidTransaction"("merchantCategoryCode");

-- CreateIndex
CREATE INDEX "PlaidTransaction_merchantEntityId_idx" ON "PlaidTransaction"("merchantEntityId");

-- CreateIndex
CREATE INDEX "PlaidTransaction_website_idx" ON "PlaidTransaction"("website");

-- CreateIndex
CREATE INDEX "PlaidTransaction_pfcDetailed_idx" ON "PlaidTransaction"("pfcDetailed");

-- AddForeignKey
ALTER TABLE "PlaidAccount" ADD CONSTRAINT "PlaidAccount_itemRef_fkey" FOREIGN KEY ("itemRef") REFERENCES "PlaidItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlaidAccount" ADD CONSTRAINT "PlaidAccount_linkTokenId_fkey" FOREIGN KEY ("linkTokenId") REFERENCES "PlaidLinkToken"("id") ON DELETE SET NULL ON UPDATE CASCADE;

