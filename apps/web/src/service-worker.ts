self.addEventListener('install', (event: any) => {
  event.waitUntil((async () => {
    const cache = await caches.open('riba-cache-v1');
    await cache.addAll(['/','/index.html']);
  })());
});

self.addEventListener('fetch', (event: any) => {
  event.respondWith((async () => {
    const cached = await caches.match(event.request);
    return cached || fetch(event.request);
  })());
});
