-- Migration: Add Smart Capture and AuditEvent tables (additive only)

CREATE TYPE "CaptureCategory" AS ENUM ('AUTO', 'JOB', 'DSA', 'NOTE', 'TASK', 'DOCUMENT');
CREATE TYPE "CaptureStatus" AS ENUM ('PROCESSING', 'DRAFT', 'SAVED', 'FAILED');
CREATE TYPE "DocumentClassification" AS ENUM ('RESUME', 'CERTIFICATE', 'REFERENCE', 'STUDY_MATERIAL', 'GENERAL');

CREATE TABLE "Capture" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "category" "CaptureCategory" NOT NULL DEFAULT 'AUTO',
    "detectedCategory" "CaptureCategory",
    "documentType" "DocumentClassification",
    "status" "CaptureStatus" NOT NULL DEFAULT 'PROCESSING',
    "title" TEXT,
    "extractedData" JSONB,
    "rawSummary" TEXT,
    "errorMessage" TEXT,
    "provider" TEXT,
    "aiConsentGranted" BOOLEAN NOT NULL DEFAULT false,
    "targetModule" TEXT,
    "targetRecordId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Capture_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CaptureAttachment" (
    "id" TEXT NOT NULL,
    "captureId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "storageProvider" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CaptureAttachment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AuditEvent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "resourceType" TEXT NOT NULL,
    "resourceId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'SUCCESS',
    "metadata" JSONB,
    "ip" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Capture_userId_createdAt_idx" ON "Capture"("userId", "createdAt");
CREATE INDEX "Capture_userId_status_idx" ON "Capture"("userId", "status");
CREATE INDEX "CaptureAttachment_captureId_idx" ON "CaptureAttachment"("captureId");
CREATE INDEX "CaptureAttachment_userId_idx" ON "CaptureAttachment"("userId");
CREATE INDEX "AuditEvent_userId_createdAt_idx" ON "AuditEvent"("userId", "createdAt");
CREATE INDEX "AuditEvent_action_idx" ON "AuditEvent"("action");

ALTER TABLE "Capture" ADD CONSTRAINT "Capture_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CaptureAttachment" ADD CONSTRAINT "CaptureAttachment_captureId_fkey" FOREIGN KEY ("captureId") REFERENCES "Capture"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
