# DevOS PWA Setup & Capabilities

## 1. Web App Manifest & Icons

- Manifest: [site.webmanifest](file:///Users/tanishjain/carrer/mainprojects/personalplace/frontend/public/site.webmanifest)
- HTML metadata: [index.html](file:///Users/tanishjain/carrer/mainprojects/personalplace/frontend/index.html) (`viewport-fit=cover`, `apple-mobile-web-app-capable`, `apple-touch-icon`).
- Generated icons under `frontend/public/icons/`:
  - `icon-192.png` (192x192, `any`)
  - `icon-512.png` (512x512, `any`)
  - `icon-maskable-512.png` (512x512, `maskable`)
  - `apple-touch-icon.png` (180x180)

## 2. Service Worker Cache Policy

Implemented in [sw.js](file:///Users/tanishjain/carrer/mainprojects/personalplace/frontend/public/sw.js) and registered in production via [pwa.ts](file:///Users/tanishjain/carrer/mainprojects/personalplace/frontend/src/lib/pwa.ts):
- **Static assets** (`/assets/*`, `/icons/*`, `/site.webmanifest`, `/favicon.png`, `/offline.html`): cache-first within versioned cache `devos-static-v1`.
- **Page navigations**: network-first, falling back to [offline.html](file:///Users/tanishjain/carrer/mainprojects/personalplace/frontend/public/offline.html) when offline.
- **Authenticated API & private media** (`/api/*`, `/uploads/*`, cross-origin requests): **NEVER cached** in the service worker.
- **Updates**: When a new service worker installs, `SwUpdateBanner` prompts the user and sends `{ type: 'SKIP_WAITING' }` on confirmation.

## 3. Platform Installation Instructions & Limitations

- **Android Chrome**: Tap **Install App** in the banner/sidebar/modal or use Chrome's `⋮ -> Install app`.
- **Desktop Chrome / Edge**: Click the install icon in the address bar or **Install App** in the sidebar.
- **iOS Safari**: Tap **Share -> Add to Home Screen** in Safari.
  - **iOS Limitation**: Web Push notifications and standalone mode only work on iOS 16.4+ when launched from the Home Screen icon, not inside Safari tabs or third-party in-app browsers.
- **HTTPS Requirement**: Service Workers, Web Push, Camera (`getUserMedia`), and Microphone require HTTPS in production (`localhost` is permitted in local development).
