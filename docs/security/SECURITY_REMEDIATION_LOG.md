# DevOS — Security Remediation Log

Chronological log of concrete security hardening edits applied on branch `feat/devos-pwa-upgrade`.

---

## 1. Authentication, Cryptography & Session Hardening

| File | Change Implemented |
|---|---|
| `backend/src/utils/jwt.ts` | Replaced `Math.random()` token generator in `generateRandomToken()` with `crypto.randomBytes(32).toString('hex')`; added deterministic SHA-256 `hashToken(token)` helper. |
| `backend/src/modules/auth/auth.service.ts` | Hashed verification and password-reset tokens at rest with `hashToken()`; updated `revokeSession()` to evict sessions from Redis (`deleteSession(existing.token)`); added `revokeOtherSessions(userId, currentToken)` so multi-device revocation invalidates both Postgres and Redis sessions. |
| `backend/src/modules/auth/auth.controller.ts` | Removed raw JWT exposure from `POST /api/auth/login` response body (uses `HttpOnly` cookie session model); cleared cookie with matching flags on `POST /api/auth/logout`; added `revokeOtherSessionsHandler`. |
| `backend/src/modules/auth/auth.routes.ts` | Registered `DELETE /api/auth/sessions/others` protected by `authenticate`. |
| `backend/src/modules/auth/extension-auth.controller.ts` | Stored newly generated Chrome Extension tokens as SHA-256 hashes while returning the raw token once on creation. |
| `backend/src/middleware/extension-auth.middleware.ts` | Updated lookup to query `extensionToken: { in: [tokenHash, token] }` for zero-downtime migration from legacy plaintext extension tokens to hashed tokens. |
| `backend/src/modules/users/users.service.ts` | Removed hardcoded fallback password `'DevOSPass123!'`; enforces `>= 8` characters or generates CSPRNG 32-char hex password (`crypto.randomBytes(16).toString('hex')`). |
| `frontend/src/pages/SettingsPage.tsx` | Fixed broken password change endpoint call from `PATCH /auth/update-password` to `POST /auth/change-password` with `{ currentPassword, newPassword }` and minimum length check. |

---

## 2. Transport, CORS, CSRF & Request Guards

| File | Change Implemented |
|---|---|
| `backend/src/middleware/security.middleware.ts` *(New)* | Created `getAllowedFrontendOrigins()`, `isAllowedCorsOrigin()` (strict origin allowlist + `chrome-extension://` for token-based capture + non-prod localhost fallback), `requestCorrelation()` (`X-Request-Id`), and `csrfOriginGuard()` (blocks state-changing cookie requests from untrusted or `chrome-extension://` origins). |
| `backend/src/app.ts` | Disabled `x-powered-by`, configured `trust proxy = 1`, tightened API Helmet CSP (`defaultSrc: 'none'`, `frameAncestors: 'none'`), wired `requestCorrelation`, strict CORS, `csrfOriginGuard`, lowered global body limit from `50mb` to `2mb`, and scoped `15mb` solely to `/api/jobs/import`. |

---

## 3. File Upload, Private Vault & Active-Content Protections

| File | Change Implemented |
|---|---|
| `backend/src/app.ts` | Locked `/uploads` behind `authenticate`, blocked `.html`, `.htm`, `.svg`, `.js`, `.mjs`, `.xml` with `403`, enforced `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`, and `Content-Security-Policy: sandbox`. |
| `backend/src/middleware/upload.middleware.ts` | Stopped silently swallowing Multer errors (returns structured `400 AppError`); added filename extension vs MIME matching checks. |
| `backend/src/services/storage.service.ts` | Replaced raw extension trusting with MIME-derived safe extensions and `path.resolve` directory containment checks for local writes/deletes. |
| `backend/src/services/private-storage.service.ts` *(New)* | Implemented magic-byte signature verification (`detectFileSignature`), SHA-256 integrity hashing, UUID storage keys, path containment, `private_uploads/` local vault, and optional `PRIVATE_SUPABASE_BUCKET`. |
| `backend/src/modules/jobs/jobs.routes.ts` & `jobs.controller.ts` | Added PDF-only `fileFilter` on `/api/jobs/resumes`, checked `%PDF-` magic bytes, enforced `uploads/` containment and SSRF domain allowlist on `downloadResume`. |

---

## 4. Mass Assignment, IDOR/BOLA, AI Safety & Extension Hardening

| File | Change Implemented |
|---|---|
| `backend/src/modules/jobs/jobs.service.ts` | Added field allowlisting (`sanitizeJobData`) stripping `userId`, `resumePath`, `screenshotUrl`; verified `contactId` / `resumeId` ownership prior to linking. |
| `backend/src/modules/planner/planner.service.ts` | Added `sanitizeTaskPayload` field allowlist and verified `priorityId` belongs to `req.user.userId`. |
| `backend/src/modules/books/books.service.ts`, `notes/notes.service.ts`, `resources/resources.service.ts`, `projects/projects.service.ts` | Added strict create/update field allowlists to prevent overwriting `userId` or protected metadata via raw `req.body` spread. |
| `backend/src/modules/college-placement/{college-placement.service,college-placement.controller}.ts` | Added field allowlisting and delegated unexpected errors to centralized `next(error)` middleware instead of leaking raw error strings. |
| `backend/src/modules/jobs/job-import.service.ts` | Added `userId`-scoped contact linking checks on bulk job imports. |
| `backend/src/modules/ai/{ai.routes,ai.controller}.ts` | Enforced `aiLimiter`, added Zod payload validation, framed user strings as untrusted data, and masked internal errors via `next(error)`. |
| `backend/src/modules/capture/*` & `assistant/*` *(New)* | Enforced `aiConsentGranted` gate before external AI calls on private docs, untrusted-input prompt delimiters, strict Zod output validation, 13-tool allowlist, `WRITE_HIGH` confirmation gates, `idempotencyKey`, and `AuditEvent` logging. |
| `job-capture-extension/src/{popup/popup.ts,background/service-worker.ts}` | Replaced `.innerHTML` interpolation with DOM `textContent` element builders (`renderResultCard`); verified `sender.id === chrome.runtime.id` in runtime message listener. |

---

## 5. Frontend, PWA & Deployment Hardening

| File | Change Implemented |
|---|---|
| `frontend/index.html` & `frontend/src/main.tsx` | Removed inline `<script>window.process...</script>` shim from `index.html` into `src/main.tsx` so strict `script-src 'self'` CSP works without `'unsafe-inline'`. |
| `frontend/public/sw.js` | Excluded `/api/*`, `/uploads/*`, and cross-origin origins from SW cache/interception; caches versioned static shell & `/offline.html` only. |
| `frontend/vercel.json` | Added `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, and strict `Content-Security-Policy` (`script-src 'self'`, `frame-ancestors 'none'`). |
| `frontend/vite.config.ts` | Added dev `/uploads` proxy to backend so authenticated upload fetches work seamlessly in dev. |
| `backend/Dockerfile` | Switched runtime user to non-root `USER node` and added `npx prisma migrate deploy` before `node dist/server.js`. |
| `nginx/nginx.conf` | Disabled `server_tokens`, set `client_max_body_size 15m`, added `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, and proxied `/uploads/` through backend auth middleware. |
| `.gitignore`, `backend/src/test-alerts.ts`, `backend/src/services/telegram.service.ts` | Added `private_uploads/` to `.gitignore`; removed hardcoded email in `test-alerts.ts`; prevented Telegram polling startup when `NODE_ENV === 'test'`. |
