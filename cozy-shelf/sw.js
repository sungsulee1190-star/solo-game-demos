const scope = self.registration.scope;
const cacheKey = 'cozy-shelf-v3:' + scope;
const entry = new URL('index.html', scope).href;
const offlineFiles = ['privacy.html', 'terms.html', 'policy.css', 'manifest.webmanifest', 'icon.svg'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const response = await fetch(entry, { cache: 'reload' });
    if (!response.ok) throw new Error('Game entry unavailable');
    const html = await response.clone().text();
    const assets = [...html.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g)]
      .map(match => new URL(match[1], entry));
    const cache = await caches.open(cacheKey);
    await cache.addAll([...assets, ...offlineFiles.map(file => new URL(file, scope))]);
    await cache.put(entry, response);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const oldKeys = (await caches.keys()).filter(key =>
      key.startsWith('cozy-shelf-v') && key.endsWith(':' + scope) && key !== cacheKey);
    await Promise.all(oldKeys.map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const sameGame = event.request.url.startsWith(scope);
  if (event.request.method !== 'GET' || !sameGame) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheKey);
    if (event.request.mode === 'navigate') {
      try { return await fetch(event.request); }
      catch {
        const url = new URL(event.request.url);
        url.search = '';
        const offlineUrl = url.href === scope ? entry : url.href;
        return await cache.match(offlineUrl) ?? Response.error();
      }
    }
    const cached = await cache.match(event.request);
    return cached ?? fetch(event.request);
  })());
});
