// При публикации новой версии измените VERSION.
const VERSION = '1';
const PREFIX = 'rock-metronome:' + self.registration.scope + ':';
const CACHE = PREFIX + VERSION;
const FILES = [
  'index.html', 'style.css', 'engine.js', 'app.js', 'manifest.webmanifest',
  'icon-192.png', 'icon-512.png', 'apple.png'
].map(path => new URL(path, self.registration.scope).href);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache =>
    cache.addAll(FILES.map(url => new Request(url, {cache: 'reload'})))
  ));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const {request} = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  url.search = '';
  if (request.mode === 'navigate' && url.href === self.registration.scope) {
    url.href = FILES[0];
  }
  if (!FILES.includes(url.href)) return;
  event.respondWith(caches.open(CACHE).then(async cache =>
    (await cache.match(url.href)) || fetch(request)
  ));
});
