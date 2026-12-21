# DevOS

DevOS is a mobile-first personal productivity and utility app. It brings daily planning, notes, reminders, an AI assistant, private captures, notifications, and personal wellbeing tools into one account.

The repository is a modular monolith: a React and TypeScript PWA communicates with an Express and TypeScript API. PostgreSQL is accessed through Prisma and persisted sessions are checked on each authenticated request for immediate revocation. Redis is optional for rate limits and selected caches; Cloudinary and local/private storage adapters handle files. Scheduled work currently runs inside the API process. The Chromium capture extension remains in this repository as a separate client.

## Current capabilities

- Account registration, email verification, sign-in, password reset, and device sessions.
- Planner tasks, priorities, notes, reminders, and dashboard.
- AI assistant, voice input, smart capture, and notification center with optional Web Push.
- Books, saved resources, personal wellbeing tracking, and settings.
- Installable PWA with cached app shell and IndexedDB-backed offline task and note create, update, delete, synchronization, and conflict choices. Offline data is account-scoped and cleared on sign-out after a discard prompt. See `docs/PWA_SETUP.md` for restart and local-storage limits.

The repository still contains career and developer-focused modules, routes, and data models from its earlier direction. They remain in the codebase and are not presented as the product focus here; their cleanup or migration needs a separate reviewed milestone.

## Repository map

```text
backend/                 Express API, feature modules, services, jobs, Prisma schema/migrations
frontend/                React PWA, feature pages, shared components, service worker
job-capture-extension/   Chromium extension client
docs/                    Feature, deployment, PWA, and security documentation
docker-compose.yml       Container configuration (review deployment prerequisites below)
```

## Local development

Requirements: Node.js 18 or newer, npm, and PostgreSQL. Some integrations require provider credentials; see `.env.example` and the backend environment validation for the current set.

1. Copy `.env.example` to `.env` and provide database/auth values. Do not commit secrets.
2. Install workspace dependencies from the repository root with `npm install`.
3. Generate Prisma clients and apply the checked-in migrations:

   ```sh
   cd backend
   npx prisma generate
   npx prisma migrate deploy
   cd ..
   ```

The scheduler lease and assistant execution migrations are additive. The session hardening change hashes database token values without a schema change; existing sessions created before that deployment will need to sign in again.

4. Start the frontend and API with `npm run dev`.

The frontend defaults to `http://localhost:5173`; the backend defaults to `http://localhost:4000` in development. Root `npm run dev` starts both processes. The API health endpoint is `/health`.

For schema development, create a migration with `npx prisma migrate dev --name <description>` and commit the migration. Do not use `prisma db push` as a production deployment step.

## Checks

- Frontend production build: `npm run build --workspace frontend`
- Frontend lint: `npm run lint --workspace frontend`
- Backend tests: `npm test --workspace devos-backend`
- Backend compile: `npm run build --workspace devos-backend`

## PWA and deployment notes

See `docs/PWA_SETUP.md` and `docs/DEPLOYMENT.md` in the working tree for PWA and deployment details. The current service worker deliberately avoids caching API responses and private uploads. Install and push features require HTTPS outside localhost. The README previously referenced `docker-compose.dev.yml`, but that development compose file is absent; `docker-compose.yml` and `nginx/nginx.conf` are present.

## Product direction

DevOS is evolving toward an everyday personal productivity and utility app, including planning, AI, document and code scanning, secure personal storage, multilingual assistance, calendar features, and personal finance. Items in that direction are not necessarily implemented; use the routes and feature documentation to distinguish shipped capabilities from planned work.
