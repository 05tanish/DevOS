-- CreateEnum
CREATE TYPE "EmailEnquiryStatus" AS ENUM ('SENT', 'REPLIED', 'FOLLOW_UP_REQUIRED', 'NO_RESPONSE', 'REJECTED', 'CONVERTED_TO_APPLICATION');

-- CreateTable
CREATE TABLE "EmailEnquiry" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "companyName" TEXT NOT NULL,
    "companyWebsite" TEXT,
    "hrEmail" TEXT NOT NULL,
    "dateSent" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resumeAttached" BOOLEAN NOT NULL DEFAULT false,
    "resumeVersion" TEXT,
    "status" "EmailEnquiryStatus" NOT NULL DEFAULT 'SENT',
    "followUpDate" TIMESTAMP(3),
    "notes" TEXT,
    "convertedJobId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmailEnquiry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EmailEnquiry_convertedJobId_key" ON "EmailEnquiry"("convertedJobId");

-- CreateIndex
CREATE INDEX "EmailEnquiry_userId_idx" ON "EmailEnquiry"("userId");

-- CreateIndex
CREATE INDEX "EmailEnquiry_status_idx" ON "EmailEnquiry"("status");

-- CreateIndex
CREATE INDEX "EmailEnquiry_dateSent_idx" ON "EmailEnquiry"("dateSent");

-- CreateIndex
CREATE INDEX "EmailEnquiry_followUpDate_idx" ON "EmailEnquiry"("followUpDate");

-- AddForeignKey
ALTER TABLE "EmailEnquiry" ADD CONSTRAINT "EmailEnquiry_convertedJobId_fkey" FOREIGN KEY ("convertedJobId") REFERENCES "Job"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailEnquiry" ADD CONSTRAINT "EmailEnquiry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
