/* AI Catalog service worker — offline shell + cached catalog data */
const CACHE = 'ai-catalog-v1';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon.svg'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL).catch(() => {});
    self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

async function store(cache, request, response) {
  try { if (response && response.ok) await cache.put(request, response.clone()); } catch (e) {}
}

/* Always try the network first, fall back to the cached copy when offline. */
async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    await store(cache, request, response);
    return response;
  } catch (e) {
    const cached = await cache.match(request);
    if (cached) return cached;
    throw e;
  }
}

/* Serve from cache immediately, refresh it in the background. */
async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) {
    fetch(request).then(r => store(cache, request, r)).catch(() => {});
    return cached;
  }
  const response = await fetch(request);
  await store(cache, request, response);
  return response;
}

const isData = url => /(^|\.)raw\.githubusercontent\.com$/.test(url.host) || /README\.md$/i.test(url.pathname);
const isFont = url => url.host === 'fonts.googleapis.com' || url.host === 'fonts.gstatic.com';

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request).catch(() => caches.match('./index.html')));
    return;
  }

  if (url.origin === self.location.origin) {
    event.respondWith(isData(url) ? networkFirst(request) : cacheFirst(request));
    return;
  }

  if (isData(url)) { event.respondWith(networkFirst(request)); return; }
  if (isFont(url)) { event.respondWith(cacheFirst(request)); return; }
});
