# DevOS — Security Architecture & Mobile PWA Defense-in-Depth

Comprehensive reference for DevOS runtime security architecture, with dedicated coverage of **Mobile & Progressive Web App (PWA) Security (Items A–I)**.

---

## 1. Core API & Data Security Architecture

- **Edge & Headers Layer:** Vercel (`frontend/vercel.json`) and Nginx (`nginx/nginx.conf`) enforce HSTS (`max-age=31536000; includeSubDomains`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and strict `Permissions-Policy`. Express Helmet applies API CSP (`default-src 'none'; frame-ancestors 'none'`) and disables `x-powered-by`.
- **Origin & CSRF Defense Layer (`security.middleware.ts`):** `isAllowedCorsOrigin()` enforces explicit `FRONTEND_URL` / `CORS_ORIGINS` allowlisting (`chrome-extension://` permitted solely for extension API token auth; dev localhost only when `NODE_ENV !== 'production'`). `csrfOriginGuard` rejects cookie-authenticated state-changing requests originating from untrusted origins or `chrome-extension://` origins with `403`.
- **Authentication & Authorization:** JWT authentication backed by PostgreSQL `Session` and Upstash Redis cache (`auth.middleware.ts`). `revokeSession()` and `revokeOtherSessions()` atomically clear both Postgres rows and Redis entries. Admin routes require `requireAdmin`; tenant routes scope strictly by `req.user.userId` plus foreign-key ownership verification.
- **Validation, Upload Vault & AI Safety:** Global `2mb` JSON limit (`15mb` scoped to `/api/jobs/import`); field allowlists across modules (`sanitize*Payload`); magic-byte signature verification and SHA-256 checksums for Smart Captures (`private_uploads/` via `private-storage.service.ts`) and PDF resumes; untrusted prompt delimiting, Zod schema validation, explicit `aiConsentGranted`, and `WRITE_HIGH` confirmation gates + `idempotencyKey` on AI Assistant actions.

---

## 2. Mobile & PWA Security Architecture (Items A–I)

### A. Token, Session & Offline Storage Security
- **Primary Web Auth:** Uses `HttpOnly` `access_token` cookies paired with server-side `Session` + Redis validation; raw JWTs were removed from the `/api/auth/login` JSON response body.
- **Offline Storage Hygiene:** User secrets, JWTs, captures, notes, jobs, and transcripts are **never persisted** into IndexedDB or unencrypted offline caches. Offline mode serves only the static shell & fallback page.

### B. Service Worker & Cache API Isolation
- Implemented in [sw.js](file:///Users/tanishjain/carrer/mainprojects/personalplace/frontend/public/sw.js).
- `fetch` handler immediately exits (`return;`) without intercepting or writing to Cache API for:
  - `/api/*` endpoints
  - `/uploads/*` authenticated media paths
  - Any cross-origin URL (`url.origin !== self.location.origin`)
- Only explicit static shell paths (`/assets/*`, `/icons/*`, `/site.webmanifest`, `/favicon.png`, `/logo.png`, `/offline.html`) from HTTP `200` `basic` same-origin responses are cached.
- Authenticated capture previews (`/api/capture/:id/media`) force `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`.

### C. Manifest, Installability & Origin Integrity
- [site.webmanifest](file:///Users/tanishjain/carrer/mainprojects/personalplace/frontend/public/site.webmanifest) binds `start_url` and `scope` to `/` with `display: standalone`, preventing standalone scope hijacking.
- `frame-ancestors 'none'` (both Helmet & Vercel CSP) + `X-Frame-Options: DENY` block clickjacking of standalone PWA views inside malicious iframes.

### D. Camera, Microphone & File Upload Security
- **Explicit User Gesture Only:** `CaptureModal` and `VoiceInputButton` invoke browser media (`<input capture="environment">` / SpeechRecognition) strictly on user interaction, never silently in background tabs.
- **Permission Minimization:** `Permissions-Policy: camera=(self), microphone=(self), geolocation=()` disables unneeded sensors (`geolocation=()`) while scoping camera/mic strictly to self origin.
- **Server-Side Verification:** Uploads enforce `MAX_CAPTURE_BYTES` (10MB), `250MB` user quota, magic-byte inspection (`JPEG/PNG/WebP/GIF/PDF`), MIME-extension verification, UUID storage names, and path traversal containment.

### E. Web Push & Notification Privacy
- VAPID private keys stay exclusively in backend environment secrets (`env.VAPID_PRIVATE_KEY`).
- Push payloads sent via `web-push` carry **generic non-sensitive notifications** (`"DevOS Reminder"` / generic summary) so sensitive task names, salaries, or personal notes never leak onto mobile lock screens.
- HTTP `404`/`410` expired endpoints are pruned automatically from `PushSubscription`.

### F. Strict CSP & XSS Defense Across Mobile & Desktop
- Removed the legacy inline `<script>` shim from `frontend/index.html` into `frontend/src/main.tsx` so `frontend/vercel.json` enforces `script-src 'self'` without `'unsafe-inline'`, alongside `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `worker-src 'self'`.
- Chrome extension UI replaces raw `.innerHTML` interpolation with `document.createElement` + `textContent`.

### G. Mobile Browser & OS Platform Specifics (iOS Safari & Android Chrome)
- **iOS Standalone Considerations:** Web Push notifications on iOS require the PWA to be added to the Home Screen (iOS 16.4+), surfaced cleanly in UI guides without silent failures.
- **Cross-Origin Cookie vs Standalone Storage:** iOS ITP treats third-party cookies strictly; production deployments using custom frontend + backend subdomains should mount API under same-site subdomain (`api.example.com` + `app.example.com`) over TLS with strict `CORS_ORIGINS`.
- **Viewport & Modal Isolation:** `dialog:modal { overscroll-behavior: contain; }` in `frontend/src/index.css` prevents background scroll/bounce bleed on mobile overlays.

### H. Chrome Extension Trust Boundary
- Extension (`job-capture-extension`) declares minimal active-tab/storage permissions in `manifest.json`, authenticates via `X-Extension-Token` (hashed with SHA-256 at rest), and validates `sender.id === chrome.runtime.id` inside `service-worker.ts`.
- Backend `csrfOriginGuard` blocks `chrome-extension://` origins from riding browser `access_token` cookies on state-changing routes.

### I. Multi-Device Session Sync & Revocation
- **Privacy & Devices UI:** `PrivacyDevicesPanel.tsx` lets users inspect active sessions, trigger single-device `DELETE /api/auth/sessions/:id` or bulk `DELETE /api/auth/sessions/others`, wipe capture history, and control AI consent.
- **Immediate Enforcement:** Both Postgres `Session` deletion and Redis `deleteSession()` cache eviction run together so revoked mobile or lost devices fail authentication on their very next API call.
