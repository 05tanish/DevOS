# Security Architecture & Audit Findings

> For full security documentation, threat modeling, vulnerability tracking, penetration test results, standards traceability, and incident response playbooks, see the deliverables in [docs/security/](file:///Users/tanishjain/carrer/mainprojects/personalplace/docs/security/SECURITY_AUDIT_REPORT.md):
> - [SECURITY_AUDIT_REPORT.md](file:///Users/tanishjain/carrer/mainprojects/personalplace/docs/security/SECURITY_AUDIT_REPORT.md)
> - [THREAT_MODEL.md](file:///Users/tanishjain/carrer/mainprojects/personalplace/docs/security/THREAT_MODEL.md)
> - [VULNERABILITY_REGISTER.md](file:///Users/tanishjain/carrer/mainprojects/personalplace/docs/security/VULNERABILITY_REGISTER.md)
> - [SECURITY_REMEDIATION_LOG.md](file:///Users/tanishjain/carrer/mainprojects/personalplace/docs/security/SECURITY_REMEDIATION_LOG.md)
> - [PENETRATION_TEST_REPORT.md](file:///Users/tanishjain/carrer/mainprojects/personalplace/docs/security/PENETRATION_TEST_REPORT.md)
> - [SECURITY_CHECKLIST.md](file:///Users/tanishjain/carrer/mainprojects/personalplace/docs/security/SECURITY_CHECKLIST.md)
> - [INCIDENT_RESPONSE_PLAN.md](file:///Users/tanishjain/carrer/mainprojects/personalplace/docs/security/INCIDENT_RESPONSE_PLAN.md)
> - [SECURITY_ARCHITECTURE.md](file:///Users/tanishjain/carrer/mainprojects/personalplace/docs/security/SECURITY_ARCHITECTURE.md)

## 1. Upgrade Security Controls

- **Authentication & User Scoping**: All `/api/capture`, `/api/notifications`, `/api/assistant`, and `/uploads` endpoints enforce `authenticate` middleware (`req.user.userId` only — client-supplied `userId` is stripped).
- **Private Capture Storage** ([private-storage.service.ts](file:///Users/tanishjain/carrer/mainprojects/personalplace/backend/src/services/private-storage.service.ts)): Validates magic bytes (`JPEG`, `PNG`, `WebP`, `GIF`, `PDF`), enforces size & per-user quotas, generates UUID keys, stores outside `/uploads`, and streams via `GET /api/capture/:id/media` with `Cache-Control: private, no-store` and `nosniff`.
- **Service Worker Cache Isolation** ([sw.js](file:///Users/tanishjain/carrer/mainprojects/personalplace/frontend/public/sw.js)): Explicitly skips `/api/*`, `/uploads/*`, and cross-origin requests.
- **AI Safety & Anti-Prompt Injection**: Prompts isolate untrusted user/OCR data, validate tool args with Zod, require `aiConsentGranted` for private documents, enforce `WRITE_HIGH` confirmation gates + `idempotencyKey`, and enforce `aiLimiter`.
- **Web Push Privacy**: VAPID private keys remain backend-only; payloads carry generic non-sensitive alerts.

## 2. Hardening Remediations Applied Across Legacy Baseline

The following legacy vulnerabilities were discovered and **remediated** during the security audit (verified by `backend/tests/security-pentest.test.ts`):
- **CORS & CSRF**: Replaced wildcard CORS reflection with `isAllowedCorsOrigin()` and added `csrfOriginGuard` to block cookie-backed mutations from untrusted and `chrome-extension://` origins.
- **Mass Assignment & SSRF**: Added explicit payload allowlists and foreign-key ownership checks across `jobs`, `planner`, `books`, `notes`, `resources`, `projects`, `college-placement`, and `job-import`, plus domain allowlist and path containment on `downloadResume`.
- **Uploads Hardening**: Locked `/uploads` behind `authenticate`, blocked active content (`.html/.htm/.svg/.js/.mjs/.xml`), propagated Multer validation errors (`400`), and enforced `%PDF-` signature checks on resume uploads.
- **Crypto & Session Eviction**: Replaced `Math.random()` token helper with `crypto.randomBytes(32)`, added SHA-256 token hashing for verify/reset/extension tokens, and wired `redis.deleteSession` into `revokeSession()` and `revokeOtherSessions()`.
- **Frontend, Extension & Infra**: Moved inline script out of `index.html` into `main.tsx` for strict `script-src 'self'` CSP, fixed `SettingsPage` password change to `POST /auth/change-password`, eliminated `.innerHTML` DOM XSS in Chrome extension `popup.ts`, added `sender.id` checks, hardened `vercel.json`, `Dockerfile` (`USER node`), and `nginx/nginx.conf`.
