# Deployment & Rollback Guide

## 1. Environment Configuration

Copy placeholders from [.env.example](file:///Users/tanishjain/carrer/mainprojects/personalplace/.env.example):
- **VAPID Keys (required for Browser Web Push)**:
  ```bash
  npx web-push generate-vapid-keys
  ```
  Set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` on the backend only. Never expose `VAPID_PRIVATE_KEY` in `frontend/`.
- **Private Capture Storage**:
  - `PRIVATE_STORAGE_DIR=private_uploads` (ensure persistent volume mount in Docker/Railway if not using `PRIVATE_SUPABASE_BUCKET`).
  - `MAX_CAPTURE_BYTES=10485760`
  - `MAX_USER_CAPTURE_QUOTA_BYTES=262144000`
- **AI Providers**:
  - `GEMINI_API_KEY` / `GEMINI_MODEL=gemini-2.5-flash`
  - `OPENAI_API_KEY` / `OPENAI_MODEL=gpt-4o-mini`
  - `AI_RATE_LIMIT_MAX=30`

## 2. Database Migrations

Three additive migrations were added under `backend/prisma/migrations/`:
1. `20261203000001_add_capture_and_audit`
2. `20261203000002_add_notifications_and_push`
3. `20261203000003_add_ai_assistant`

Run migrations safely against your PostgreSQL database before deploying the updated backend:
```bash
cd backend
npx prisma migrate deploy
npx prisma generate
```

## 3. HTTPS Requirements

- Browser Service Workers, `PushManager`, `Notification`, `navigator.mediaDevices.getUserMedia`, and `SpeechRecognition` require HTTPS in production (`localhost` works for local dev).

## 4. Rollback Plan

1. Switch deployment back to `main` (all work is isolated on `feat/devos-pwa-upgrade`).
2. Because all schema changes are purely additive (`CREATE TABLE` / `ADD COLUMN` with defaults), rolling back the application containers does **not** break existing tables or require destructive database drops.
