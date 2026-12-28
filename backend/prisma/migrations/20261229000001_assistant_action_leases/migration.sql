-- Add execution lease fields to AssistantAction and selective query indexes
ALTER TABLE "AssistantAction"
  ADD COLUMN IF NOT EXISTS "leaseOwner" TEXT,
  ADD COLUMN IF NOT EXISTS "lockedUntil" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "attemptCount" INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS "AssistantAction_status_lockedUntil_idx" ON "AssistantAction"("status", "lockedUntil");
CREATE INDEX IF NOT EXISTS "Task_userId_status_dueDate_idx" ON "Task"("userId", "status", "dueDate");
CREATE INDEX IF NOT EXISTS "Job_userId_status_idx" ON "Job"("userId", "status");
