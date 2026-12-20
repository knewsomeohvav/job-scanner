// Job Scanner service worker: lets the app open and scan with no signal.
// Bump VERSION whenever index.html changes so phones pick up the new version.
const VERSION = 'v1';
const CACHE = 'jobscanner-' + VERSION;
const LIB = 'https://cdn.jsdelivr.net/npm/html5-qrcode@2.3.8/html5-qrcode.min.js';
const SHELL = ['./', './index.html', './manifest.json', './icon.png', './config.json', './materials.csv', './jobs.csv'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(async c => {
    await c.addAll(SHELL);
    try { await c.add(new Request(LIB, { mode: 'cors' })); } catch (err) {}
  }).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // Scanner library: cache first.
  if (e.request.url.startsWith('https://cdn.jsdelivr.net/')) {
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })));
    return;
  }
  if (url.origin !== location.origin) return;
  // App files and data: try the network first so updates arrive, fall back to the saved copy offline.
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(new Request(url.pathname), copy)); }
    return r;
  }).catch(() => caches.match(new Request(url.pathname)).then(hit => hit || caches.match('./index.html'))));
});
