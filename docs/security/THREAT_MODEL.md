# DevOS — Threat Model (STRIDE & Trust Boundaries)

**Methodology:** OWASP Threat Modeling Guidance + STRIDE per Data Flow  
**Scope:** Mobile/Desktop PWA, Express API, PostgreSQL + Redis, Private Vault & Cloud Storage, AI Vision/LLM Providers, Web Push, Chrome Extension  

---

## 1. System Actors & Trust Levels

| Actor | Privilege Level | Primary Entry Points |
|---|---|---|
| **Unauthenticated Visitor** | Untrusted | `/health`, `/api/auth/login|register|forgot-password|reset-password|verify-email`, static PWA shell |
| **Authenticated Standard User (`USER`)** | Authenticated Tenant-Scoped | Cookie (`access_token`) or Bearer JWT + Extension Token (`X-Extension-Token`) |
| **Administrator (`ADMIN`)** | Privileged System Role | `/api/users/*`, `/api/logs/*` |
| **Chrome Job Capture Extension** | Partial Trust (Single User Token) | `/api/jobs/capture-from-extension`, `/api/auth/extension-token` |
| **External AI / Webhook Providers** | Untrusted Output Source | Gemini API, OpenAI API, external job/resume URLs, uploaded images/PDFs |
| **Telegram Bot User** | Authenticated via Linked Chat ID | Telegram polling listener (`telegram.service.ts`) |

---

## 2. Critical Assets to Protect

1. **Authentication Credentials & Session Secrets:** `JWT_SECRET`, bcrypt password hashes, active `Session` records in Postgres/Redis, `extensionToken` hashes, email verification / reset tokens, VAPID private key.
2. **Confidential User Data:** Private Smart Captures (`private_uploads/` / private Supabase bucket), uploaded PDF resumes, job notes, contacts, DSA notes, personal tasks, Assistant transcripts, audit logs.
3. **Tenant Isolation Integrity:** Ensuring User A can never read, link (`contactId`, `priorityId`, `resumeId`), overwrite (`userId` mass assignment), or delete User B records.
4. **AI Quota & Execution Safety:** Preventing unauthorized AI tool invocations (`delete_task`, `update_job_stage`), prompt injection overriding tool constraints, or metered API exhaustion.

---

## 3. Trust Boundaries & Data Flows

```
[Mobile/Desktop Browser (PWA + SW)]
   │  (Boundary 1: Untrusted Client / Strict Origin + CORS + CSRF + CSP)
   ▼
[Nginx / Vercel Edge] ──(HTTPS + Security Headers + 15MB Limit)──► [Express API]
                                                                       │
       ┌───────────────────────────────────────────────────────────────┤
       │ (Boundary 2: AuthN / Role / Tenant Scoping / Zod)             │ (Boundary 3: Untrusted Media & Prompt Sandbox)
       ▼                                                               ▼
[PostgreSQL (Prisma) + Redis Cache]                        [Private Storage Vault / Gemini & OpenAI / Web Push]
```

```
[Chrome Extension Content Script (Arbitrary Job Sites)]
   │  (Boundary 4: Untrusted Web DOM -> Sanitised DOM / Extension Sender Check)
   ▼
[Extension Popup + Service Worker] ──(X-Extension-Token, CSRF-blocked for Cookies)──► [Express /api/jobs/capture-from-extension]
```

---

## 4. STRIDE Threat Analysis & Controls

