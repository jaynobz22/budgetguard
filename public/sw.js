const CACHE_NAME = 'budgetguard-v18-voice-confirm-settings-stock';

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const response = await fetch('/index.html', { cache: 'reload' });
    if (!response.ok) throw new Error('Cannot cache app shell');
    const html = await response.clone().text();
    await cache.put('/index.html', response.clone());
    await cache.put('/', response);
    // Vite production entry files must be available even if first loaded before
    // this service worker controls the page. Never cache account/API responses.
    const assets = [...new Set([...html.matchAll(/(?:src|href)=["']([^"']+)["']/g)]
      .map(match => match[1])
      .filter(path => path.startsWith('/assets/') && /\.(js|css)(?:\?|$)/.test(path)))];
    await cache.addAll([...assets, '/budgetguard-icon.svg', '/manifest.webmanifest']);
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('budgetguard-') && key !== CACHE_NAME) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin ||
      url.pathname === '/api' || url.pathname.startsWith('/api/')) return;

  const navigation = request.mode === 'navigate' || url.pathname === '/' || url.pathname === '/index.html';
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      const response = await fetch(request);
      if (response.ok && response.type !== 'opaque') {
        const isHtml = response.headers.get('content-type')?.includes('text/html');
        if (navigation && isHtml) {
          await cache.put('/index.html', response.clone());
        } else if (!isHtml) {
          await cache.put(request, response.clone());
        }
      }
      return response;
    } catch {
      const cached = navigation ? await cache.match('/index.html') : await cache.match(request, { ignoreVary: true });
      return cached || new Response('Offline: open BudgetGuard online first to cache this file.', {
        status: 503, headers: { 'Content-Type': 'text/plain' }
      });
    }
  })());
});
