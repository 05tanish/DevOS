-- Add EXPIRED status to JobStatus enum and expiredAt tracking to Job
ALTER TYPE "JobStatus" ADD VALUE IF NOT EXISTS 'EXPIRED';

ALTER TABLE "Job" ADD COLUMN IF NOT EXISTS "expiredAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "Job_status_expiredAt_idx" ON "Job"("status", "expiredAt");
