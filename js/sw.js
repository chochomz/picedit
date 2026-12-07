const CACHE_NAME = 'photo-conv-v1';
const ASSETS = [
  './', './index.html', './manifest.json', './icon.svg', './css/app.css',
  './js/gate.js', './js/presets.js', './js/gif-encoder.js',
  './js/crop-snap.js', './js/converter.js', './js/app.js',
  './lib/cropper.min.css', './lib/cropper.min.js', './lib/jspdf.umd.min.js', './lib/fflate.min.js'
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(ASSETS)).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  if (new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request).then((c) => c || fetch(e.request)));
});