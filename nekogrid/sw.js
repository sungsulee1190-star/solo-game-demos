
const prefix = 'nekogrid:' + self.registration.scope + ':';
const current = prefix + '436a5737c68ef84f';
self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(current);
  await cache.addAll(["index.html","assets/index-BaASvmli.css","assets/index-DHi0a5GE.js","privacy.html","terms.html","policy.css","manifest.webmanifest","cat-icon.svg"].map(file => new URL(file, self.registration.scope)));
  await self.skipWaiting();
})()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  const obsolete = (await caches.keys()).filter(key => key.startsWith(prefix) && key !== current);
  await Promise.all(obsolete.map(key => caches.delete(key)));
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(current);
    const scope = new URL(self.registration.scope);
    const key = event.request.mode === 'navigate' && url.pathname === scope.pathname
      ? new URL('index.html', scope) : event.request;
    return (await cache.match(key)) ?? fetch(event.request);
  })());
});
