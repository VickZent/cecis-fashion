/* Ceci's Fashion - service worker (la version la pone Render al publicar) */
const VERSION = '__BUILD__';
const CACHE = 'cecis-' + VERSION, FONTS = 'cecis-fonts';
const CASTIMG = [/*CAST*/'img/cast/c1_spa.webp', 'img/cast/c1_open.webp', 'img/cast/c1_long.webp', 'img/cast/c2_spa.webp', 'img/cast/c2_open.webp', 'img/cast/c2_long.webp', 'img/cast/c3_spa.webp', 'img/cast/c3_open.webp', 'img/cast/c3_long.webp', 'img/cloth/c1_tirantes.webp', 'img/cloth/c1_tirantes_low.webp', 'img/cloth/c1_toalla.webp', 'img/cloth/c1_toalla_low.webp', 'img/cloth/c1_cuello.webp', 'img/cloth/c1_cuello_low.webp', 'img/cloth/c1_strapless.webp', 'img/cloth/c1_strapless_low.webp', 'img/cloth/c1_hombros.webp', 'img/cloth/c1_hombros_low.webp', 'img/cloth/c1_blazer.webp', 'img/cloth/c1_blazer_low.webp', 'img/cloth/c1_encaje.webp', 'img/cloth/c1_encaje_low.webp', 'img/cloth/c1_halter.webp', 'img/cloth/c1_halter_low.webp', 'img/cloth/c1_corset.webp', 'img/cloth/c1_corset_low.webp', 'img/cloth/c1_lentejuelas.webp', 'img/cloth/c1_lentejuelas_low.webp', 'img/cloth/c1_toalla_long_hair.webp', 'img/cloth/c2_toalla.webp', 'img/cloth/c2_toalla_low.webp', 'img/cloth/c2_tirantes.webp', 'img/cloth/c2_tirantes_low.webp', 'img/cloth/c2_cuello.webp', 'img/cloth/c2_cuello_low.webp', 'img/cloth/c2_strapless.webp', 'img/cloth/c2_strapless_low.webp', 'img/cloth/c2_hombros.webp', 'img/cloth/c2_hombros_low.webp', 'img/cloth/c2_blazer.webp', 'img/cloth/c2_blazer_low.webp', 'img/cloth/c2_encaje.webp', 'img/cloth/c2_encaje_low.webp', 'img/cloth/c2_halter.webp', 'img/cloth/c2_halter_low.webp', 'img/cloth/c2_corset.webp', 'img/cloth/c2_corset_low.webp', 'img/cloth/c2_lentejuelas.webp', 'img/cloth/c2_lentejuelas_low.webp', 'img/cloth/c2_toalla_long_hair.webp', 'img/acc/perlasN.webp', 'img/acc/perlas.webp', 'img/acc/aros.webp', 'img/acc/diamantes.webp', 'img/acc/candelabro.webp', 'img/acc/choker.webp', 'img/acc/cadena.webp', 'img/acc/lentes.webp', 'img/acc/mono.webp', 'img/acc/flor.webp', 'img/acc/diadema.webp', 'img/acc/tiara.webp'];
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'js/art.js', 'js/cast.js', 'js/aiart.js', 'js/data.js', 'js/core.js', 'js/clients.js', 'js/stations.js', 'js/stations2.js', 'js/svc.js', 'js/screens.js', 'js/pwa.js', 'js/main.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-64.png'].concat(CASTIMG);
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== FONTS).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('message', e => { if (e.data === 'skip') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONTS).then(c => c.match(r).then(hit => { const net = fetch(r).then(res => { if (res.ok || res.type === 'opaque') c.put(r, res.clone()); return res; }).catch(() => hit); return hit || net; })));
    return;
  }
  if (u.origin !== location.origin) return;
  const key = r.mode === 'navigate' ? 'index.html' : r;
  e.respondWith(caches.match(key, { ignoreSearch: true }).then(hit => hit || fetch(r)));
});
