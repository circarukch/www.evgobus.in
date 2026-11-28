
-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "accessToken" TEXT NOT NULL,
ADD COLUMN     "cancelledAt" TIMESTAMP(3),
ADD COLUMN     "refundPaise" INTEGER;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "providerRefundId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Booking_accessToken_key" ON "Booking"("accessToken");

