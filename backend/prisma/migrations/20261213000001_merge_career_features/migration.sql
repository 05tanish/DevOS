-- Move campus applications into the unified job tracker before removing the
-- dedicated CollegePlacement table. Existing records and resume references are kept.
CREATE TYPE "JobTrack" AS ENUM ('STANDARD', 'CAMPUS');

ALTER TABLE "Job"
  ADD COLUMN "track" "JobTrack" NOT NULL DEFAULT 'STANDARD',
  ADD COLUMN "placementRounds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "eligibilityCriteria" TEXT,
  ADD COLUMN "contactPerson" TEXT,
  ADD COLUMN "contactEmail" TEXT,
  ADD COLUMN "contactPhone" TEXT,
  ADD COLUMN "interviewDate" TIMESTAMP(3),
  ADD COLUMN "offerDate" TIMESTAMP(3),
  ADD COLUMN "campusStatus" TEXT;
ALTER TABLE "Job"
  ADD COLUMN "resumePublicId" TEXT,
  ADD COLUMN "resumeMimeType" TEXT;

DO $$
BEGIN
IF to_regclass('"CollegePlacement"') IS NOT NULL THEN
INSERT INTO "Job" (
  "id", "userId", "company", "role", "status", "appliedDate", "location", "salary",
  "notes", "resumeFileName", "resumePath", "resumeSize", "resumePublicId", "resumeMimeType",
  "resumeUploadedAt", "createdAt", "updatedAt", "description",
  "skills", "track", "placementRounds", "eligibilityCriteria", "contactPerson",
  "contactEmail", "contactPhone", "interviewDate", "offerDate", "campusStatus"
)
SELECT
  cp."id", cp."userId", cp."company", cp."role",
  CASE cp."status"::text
    WHEN 'SHORTLISTED' THEN 'OA'::"JobStatus"
    WHEN 'INTERVIEW_SCHEDULED' THEN 'INTERVIEW'::"JobStatus"
    WHEN 'INTERVIEW_COMPLETED' THEN 'INTERVIEW'::"JobStatus"
    WHEN 'OFFER_RECEIVED' THEN 'OFFER'::"JobStatus"
    WHEN 'ACCEPTED' THEN 'SELECTED'::"JobStatus"
    WHEN 'REJECTED' THEN 'REJECTED'::"JobStatus"
    WHEN 'WITHDRAWN' THEN 'REJECTED'::"JobStatus"
    ELSE 'APPLIED'::"JobStatus"
  END,
  cp."applicationDate", cp."location", cp."package", cp."notes", cp."resumeFileName",
  cp."resumeFileUrl", cp."resumeFileSize", cp."resumePublicId", cp."resumeMimeType",
  cp."resumeUploadedAt", cp."createdAt", cp."updatedAt", cp."jobDescription", cp."skills",
  'CAMPUS'::"JobTrack", cp."rounds", cp."eligibilityCriteria", cp."contactPerson",
  cp."contactEmail", cp."contactPhone", cp."interviewDate", cp."offerDate", cp."status"::text
FROM "CollegePlacement" cp;
END IF;
END $$;

-- Email enquiry records are intentionally removed as requested.
UPDATE "DashboardLayout"
SET "widgets" = COALESCE((
  SELECT jsonb_agg(expanded.widget)
  FROM jsonb_array_elements("DashboardLayout"."widgets") AS expanded(widget)
  WHERE COALESCE(expanded.widget->>'id', '') <> 'emailEnquiries'
), '[]'::jsonb)
WHERE jsonb_typeof("widgets") = 'array';

UPDATE "DashboardLayout"
SET "layout" = COALESCE((
  SELECT jsonb_agg(expanded.item)
  FROM jsonb_array_elements("DashboardLayout"."layout") AS expanded(item)
  WHERE COALESCE(expanded.item->>'i', '') <> 'emailEnquiries'
), '[]'::jsonb)
WHERE jsonb_typeof("layout") = 'array';

DROP TABLE IF EXISTS "EmailEnquiry";
DROP TYPE IF EXISTS "EmailEnquiryStatus";

-- Remove the old user-facing activity log store while preparing a replacement.
DROP TABLE IF EXISTS "ActivityLog";

DROP TABLE IF EXISTS "CollegePlacement";
DROP TYPE IF EXISTS "PlacementStatus";
