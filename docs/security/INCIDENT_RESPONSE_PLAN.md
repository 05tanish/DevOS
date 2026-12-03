# DevOS — Incident Response Plan

Practical containment, eradication, recovery, and forensic procedures tailored to DevOS infrastructure.

---

## 1. Severity Classification

| Level | Description | Example Scenarios | Target Response |
|---|---|---|---|
| **SEV-1 (Critical)** | Active credential/database compromise, cross-tenant data access, or RCE | `JWT_SECRET` / DB URL leak, admin account compromise, malicious file served interactively | Immediate (< 15 min) |
| **SEV-2 (High)** | Exposed third-party API key, abused AI quota, leaked Extension token | `GEMINI_API_KEY` / `OPENAI_API_KEY` / `TELEGRAM_BOT_TOKEN` leak, automated abuse | < 1 hour |
| **SEV-3 (Moderate)** | Vulnerable dependency exploitation attempt, repeated brute force | Elevated 401/403 spikes traced in `AuditEvent` or proxy logs | < 24 hours |

---

## 2. Containment & Recovery Playbooks

### A. Suspected Session / `JWT_SECRET` Compromise
1. **Rotate Secret:** Immediately update `JWT_SECRET` in hosting environment variables and redeploy backend (invalidates all signed JWTs immediately).
2. **Purge Caches:** Flush Upstash Redis session keys and truncate or mark `Session` rows expired in PostgreSQL.
3. **Force Password Reset (if account takeover suspected):** Clear user `passwordResetToken` / active `Session` records and notify affected user.

### B. Leaked Chrome Extension Token
1. Users can revoke or regenerate via `POST /api/auth/extension-token` in Settings, immediately replacing the SHA-256 `extensionToken` hash in PostgreSQL.
2. For global containment, null out `User.extensionToken` in Postgres (`UPDATE "User" SET "extensionToken" = NULL;`).

### C. Malicious Upload / Active-Content Incident
1. Check `CaptureAttachment` and `AuditEvent` (`CAPTURE_UPLOADED`) using correlation `X-Request-Id` or `userId`.
2. Verify no untrusted `.svg`/`.html` was written prior to hardening inside `uploads/` or Supabase/Cloudinary buckets; purge offending keys immediately.
3. Verify `private_uploads/` permissions and ensure `private-storage.service.ts` magic-byte checks remained enabled.

### D. AI Provider / VAPID / Storage Secret Exposure
1. Revoke and regenerate exposed API keys (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `CLOUDINARY_API_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `TELEGRAM_BOT_TOKEN`, `RESEND_API_KEY`).
2. If `VAPID_PRIVATE_KEY` rotates, wipe stale rows in `PushSubscription` (`DELETE FROM "PushSubscription";`) so PWAs automatically re-subscribe cleanly with the new public VAPID key.

---

## 3. Forensic Investigation via `AuditEvent`

```sql
SELECT "createdAt", "userId", "action", "entityType", "entityId", "ip", "metadata"
FROM "AuditEvent"
WHERE "createdAt" >= NOW() - INTERVAL '24 hours'
ORDER BY "createdAt" DESC
LIMIT 200;
```

Cross-reference `X-Request-Id` response headers reported by users with Nginx/backend structured logs.

---

## 4. Post-Incident Checklist
- Document root cause and timeline in `docs/security/VULNERABILITY_REGISTER.md`.
- Add a deterministic regression test in `backend/tests/security-pentest.test.ts`.
- Verify staging build and full suite (`npm --prefix backend test`) pass prior to restoring traffic.
