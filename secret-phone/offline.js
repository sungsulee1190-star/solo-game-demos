
const prefix = 'secret-phone:' + self.registration.scope + ':'
const name = prefix + "6aa0bc016a0f65cf"
const files = ["ASSETS_CREDITS.json","PREACT_LICENSE.txt","app-ads.txt","assets/index-B7qAN0bO.css","assets/index-BA4Sfrcx.js","index.html","manifest.webmanifest","phone-192.png","phone-512.png","phone.svg","policy.css","privacy.html","terms.html"]
self.addEventListener('install', event => {
  event.waitUntil(caches.open(name).then(cache => cache.addAll(files)).then(() => self.skipWaiting()))
})
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith(prefix) && key !== name)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return
  const scope = new URL(self.registration.scope)
  const entry = url.pathname.slice(scope.pathname.length) || 'index.html'
  if (!files.includes(entry)) return
  event.respondWith(caches.open(name).then(cache => cache.match(entry)).then(hit => hit || fetch(event.request)))
})
