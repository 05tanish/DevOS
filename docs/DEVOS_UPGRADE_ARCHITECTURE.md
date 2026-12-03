# DevOS Upgrade Architecture & Baseline

## 1. Baseline Summary (Branch: `feat/devos-pwa-upgrade`)

- **Repository**: npm workspaces (`frontend/`, `backend/`) + Chrome MV3 extension (`job-capture-extension/`)
- **Frontend**: React 19 (`^19.2.6`), Vite 8 (`^8.0.12`), TypeScript (`~6.0.2`), Tailwind CSS (`^3.4.19`), Zustand (`^5.0.14`), React Router (`^7.17.0`), Axios (`withCredentials: true`)
- **Backend**: Node.js `v22.20.0`, Express (`^4.21.1`), TypeScript (`^5.7.2`), Prisma (`^5.22.0`) + PostgreSQL (Neon), Upstash Redis REST, Resend, `node-telegram-bot-api`, `node-cron`
- **Baseline Checks**:
  - `frontend`: `npm run build` (`tsc -b && vite build`) passes cleanly.
  - `backend`: `npx tsc --noEmit` & `npm run build` pass cleanly.
  - `frontend`: `npm run lint` reports pre-existing lint issues across legacy pages (tracked separately; all new code adheres to strict TypeScript and lint rules).

## 2. Preservation Guarantees

All existing modules and contracts remain intact:
- Existing routes: `/api/auth`, `/api/profile`, `/api/dashboard`, `/api/dsa`, `/api/dsa-concepts`, `/api/notes`, `/api/planner`, `/api/jobs`, `/api/resources`, `/api/books`, `/api/github`, `/api/analytics`, `/api/reminders`, `/api/users`, `/api/projects`, `/api/hackathons`, `/api/priorities`, `/api/ai`, `/api/logs`, `/api/contacts`, `/api/placement`, `/api/college-placement`.
- Chrome Job Capture Extension API (`/api/jobs/import`, `/api/auth/extension-*`, `/api/contacts`).
- Telegram Bot polling service and existing scheduled cron jobs.
- Existing Prisma tables and user data (only additive tables and optional/defaulted columns are introduced).

## 3. New Capabilities Added Incrementally

1. **PWA + Responsive Mobile Shell**:
   - Properly sized icons (`192x192`, `512x512`, `maskable-512x512`, `apple-touch-icon` `180x180`) + updated `site.webmanifest`.
   - Service worker (`frontend/public/sw.js`) with explicit static-only caching (never caches `/api/*`, tokens, or private media), offline fallback (`frontend/public/offline.html`), update prompt, and Web Push notification click handling.
   - Mobile bottom navigation (`MobileBottomNav.tsx`), safe-area layout support, network status indicator, and platform-aware install instructions (Android Chrome, iOS Safari, Desktop Chrome/Edge).
2. **Smart Camera Capture (`Capture` module)**:
   - Explicit user-triggered camera capture (`getUserMedia`) with rear/front toggle, track cleanup on unmount/close, crop/rotate, gallery/file fallback, and capture history.
   - Private media storage adapter (`private-storage.service.ts`) with magic-byte validation and authenticated media streaming (`/api/capture/:id/media`).
   - Structured AI extraction with Zod validation and prompt-injection isolation for Job, DSA, Note, Task, and Document captures, always requiring user confirmation before saving to existing modules.
3. **Notification Engine & Web Push (`Notifications` module)**:
   - VAPID-backed Web Push subscriptions, per-user timezone & quiet-hours scheduling, deduplication keys, retry limits, expired subscription cleanup, and minimal generic push payloads.
   - In-app Notification Center always active regardless of browser push permission.
4. **AI Assistant, Action Registry & Voice (`Assistant` module)**:
   - Allowlisted backend tool registry delegating to existing module services with Zod validation, ownership checks, confirmation cards for high-impact writes, idempotency protection, Hinglish + English support, and push-to-talk voice input.
5. **Control Center & Privacy Controls**:
   - Dashboard quick actions, recent captures, and upcoming reminders without disrupting existing `react-grid-layout` widgets.
   - Settings tabs for permissions, push devices, quiet hours, timezone, capture/conversation deletion, and session management.