| ID | Category | Threat Scenario | Targeted Boundary | Implemented Control |
|---|---|---|---|---|
| **T-01** | **Spoofing / CSRF** | Malicious website sends state-changing POST/PATCH leveraging `SameSite=None; Secure` cookies across reflected CORS origins | Boundary 1 | Exact origin allowlist via `isAllowedCorsOrigin()` in [security.middleware.ts](file:///Users/tanishjain/carrer/mainprojects/personalplace/backend/src/middleware/security.middleware.ts); `csrfOriginGuard` blocks cookie-based mutations from untrusted and `chrome-extension://` origins (`403`). |
| **T-02** | **Tampering / SSRF** | Attacker uses `PATCH /api/jobs/:id` mass assignment to overwrite `userId` or inject `resumePath: "http://169.254.169.254/..."` or `"../../etc/passwd"` and fetches via `/download` | Boundary 2 | Payload field allowlisting in [jobs.service.ts](file:///Users/tanishjain/carrer/mainprojects/personalplace/backend/src/modules/jobs/jobs.service.ts); SSRF host allowlist (`res.cloudinary.com`, `.supabase.co`) & `path.resolve` containment in [jobs.controller.ts](file:///Users/tanishjain/carrer/mainprojects/personalplace/backend/src/modules/jobs/jobs.controller.ts). |
| **T-03** | **Tampering / XSS** | Attacker uploads `.svg` or `.html` disguised as an image to `/uploads` or `/api/capture` to execute JavaScript under API origin | Boundary 3 | Magic-byte inspection via `detectFileSignature()`, MIME-extension enforcement, active content (`.html/.htm/.svg/.js/.xml`) blocked with `403` on `/uploads` in [app.ts](file:///Users/tanishjain/carrer/mainprojects/personalplace/backend/src/app.ts), sandbox CSP + `nosniff`. |
| **T-04** | **Information Disclosure** | Revoked JWT stays valid in Redis session cache, or Service Worker caches authenticated `/api/*` or `/uploads/*` responses on shared devices | Boundaries 1 & 2 | `revokeSession()` calls `redis.deleteSession()`; `revokeOtherSessions()` clears Redis + DB sessions; [sw.js](file:///Users/tanishjain/carrer/mainprojects/personalplace/frontend/public/sw.js) explicitly excludes `/api/*`, `/uploads/*`, and cross-origin requests; `/api/capture/:id/media` sends `Cache-Control: private, no-store`. |
| **T-05** | **Information Disclosure / Crypto** | Predictable `Math.random()` tokens or DB read exposes plaintext password reset, email verify, or extension tokens | Boundary 2 | Replaced `generateRandomToken()` with `crypto.randomBytes(32).toString('hex')` and added SHA-256 `hashToken()` storage for verify, reset, and new extension tokens. |
| **T-06** | **Elevation of Privilege / BOLA** | User A guesses UUID of User B's capture, notification, push subscription, priority, contact, or assistant conversation | Boundary 2 | Mandatory `{ where: { id, userId } }` filtering and foreign-key ownership checks (`priorityId`, `contactId`, `resumeId`) verified before mutation/read. |
| **T-07** | **AI Prompt Injection / Abuse** | Text inside uploaded screenshot, webpage DOM, or voice transcript attempts to instruct Assistant to delete tasks or exfiltrate data | Boundary 3 | Prompt framing treats uploaded text/images as untrusted data; AI outputs validated strictly by Zod; Assistant limited to 13 allowlisted tools; destructive tools (`delete_task`, `update_job_stage`) require explicit `WRITE_HIGH` confirmation & `idempotencyKey`; rate-limited via `aiLimiter`. |
| **T-08** | **Extension / Client XSS** | Malicious webpage title or recruiter details captured by Chrome extension inject HTML into `popup.html`, or another extension messages service worker | Boundary 4 | Replaced `.innerHTML` templates in `popup.ts` with safe `document.createElement` + `textContent`; added `sender.id === chrome.runtime.id` guard in `service-worker.ts`. |
| **T-09** | **Privacy Leakage (Web Push)** | OS notification banner on lock screen exposes sensitive task details, job recruiter notes, or personal reminders | Boundary 3 | Push payload intentionally contains only generic non-sensitive prompts; VAPID private key never leaves backend. |
| **T-10** | **DoS / Resource Exhaustion** | Oversized 50MB JSON payloads, massive uploads, or unbounded storage per user | Boundaries 1 & 3 | Global JSON body limit reduced from `50mb` to `2mb` (with scoped `15mb` only on `/api/jobs/import`); Nginx `15m` limit; `MAX_CAPTURE_BYTES` (10MB) + `MAX_USER_CAPTURE_QUOTA_BYTES` (250MB); tiered rate limiters. |
