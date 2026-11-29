/* ==========================================================================
   E-MONEV — Service Worker
   - Shell (HTML/CSS/JS/ikon) disimpan saat pemasangan → buka instan, tetap tampil offline.
   - Navigasi: jaringan dulu (batas 3 dtk) lalu cache → deploy baru langsung terlihat saat online.
   - Aset statis: cache dulu (versi terkunci per CACHE).  Pustaka/Font: stale-while-revalidate.
   - Permintaan ke Google Apps Script TIDAK PERNAH disentuh/di-cache (data selalu segar & aman).
   NAIKKAN `VERSI` setiap kali berkas frontend diubah agar pengguna menerima pembaruan.
   ========================================================================== */
const VERSI = '2.1.0';
const CACHE = 'emonev-shell-' + VERSI;
const RUNTIME = 'emonev-runtime-v1';
const SHELL = ['./', './index.html', './css/style.css', './js/config.js', './js/app.js', './manifest.json',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png', './icons/favicon-32.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => { })))));
  // tanpa skipWaiting otomatis: versi baru menunggu sampai pengguna memilih "Muat ulang"
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.indexOf('emonev-shell-') === 0 && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });

function timeout(ms) { return new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms)); }

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (/(^|\.)script\.google\.com$|(^|\.)googleusercontent\.com$/.test(url.hostname)) return;   // data: biarkan ke jaringan

  if (req.mode === 'navigate') {
    e.respondWith(Promise.race([fetch(req), timeout(3000)]).then(res => {
      const copy = res.clone(); caches.open(CACHE).then(c => c.put('./index.html', copy)).catch(() => { });
      return res;
    }).catch(() => caches.match('./index.html', { ignoreSearch: true }).then(r => r || caches.match('./'))));
    return;
  }

  if (url.origin === self.location.origin) {
    if (url.pathname.endsWith('/js/config.js')) {   // alamat server: jaringan dulu supaya perubahan GAS_URL tidak tertahan
      e.respondWith(fetch(req).then(res => { const c = res.clone(); caches.open(CACHE).then(x => x.put(req, c)); return res; }).catch(() => caches.match(req)));
      return;
    }
    e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(res => {
      if (res.ok) { const c = res.clone(); caches.open(CACHE).then(x => x.put(req, c)); }
      return res;
    })));
    return;
  }

  // Pustaka CDN (SheetJS, html2pdf) dan Google Fonts
  if (/cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/.test(url.hostname)) {
    e.respondWith(caches.open(RUNTIME).then(cache => cache.match(req).then(hit => {
      const net = fetch(req).then(res => { if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone()); return res; }).catch(() => hit);
      return hit || net;
    })));
  }
});
