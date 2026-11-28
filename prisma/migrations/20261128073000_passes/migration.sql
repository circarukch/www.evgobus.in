-- CreateEnum
CREATE TYPE "PassKind" AS ENUM ('COMMUTER', 'STUDENT', 'SENIOR');

-- CreateEnum
CREATE TYPE "PassStatus" AS ENUM ('PENDING_PAYMENT', 'PENDING_VERIFICATION', 'ACTIVE', 'REJECTED', 'CANCELLED');

-- DropForeignKey
ALTER TABLE "Payment" DROP CONSTRAINT "Payment_bookingId_fkey";

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "passDiscountPaise" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "userPassId" TEXT;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "userPassId" TEXT,
ALTER COLUMN "bookingId" DROP NOT NULL;

-- CreateTable
CREATE TABLE "PassProduct" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "PassKind" NOT NULL,
    "description" TEXT NOT NULL,
    "pricePaise" INTEGER NOT NULL,
    "validDays" INTEGER NOT NULL,
    "rides" INTEGER,
    "discountBps" INTEGER,
    "routeId" TEXT,
    "needsVerification" BOOLEAN NOT NULL DEFAULT false,
    "minAge" INTEGER,
    "maxAge" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PassProduct_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserPass" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "status" "PassStatus" NOT NULL DEFAULT 'PENDING_PAYMENT',
    "holderName" TEXT NOT NULL,
    "holderAge" INTEGER,
    "idNumber" TEXT,
    "startsAt" DATE,
    "expiresAt" DATE,
    "ridesLeft" INTEGER,
    "pricePaise" INTEGER NOT NULL,
    "reviewNote" TEXT,
    "reviewedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserPass_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PassProduct_code_key" ON "PassProduct"("code");

-- CreateIndex
CREATE INDEX "UserPass_userId_status_idx" ON "UserPass"("userId", "status");

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_userPassId_fkey" FOREIGN KEY ("userPassId") REFERENCES "UserPass"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_userPassId_fkey" FOREIGN KEY ("userPassId") REFERENCES "UserPass"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PassProduct" ADD CONSTRAINT "PassProduct_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "Route"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserPass" ADD CONSTRAINT "UserPass_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserPass" ADD CONSTRAINT "UserPass_productId_fkey" FOREIGN KEY ("productId") REFERENCES "PassProduct"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

