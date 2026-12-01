-- AlterTable : les tags deviennent deux champs à valeur unique
ALTER TABLE "Subscription" ADD COLUMN     "paidVia" TEXT,
ADD COLUMN     "store" TEXT;

-- Reprise des données : un tag contenant « paypal » -> paidVia = 'PayPal' ; les autres tags -> store (séparés par « , »)
UPDATE "Subscription" SET "paidVia" = 'PayPal' WHERE "tags" ~* 'paypal';
UPDATE "Subscription" SET "store" = NULLIF(array_to_string(ARRAY(
  SELECT btrim(t) FROM unnest(string_to_array("tags", ',')) AS t
  WHERE btrim(t) <> '' AND btrim(t) !~* 'paypal'
), ', '), '')
WHERE "tags" IS NOT NULL;

ALTER TABLE "Subscription" DROP COLUMN "tags";

-- AlterTable
ALTER TABLE "EmailAddress" ADD COLUMN     "category" TEXT;

-- CreateTable
CREATE TABLE "Budget" (
    "id" SERIAL NOT NULL,
    "month" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "accountId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,

    CONSTRAINT "Budget_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Expense" (
    "id" SERIAL NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "category" TEXT NOT NULL,
    "label" TEXT,
    "notes" TEXT,
    "offBudget" BOOLEAN NOT NULL DEFAULT false,
    "fromSavings" BOOLEAN NOT NULL DEFAULT false,
    "accountId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Expense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CryptoAccount" (
    "id" SERIAL NOT NULL,
    "provider" TEXT NOT NULL,
    "wallet" TEXT NOT NULL DEFAULT 'Spot',
    "notes" TEXT,
    "emailId" INTEGER,
    "userId" INTEGER NOT NULL,

    CONSTRAINT "CryptoAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CryptoHolding" (
    "id" SERIAL NOT NULL,
    "symbol" TEXT NOT NULL,
    "quantity" TEXT NOT NULL,
    "valueUsdtCents" INTEGER,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "cryptoAccountId" INTEGER NOT NULL,

    CONSTRAINT "CryptoHolding_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Budget_accountId_month_key" ON "Budget"("accountId", "month");

-- AddForeignKey
ALTER TABLE "Budget" ADD CONSTRAINT "Budget_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Budget" ADD CONSTRAINT "Budget_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CryptoAccount" ADD CONSTRAINT "CryptoAccount_emailId_fkey" FOREIGN KEY ("emailId") REFERENCES "EmailAddress"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CryptoAccount" ADD CONSTRAINT "CryptoAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CryptoHolding" ADD CONSTRAINT "CryptoHolding_cryptoAccountId_fkey" FOREIGN KEY ("cryptoAccountId") REFERENCES "CryptoAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
