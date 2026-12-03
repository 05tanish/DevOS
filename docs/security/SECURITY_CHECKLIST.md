# DevOS — Standards Traceability Security Checklist

Maps mandatory security standards directly to implemented DevOS code, test coverage, and honest verification status.

---

## 1. OWASP Top 10:2025 Mapping

| Category | Control in DevOS | Code Location(s) | Test Coverage | Status |
|---|---|---|---|---|
| **A01 Broken Access Control** | JWT session validation + Redis revocation, role guard (`requireAdmin`), `{ id, userId }` tenant scoping, relation ownership checks (`priorityId`, `contactId`, `resumeId`), `csrfOriginGuard`, strict CORS allowlist | `middleware/{auth,security}.middleware.ts`, `auth/auth.service.ts`, all service modules | `security-pentest.test.ts` #2, #3, #4, #5, #7 | **VERIFIED** |
| **A02 Security Misconfiguration** | Disabled `x-powered-by`, strict Helmet CSP (`frame-ancestors 'none'`), non-root Docker `USER node`, Vercel HSTS/CSP/headers, Nginx headers, auth-gated `/uploads` | `backend/src/app.ts`, `backend/Dockerfile`, `frontend/vercel.json`, `nginx/nginx.conf` | `security-pentest.test.ts` #1, #6, #10 | **VERIFIED** |
| **A03 Software Supply Chain Failures** | Exact repo secret/backdoor audit, no dynamic `eval` in runtime, `.gitignore` excludes secrets & `private_uploads/`, `npm audit --omit=dev` triaged | `backend/`, `frontend/`, `job-capture-extension/` | Manual audit + `npm audit --omit=dev` | **PARTIAL** *(33 legacy dependency CVEs open for major-bump QA)* |
| **A04 Cryptographic Failures** | `bcrypt` password hashing, `crypto.randomBytes(32)` token generation, SHA-256 `hashToken()` at rest for reset/verify/extension tokens | `backend/src/utils/jwt.ts`, `auth/auth.service.ts`, `auth/extension-auth.controller.ts` | `security-pentest.test.ts` #8 | **VERIFIED** |
| **A05 Injection** | Parameterized Prisma queries (verified `$queryRaw` tagged template in `activity-log.service.ts`), Zod schemas, AI prompt untrusted-input framing, Chrome extension DOM `textContent` construction | `activity-log.service.ts`, `*.schema.ts`, `ai/`, `capture/`, `assistant/`, `popup.ts` | `security-pentest.test.ts` #9, `upgrade.test.ts` | **VERIFIED** |
| **A06 Insecure Design** | Private capture vault isolated from `/uploads`, `aiConsentGranted` gate on private docs, `WRITE_HIGH` confirmation gates + `idempotencyKey`, per-user quota | `private-storage.service.ts`, `capture/*`, `assistant/*` | `security-pentest.test.ts` #6, #8, `upgrade.test.ts` | **VERIFIED** |
| **A07 Authentication Failures** | `authenticate` DB+Redis session check, `revokeSession` Redis eviction, `revokeOtherSessions`, raw JWT stripped from `/login` JSON body, 32-char CSPRNG admin fallback removal | `auth.service.ts`, `auth.controller.ts`, `auth.middleware.ts`, `users.service.ts` | `security-pentest.test.ts` #4 | **VERIFIED** |
| **A08 Software/Data Integrity Failures** | Magic-byte validation + MIME matching on uploads & resumes, SHA-256 attachment checksums, `sender.id` verification in extension service worker | `private-storage.service.ts`, `upload.middleware.ts`, `jobs.controller.ts`, `service-worker.ts` | `security-pentest.test.ts` #6, `upgrade.test.ts` | **VERIFIED** |
| **A09 Security Logging & Monitoring Failures** | `X-Request-Id` request correlation header, `AuditEvent` persistence (`audit.service.ts`) on sensitive capture/assistant/security events | `security.middleware.ts`, `services/audit.service.ts` | `security-pentest.test.ts` #1 + inspected code | **VERIFIED (Code)** *(Log aggregation alerting pending deployment)* |
| **A10 Mishandling of Exceptional Conditions** | Centralized `errorHandler`, Multer upload errors returned as clean `400` JSON instead of swallowed/hung requests, AI/college-placement stack leaks removed | `error.middleware.ts`, `upload.middleware.ts`, `ai.controller.ts`, `college-placement.controller.ts` | `security-pentest.test.ts` #6, builds | **VERIFIED** |

