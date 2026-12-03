# Notification Engine & Web Push

## Channels

1. **In-App Notification Center** ([NotificationCenterDrawer.tsx](file:///Users/tanishjain/carrer/mainprojects/personalplace/frontend/src/components/notifications/NotificationCenterDrawer.tsx)): Always active regardless of browser push permission. Supports mark-read, mark-all-read, snooze (1h), and dismiss.
2. **Browser Web Push** ([notifications.service.ts](file:///Users/tanishjain/carrer/mainprojects/personalplace/backend/src/modules/notifications/notifications.service.ts), [pushClient.ts](file:///Users/tanishjain/carrer/mainprojects/personalplace/frontend/src/lib/pushClient.ts)): Uses `web-push` with VAPID keys stored strictly on the backend (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`).
3. **Existing Telegram Integration**: Preserved intact; per-source channel preferences allow coordinating In-App, Push, and Telegram.

## Privacy & Reliability

- **Minimal Payloads**: `buildGenericPushPayload()` sends only generic non-sensitive notification titles/summaries over third-party push relays (never job descriptions, notes, or private capture details).
- **Timezone & Quiet Hours**: [timezone.util.ts](file:///Users/tanishjain/carrer/mainprojects/personalplace/backend/src/modules/notifications/timezone.util.ts) evaluates `Profile.timezone` (IANA) and `quietHoursStart` / `quietHoursEnd` (supporting overnight ranges like `22:30`–`07:30`). Non-urgent push notifications are suppressed during quiet hours.
- **Deduplication**: `@@unique([userId, dedupeKey])` guarantees idempotent delivery across scheduled sweeps (every 30 minutes in [scheduler.ts](file:///Users/tanishjain/carrer/mainprojects/personalplace/backend/src/jobs/scheduler.ts)) and on-demand syncs.
- **Subscription Lifecycle**: Failed HTTP `404`/`410` push endpoints are automatically deleted; transient failures retry up to 3 attempts before marking subscriptions inactive at 5 consecutive failures.
