importScripts('version.js');
const SHELL = `shell-${APP_VERSION}`;
const SHARE = 'share-v1';
const FILES = ['./', 'index.html', 'app.js', 'version.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL && k !== SHARE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method === 'POST' && url.pathname.endsWith('/share')) {
    e.respondWith(handleShare(e.request));
    return;
  }
  if (e.request.method === 'GET') {
    // Network first so updates show up right away; cache is the offline fallback.
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          if (res.ok) caches.open(SHELL).then((c) => c.put(e.request, res.clone()));
          return res;
        })
        .catch(() => caches.match(e.request, { ignoreSearch: true }))
    );
  }
});

async function handleShare(request) {
  const form = await request.formData();
  const cache = await caches.open(SHARE);
  await cache.delete('file');
  const meta = {};
  for (const k of ['title', 'text', 'url']) meta[k] = form.get(k) || '';
  const file = form.get('media');
  if (file && file.size) {
    await cache.put('file', new Response(file, { headers: { 'Content-Type': file.type || 'application/octet-stream' } }));
  }
  await cache.put('meta', new Response(JSON.stringify(meta), { headers: { 'Content-Type': 'application/json' } }));
  return Response.redirect('./?shared=1', 303);
}
