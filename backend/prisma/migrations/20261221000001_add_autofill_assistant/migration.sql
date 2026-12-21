-- Job Application Autofill Assistant Module Tables
CREATE TYPE "AutofillAnswerCategory" AS ENUM (
  'GENERAL',
  'BEHAVIORAL',
  'LOGISTICS',
  'COMPANY_SPECIFIC',
  'TECHNICAL'
);

CREATE TYPE "AutofillDocumentType" AS ENUM (
  'RESUME',
  'COVER_LETTER',
  'TRANSCRIPT',
  'PORTFOLIO',
  'CERTIFICATE',
  'OTHER'
);

CREATE TYPE "AutofillSiteMode" AS ENUM (
  'ASK_ALWAYS',
  'ALLOW',
  'BLOCK'
);

CREATE TABLE "ApplicationProfile" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "encryptedPayload" TEXT NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "completeness" INTEGER NOT NULL DEFAULT 0,
  "encryptionKeyVer" INTEGER NOT NULL DEFAULT 1,
  "lastSyncedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "ApplicationProfile_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ApplicationProfile_userId_key" ON "ApplicationProfile"("userId");

ALTER TABLE "ApplicationProfile"
  ADD CONSTRAINT "ApplicationProfile_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "ApplicationAnswer" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "questionKey" TEXT NOT NULL,
  "questionPrompt" TEXT NOT NULL,
  "category" "AutofillAnswerCategory" NOT NULL DEFAULT 'GENERAL',
  "encryptedAnswer" TEXT NOT NULL,
  "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "isApproved" BOOLEAN NOT NULL DEFAULT true,
  "isAiGenerated" BOOLEAN NOT NULL DEFAULT false,
  "usageCount" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "ApplicationAnswer_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ApplicationAnswer_userId_questionKey_key" ON "ApplicationAnswer"("userId", "questionKey");
CREATE INDEX "ApplicationAnswer_userId_category_idx" ON "ApplicationAnswer"("userId", "category");

ALTER TABLE "ApplicationAnswer"
  ADD CONSTRAINT "ApplicationAnswer_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "AutofillFieldMapping" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "domain" TEXT NOT NULL,
  "portalType" TEXT NOT NULL DEFAULT 'generic',
  "fieldSignature" TEXT NOT NULL,
  "rawLabel" TEXT NOT NULL,
  "targetPath" TEXT NOT NULL,
  "confidence" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
  "approvedByUser" BOOLEAN NOT NULL DEFAULT true,
  "usageCount" INTEGER NOT NULL DEFAULT 0,
  "lastUsedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "AutofillFieldMapping_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AutofillFieldMapping_userId_domain_fieldSignature_key" ON "AutofillFieldMapping"("userId", "domain", "fieldSignature");
CREATE INDEX "AutofillFieldMapping_userId_domain_idx" ON "AutofillFieldMapping"("userId", "domain");

ALTER TABLE "AutofillFieldMapping"
  ADD CONSTRAINT "AutofillFieldMapping_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "AutofillDocument" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "docType" "AutofillDocumentType" NOT NULL DEFAULT 'RESUME',
  "label" TEXT NOT NULL,
  "versionLabel" TEXT NOT NULL DEFAULT 'v1',
  "fileName" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "fileSize" INTEGER NOT NULL,
  "sha256" TEXT NOT NULL,
  "storageProvider" TEXT NOT NULL DEFAULT 'local_private',
  "storageKey" TEXT NOT NULL,
  "isEncrypted" BOOLEAN NOT NULL DEFAULT true,
  "isDefault" BOOLEAN NOT NULL DEFAULT false,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "AutofillDocument_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AutofillDocument_userId_docType_idx" ON "AutofillDocument"("userId", "docType");

ALTER TABLE "AutofillDocument"
  ADD CONSTRAINT "AutofillDocument_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "AutofillSitePolicy" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "domain" TEXT NOT NULL,
  "mode" "AutofillSiteMode" NOT NULL DEFAULT 'ASK_ALWAYS',
  "portalType" TEXT,
  "lastAccessedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "AutofillSitePolicy_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AutofillSitePolicy_userId_domain_key" ON "AutofillSitePolicy"("userId", "domain");
CREATE INDEX "AutofillSitePolicy_userId_idx" ON "AutofillSitePolicy"("userId");

ALTER TABLE "AutofillSitePolicy"
  ADD CONSTRAINT "AutofillSitePolicy_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
