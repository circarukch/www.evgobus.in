-- CreateEnum
CREATE TYPE "MilesKind" AS ENUM ('EARN', 'REDEEM', 'RETURN', 'REVERSE', 'REFERRAL', 'ADJUSTMENT');

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "milesEarned" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "milesReturned" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "milesUsed" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "milesBalance" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "referralCode" TEXT,
ADD COLUMN     "referredById" TEXT;

-- CreateTable
CREATE TABLE "MilesLedger" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "MilesKind" NOT NULL,
    "miles" INTEGER NOT NULL,
    "balanceAfter" INTEGER NOT NULL,
    "bookingId" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MilesLedger_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MilesLedger_userId_createdAt_idx" ON "MilesLedger"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "MilesLedger_bookingId_kind_idx" ON "MilesLedger"("bookingId", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "User_referralCode_key" ON "User"("referralCode");

-- AddForeignKey
ALTER TABLE "MilesLedger" ADD CONSTRAINT "MilesLedger_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

