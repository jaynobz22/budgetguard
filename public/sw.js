const CACHE_NAME = 'budgetguard-v5';
const appShell = [
  '/',
  '/index.html',
  '/src/main.jsx',
  '/src/main.css',
  '/src/App.jsx',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      // Pre‑cache navigation HTML only
      return cache.addAll(['/', '/index.html']);
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  // Never intercept /api/ requests – let the worker handle them
  if (event.request.url.includes('/api/')) {
    event.respondWith(fetch(event.request));
    return;
  }

  const request = event.request;
  const url = new URL(request.url);

  // ---- Navigation / HTML requests ----
  if (request.mode === 'navigate' || url.pathname === '/' || url.pathname === '/index.html') {
    event.respondWith((async () => {
      try {
        const resp = await fetch(request);
        if (!resp.headers.get('content-type')?.includes('text/html')) {
          const cache = await caches.open(CACHE_NAME);
          cache.put(request, resp.clone());
        }
        return resp;
      } catch {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(request);
        if (cached) return cached;
        return new Response('Offline', { status: 503 });
      }
    })();
    return;
  }

  // ---- Asset requests (/assets/*) ----
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith((async () => {
      try {
        const resp = await fetch(request);
        // Never cache a response whose Content‑Type includes text/html
        if (resp.headers.get('content-type')?.includes('text/html')) {
          return resp;
        }
        const cache = await caches.open(CACHE_NAME);
        cache.put(request, resp.clone());
        return resp;
      } catch {
        return new Response('Network error', { status: 500 });
      }
    })();
    return;
  }

  // ---- All other requests: stale‑while‑revalidate ----
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;
    try {
      const resp = await fetch(request);
      if (!resp.headers.get('content-type')?.includes('text/html')) {
        cache.put(request, resp.clone());
      }
      return resp;
    } catch {
      return new Response('Offline', { status: 503 });
    }
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) return caches.delete(key);
        })
      )
    )
  );
});
