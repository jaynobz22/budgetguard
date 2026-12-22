const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
function harness() {
  const handlers = {}, saved = new Map();
  const key = req => typeof req === 'string' ? req : new URL(req.url).pathname;
  const cache = {
    put: async (req, res) => saved.set(key(req), res.clone()),
    match: async (req, options) => {
      // Production static hosts can Vary: Origin. A module request carries
      // different headers from install-time precaching, but it is the same public file.
      if (typeof req !== 'string' && key(req).startsWith('/assets/') && !options?.ignoreVary) return undefined;
      return saved.get(key(req))?.clone();
    },
    addAll: async paths => { for (const p of paths) saved.set(p, new Response('asset')); }
  };
  let offline = false;
  const scope = {
    Response, URL, Set,
    self: {location: {origin: 'https://budgetguard.cc'}, clients: {claim: async () => {}}, addEventListener: (type, fn) => { handlers[type] = fn; }},
    caches: {open: async () => cache, keys: async () => [], delete: async () => true},
    fetch: async req => {
      if (offline) throw new Error('offline');
      const path = key(req);
      if (path === '/index.html' || path === '/') return new Response('<html><script src="/assets/app.js"></script><link href="/assets/app.css"></html>', {headers: {'content-type': 'text/html'}});
      return new Response('online asset', {headers: {'content-type': 'text/javascript'}});
    }
  };
  vm.runInNewContext(fs.readFileSync('public/sw.js', 'utf8'), scope);
  const install = async () => { let done; handlers.install({waitUntil: promise => {done = promise;}}); await done; };
  const request = (path, mode = 'cors', method = 'GET') => { let response; handlers.fetch({request: {url: `https://budgetguard.cc${path}`, mode, method}, respondWith: promise => { response = promise; }}); return response; };
  return {saved, install, request, goOffline: () => {offline = true;}};
}
test('successful online installation caches the page and production JS/CSS for offline reopening', async () => {
  const h = harness(); await h.install();
  assert.ok(h.saved.has('/assets/app.js')); assert.ok(h.saved.has('/assets/app.css'));
  h.goOffline();
  const res = await h.request('/', 'navigate'); assert.equal(res.status, 200); assert.match(await res.text(), /<html>/);
  assert.equal((await h.request('/assets/app.js')).status, 200);
});
test('a previously visited help page reopens with the cached shell offline', async () => {
  const h = harness(); await h.install(); h.goOffline();
  assert.equal((await h.request('/faq', 'navigate')).status, 200);
});
test('offline private APIs and non-GET requests are never answered from the cache', async () => {
  const h = harness(); await h.install(); h.goOffline();
  assert.equal(h.request('/api/auth/me'), undefined);
  assert.equal(h.request('/api/purchases'), undefined);
  assert.equal(h.request('/api/subscription', 'cors', 'POST'), undefined);
});
test('uncached files report offline rather than pretending that a request succeeded', async () => {
  const h = harness(); await h.install(); h.goOffline();
  assert.equal((await h.request('/assets/missing.js')).status, 503);
});

test('public cached assets remain usable when module-request headers differ from precaching', async () => {
  const h = harness(); await h.install(); h.goOffline();
  const res = await h.request('/assets/app.js', 'cors');
  assert.equal(res.status, 200); assert.equal(await res.text(), 'asset');
});
