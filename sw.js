// WineVault service worker: appen fungerar utan uppkoppling. Data hanteras av appen själv.
const V = 'wv-3.6.0';
const VEND = 'wv-vendor-1'; // bibliotek med versionsnummer i namnet: sparas mellan uppdateringar
const FILES = ['./', './index.html', './config.js', './manifest.json', './vendor/supabase-2.45.4.js', './icons/icon-192.png', './icons/apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== VEND).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // Supabase och typsnitt går direkt
  if (u.pathname.includes('/vendor/')) { e.respondWith(caches.open(VEND).then(c => c.match(e.request).then(hit => hit || fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; })))); return; }
  // Nätverket först så att uppdateringar syns direkt, cachen när du är offline.
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request).then(r => r || caches.match('./index.html'))));
});
