const CACHE_NAME = 'picbox-v2.8.18';
const ASSETS = [
  './', './index.html', './manifest.json', './picbox_help.html', './data/logos_data.json',
  './picbox_logo.png', './kpicbox_logo.png', './klpicbox_logo.png', './picbox_login.png',
  './css/app.css', './css/skins.css',
  './js/gate.js', './js/skin.js', './js/presets.js', './js/gif-encoder.js',
  './js/crop-snap.js', './js/filter-engine.js',
  './js/pro-filters.js', './js/pro-effects.js', './js/preset-db.js', './js/pro-studio.js',
  './js/draw-engine.js', './js/overlay-editor.js', './js/converter.js', './js/stats-tracker.js', './js/app.js',
  './js/export-model.js', './js/export-hwpx.js', './js/export-docx.js', './js/export-pptx.js', './js/export-adapter-picbox.js',
  './lib/jspdf.umd.min.js', './lib/fflate.min.js'
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((c) => Promise.allSettled(ASSETS.map((u) => c.add(new Request(u, { cache: 'reload' }))))).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE_NAME && k !== 'picbox-fonts-v2').map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  const p = url.pathname;
  const isCore = e.request.mode === 'navigate' || p.endsWith('/') || p.endsWith('.html') || p.endsWith('.json') || ((p.endsWith('.css') || p.endsWith('.js')) && !p.includes('/lib/'));
  if (isCore) {
    e.respondWith(
      fetch(e.request, { cache: 'no-cache' })
        .then((res) => { if (res && res.ok && res.type === 'basic') { const cp = res.clone(); caches.open(CACHE_NAME).then((c) => c.put(e.request, cp)).catch(() => {}); } return res; })
        .catch(() => caches.match(e.request, { ignoreSearch: true }))
    );
    return;
  }
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((cached) =>
      cached || fetch(e.request).then((res) => { if (res && res.ok && res.type === 'basic') { const cp = res.clone(); caches.open(CACHE_NAME).then((c) => c.put(e.request, cp)).catch(() => {}); } return res; })
    )
  );
});
self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'HARD_CLEAR_CACHE') e.waitUntil(caches.keys().then((ks) => Promise.all(ks.map((k) => caches.delete(k)))).catch(() => {}));
});