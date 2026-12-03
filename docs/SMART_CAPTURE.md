# Smart Camera Capture

## Architecture

- **Frontend**: [CaptureModal.tsx](file:///Users/tanishjain/carrer/mainprojects/personalplace/frontend/src/components/capture/CaptureModal.tsx), [CaptureHistoryPage.tsx](file:///Users/tanishjain/carrer/mainprojects/personalplace/frontend/src/pages/CaptureHistoryPage.tsx)
- **Backend**: `backend/src/modules/capture/` (`capture.routes.ts`, `capture.controller.ts`, `capture.service.ts`, `capture.extractor.service.ts`, `capture.schema.ts`)
- **Private Storage**: [private-storage.service.ts](file:///Users/tanishjain/carrer/mainprojects/personalplace/backend/src/services/private-storage.service.ts)

## Camera & Privacy Behavior

- Camera streams (`navigator.mediaDevices.getUserMedia`) activate **only** when the user clicks **Start Camera** and never run in the background.
- All `MediaStreamTrack` instances stop immediately upon photo capture, retake, modal close, or component unmount.
- Rear camera (`facingMode: 'environment'`) is preferred on mobile with a front/rear toggle, plus gallery/file input fallback when camera permission is denied or unavailable.
- Preview supports **Retake**, **Rotate 90°**, and **1:1 Crop** via offscreen `<canvas>`.

## Categories & Anti-Hallucination Safeguards

- **JOB**: Extracts company, role, location, workMode, salary, skills, experienceRequirements, applicationUrl, deadline; saves a `WISHLIST` draft into existing `jobsService`.
- **DSA**: Extracts problemTitle, problemStatement, platform (nullable), topic, difficulty, sourceUrl (nullable). **Never invents a URL or platform.** Saves via `dsaService.createProblem`.
- **NOTE**: Extracts title, structured Markdown (headings/bullets/tables/code), category, tags; saves via `notesService.create`.
- **TASK**: Extracts title, description, dueDate (nullable), priority (`LOW | MEDIUM | HIGH`, never silently `URGENT`); saves via `plannerService.createTask`.
- **DOCUMENT**: Supports `RESUME`, `CERTIFICATE`, `REFERENCE`, `STUDY_MATERIAL`, `GENERAL`. **Private documents are NOT sent to external AI providers unless the user checks explicit consent (`aiConsentGranted: true`).**

## Security & Validation

- Magic-byte signature inspection (`JPEG`, `PNG`, `WebP`, `GIF`, `PDF`), 10MB default limit (`MAX_CAPTURE_BYTES`), and per-user quota enforcement (`MAX_USER_CAPTURE_QUOTA_BYTES`).
- Captures are stored outside public `/uploads` in `private_uploads/` (or optional `PRIVATE_SUPABASE_BUCKET`) and streamed only via authenticated `GET /api/capture/:id/media` with `Cache-Control: private, no-store`.
- All extracted payloads are validated against strict Zod schemas before rendering in the editable confirmation UI.
