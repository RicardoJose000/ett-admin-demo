// Red primero, copia local si no hay internet.
const N = 'ett-demo-1', BASE = ['app/index.html', 'portal/index.html', 'portal/portal.js', 'css/base.css', 'css/app.css', 'js/app.js', 'js/comun.js', 'js/datos.js', 'js/ocr.js', 'js/robot.js', 'js/expediente3d.js', 'vendor/pdf-lib.min.js', 'fonts/hanken.woff2', 'fonts/bricolage.woff2', 'img/icons.svg', 'img/icono.svg', 'media/torre.jpg', ...Array.from({ length: 10 }, (_, i) => `img/av/${i}.svg`)];
self.addEventListener('install', e => e.waitUntil(caches.open(N).then(c => c.addAll(BASE)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('ett-demo-') && x !== N).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { const r = e.request; if (r.method !== 'GET' || !r.url.startsWith(self.registration.scope) || r.headers.has('range')) return;
  e.respondWith(fetch(r).then(x => { if (x.ok && x.status === 200) { const y = x.clone(); e.waitUntil(caches.open(N).then(c => c.put(r, y))); } return x; }).catch(() => caches.match(r, { ignoreSearch: true }).then(x => x || Response.error()))); });
