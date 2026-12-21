/* DevOS Service Worker — Safe Static Shell + Web Push
 * Security rules:
 *  - NEVER cache /api/*, /uploads/*, authenticated responses, or private media.
 *  - Cache only versioned public static assets & offline fallback.
 */

const CACHE_VERSION = 'devos-static-v3';
const OFFLINE_URL = '/offline.html';

const PRECACHE_URLS = [
  '/',
  '/index.html',
  OFFLINE_URL,
  '/site.webmanifest',
  '/favicon.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => {
      return cache.addAll(PRECACHE_URLS).catch(() => undefined);
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith('devos-static-') && key !== CACHE_VERSION)
          .map((oldKey) => caches.delete(oldKey))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

function isCacheableStaticAsset(url) {
  if (url.origin !== self.location.origin) return false;
  if (url.pathname.startsWith('/api/')) return false;
  if (url.pathname.startsWith('/uploads/')) return false;

  return (
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname === '/site.webmanifest' ||
    url.pathname === '/favicon.png' ||
    url.pathname === '/logo.png' ||
    url.pathname === OFFLINE_URL
  );
}

function safeAppUrl(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || /[\u0000-\u001f\\]/.test(value)) return '/';
  try {
    const url = new URL(value, self.location.origin);
    if (url.origin !== self.location.origin || url.username || url.password || !url.pathname.startsWith('/')) return '/';
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return '/';
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never intercept or cache API calls, uploads, or cross-origin requests
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/uploads/')) {
    return;
  }

  // Navigation requests: network-first, fall back to the cached app shell.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(CACHE_VERSION);
        const offline = await cache.match(request, { ignoreSearch: true }) || await cache.match('/') || await cache.match('/index.html') || await cache.match(OFFLINE_URL);
        return offline || new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } });
      })
    );
    return;
  }

  // Public static assets only: cache-first for immutable hashed chunks,
  // stale-while-revalidate for icons & manifest so PWA metadata refreshes cleanly.
  if (isCacheableStaticAsset(url)) {
    const isMutableManifestOrIcon =
      url.pathname === '/site.webmanifest' || url.pathname.startsWith('/icons/');

    if (isMutableManifestOrIcon) {
      event.respondWith(
        caches.open(CACHE_VERSION).then((cache) =>
          cache.match(request).then((cached) => {
            const networkFetch = fetch(request)
              .then((response) => {
                if (response && response.status === 200 && response.type === 'basic') {
                  cache.put(request, response.clone());
                }
                return response;
              })
              .catch(() => cached);
            return cached || networkFetch;
          })
        )
      );
      return;
    }

    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      })
    );
  }
});

// ─── Web Push Notifications (minimal non-sensitive payload only) ──────────────
self.addEventListener('push', (event) => {
  let payload = {
    title: 'DevOS Reminder',
    body: 'You have a new update in DevOS.',
    url: '/',
    tag: 'devos-notification',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = {
        title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.slice(0, 80) : payload.title,
        body: typeof parsed.body === 'string' && parsed.body.trim() ? parsed.body.slice(0, 140) : payload.body,
        url: safeAppUrl(parsed.url),
        tag: typeof parsed.tag === 'string' ? parsed.tag : payload.tag,
      };
    } catch {
      const text = event.data.text();
      if (text) payload.body = text.slice(0, 140);
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: payload.tag,
      data: { url: payload.url },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = event.notification?.data?.url;
  const targetUrl = safeAppUrl(rawUrl);

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.navigate(targetUrl).catch(() => undefined);
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
