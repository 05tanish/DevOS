# Device & Browser Testing Matrix

## Automated Verification Run in This Branch

- `cd backend && npm run build`: Prisma client generation + TypeScript compilation passed.
- `cd backend && npm test`: 5/5 unit & security tests passed (`tests/upgrade.test.ts` — magic-byte signature validation, capture Zod schemas, timezone & quiet hours, assistant tool allowlist & confirmation gates, and PWA manifest/SW checks).
- `cd frontend && npm run build`: TypeScript + Vite production bundle passed.
- Targeted ESLint on all new PWA, Capture, Notifications, Assistant, Dashboard, and Settings components passed with 0 errors.

## Manual / Physical Device Verification Checklist (Required Before Release)

> Automated desktop simulation cannot fully substitute for real mobile hardware checks over HTTPS.

| Target | Test Case | Expected Behavior |
|---|---|---|
| Android Chrome (Small & Large) | Install prompt + Standalone launch | `beforeinstallprompt` installs; launches standalone without browser URL bar; bottom nav avoids overlap |
| iOS Safari & Installed Home Screen PWA | Share -> Add to Home Screen | Launches standalone with `viewport-fit=cover` safe-area spacing; Web Push available only on iOS 16.4+ Home Screen app |
| Desktop Chrome & Edge | Existing desktop UI parity | Desktop sidebar, Topbar, and `react-grid-layout` dashboard match `main` unchanged |
| Camera Capture | Permission granted / denied / unavailable | Explicit Start Camera trigger; rear camera preferred; tracks stopped on close; gallery fallback works on denial |
| AI Extraction | Invalid image / missing API key | Fails safely into editable manual draft (`FAILED` status) without saving unconfirmed records |
| Voice Assistant | Mic denied / unsupported / Hinglish | Clear error + editable text box fallback; no background listening; interruptible TTS |
| Notifications | Push denied / quiet hours / expired sub | In-app notification center remains active; quiet hours suppress non-urgent push; expired `410` subs cleaned up |
| Security & Auth | Cross-user access / spoofed upload | Other users receive 404 on `/api/capture/:id/media`; `.sh` renamed `.png` rejected by magic-byte check |
