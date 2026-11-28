-- CreateEnum
CREATE TYPE "OperatorStatus" AS ENUM ('PENDING', 'ACTIVE', 'SUSPENDED');

-- CreateTable
CREATE TABLE "Operator" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "legalName" TEXT,
    "contactName" TEXT,
    "contactPhone" TEXT,
    "contactEmail" TEXT,
    "gstin" TEXT,
    "city" TEXT,
    "fleetSize" INTEGER,
    "status" "OperatorStatus" NOT NULL DEFAULT 'PENDING',
    "reviewNote" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Operator_pkey" PRIMARY KEY ("id")
);

-- EVGO's own fleet is operator "evgo"; everything that exists today is theirs.
INSERT INTO "Operator" ("id", "name", "legalName", "status", "approvedAt")
VALUES ('evgo', 'EVGO', 'EVGO Bus', 'ACTIVE', CURRENT_TIMESTAMP);

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "groupName" TEXT;

-- AlterTable
ALTER TABLE "Bus" ADD COLUMN     "operatorId" TEXT NOT NULL DEFAULT 'evgo';

-- AlterTable
ALTER TABLE "Route" ADD COLUMN     "operatorId" TEXT NOT NULL DEFAULT 'evgo';

-- AlterTable
ALTER TABLE "SeatLayout" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "operatorId" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "operatorId" TEXT;

-- AddForeignKey
ALTER TABLE "Route" ADD CONSTRAINT "Route_operatorId_fkey" FOREIGN KEY ("operatorId") REFERENCES "Operator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeatLayout" ADD CONSTRAINT "SeatLayout_operatorId_fkey" FOREIGN KEY ("operatorId") REFERENCES "Operator"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bus" ADD CONSTRAINT "Bus_operatorId_fkey" FOREIGN KEY ("operatorId") REFERENCES "Operator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_operatorId_fkey" FOREIGN KEY ("operatorId") REFERENCES "Operator"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Existing operator staff work for EVGO.
UPDATE "User" SET "operatorId" = 'evgo' WHERE "role" = 'OPERATOR';
