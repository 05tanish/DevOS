# DevOS frontend

The frontend is a React 19, TypeScript, and Vite single-page application. Routes are defined in `src/router`; authenticated pages share the responsive layout in `src/components/layout`. API access is centralized in `src/lib/api.ts`, while auth, UI, and PWA state live in `src/stores`.

The PWA service worker is served from `public/sw.js` and registered by `src/lib/pwa.ts`. Its current policy caches public static assets and an offline fallback only; private API data is not cached. See [`../docs/PWA_SETUP.md`](../docs/PWA_SETUP.md) for current behavior and limitations.

From the repository root:

```sh
npm run dev:frontend
npm run build --workspace frontend
npm run lint --workspace frontend
```