---

## 2. OWASP ASVS 5.0 & API Security Top 10 Summary

| Standard Ref | Focus Area | DevOS Control | Status |
|---|---|---|---|
| **API1 / ASVS V4** | BOLA / IDOR | Mandatory `{ id, userId }` Prisma queries + FK ownership checks | **VERIFIED** |
| **API2 / ASVS V2** | Broken Auth | `HttpOnly` cookies, DB+Redis backed JWTs, SHA-256 hashed reset/verify/extension tokens, Redis eviction on revoke | **VERIFIED** |
| **API3 / ASVS V5** | Property Level Auth (Mass Assignment) | Explicit `sanitize*Payload` allowlists across `jobs`, `planner`, `books`, `notes`, `resources`, `projects`, `college-placement` | **VERIFIED** |
| **API4 / ASVS V13** | Unrestricted Resource Consumption | `2mb` global JSON limit, `15mb` `/api/jobs/import`, Nginx `15m`, `MAX_CAPTURE_BYTES` (10MB), `250MB` user quota, tiered `aiLimiter` / `authLimiter` | **VERIFIED** |
| **API5 / ASVS V4** | BFLA | `requireAdmin` enforced on `/api/users` and `/api/logs` | **VERIFIED** |
| **API7 / ASVS V13** | SSRF | `downloadResume` host allowlist + path containment blocking cloud metadata IPs & `..` traversal | **VERIFIED** |
| **API8 / ASVS V14** | Security Misconfiguration | Strict CORS, CSRF origin guard, Helmet CSP, non-root Dockerfile | **VERIFIED** |
| **API9 / ASVS V1** | Improper Inventory Management | Audited all route modules; removed hardcoded alert email; preserved `/api/*` contract | **VERIFIED** |
| **API10 / ASVS V5** | Unsafe Consumption of External APIs / AI | Untrusted prompt wrapping, Zod validation on Gemini/OpenAI outputs, allowlisted tools only | **VERIFIED (Unit)** *(Live LLM calls require API keys)* |

---

## 3. OWASP MASVS (Mobile Web / PWA Context) & SCVS

| Ref | Requirement | Implementation | Status |
|---|---|---|---|
| **MASVS-STORAGE** | Sensitive data not left in insecure cache | `/api/*` & `/uploads/*` excluded from Service Worker cache; `/api/capture/:id/media` uses `Cache-Control: private, no-store` | **VERIFIED (SW Unit/Inspection)** *(Real device inspection pending)* |
| **MASVS-CRYPTO** | Strong randomness & hashing | `crypto.randomBytes` + SHA-256 token digests | **VERIFIED** |
| **MASVS-AUTH** | Multi-device session termination | `DELETE /api/auth/sessions/:id` & `DELETE /api/auth/sessions/others` evict Redis + Postgres | **VERIFIED** |
| **MASVS-NETWORK** | Strict TLS & transport headers | HSTS in `vercel.json`, `SameSite`/cookie hardening, strict origin allowlist | **VERIFIED (Config)** *(Live TLS staging pending)* |
| **MASVS-PLATFORM** | Safe WebViews, Camera, Permissions, Push | `Permissions-Policy: camera=(self), microphone=(self), geolocation=()`, generic Web Push payloads, safe `dialog:modal` containment | **VERIFIED (Code)** *(iOS/Android manual QA pending)* |
| **SCVS V1–V6** | SBOM / Vulnerability & Build Integrity | Workspace lockfiles, zero tracked `.env`, `npm audit --omit=dev` logged in Vulnerability Register | **PARTIAL** *(Dependency upgrades scheduled)* |
