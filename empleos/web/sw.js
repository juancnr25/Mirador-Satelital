// Empleos JC, service worker. Sube CACHE en cada despliegue.
const CACHE = 'empleos-v2.0.0';
const SHELL = ['./', './index.html', './app.js', './manifest.webmanifest',
  './fonts/barlow-400.woff2', './fonts/barlow-600.woff2', './fonts/barlow-cond-600.woff2', './fonts/plex-mono-500.woff2',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/apple-touch-icon.png', './icons/favicon-32.png'];

// cache:'reload' evita que una copia vieja guardada por el navegador entre a la versión nueva.
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

// Solo borra cachés propias: el dominio se comparte con las otras apps del repo.
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('empleos-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// La app abre desde la copia del equipo, así arranca al instante con mala señal. Las versiones nuevas llegan con el service worker.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(req, { ignoreSearch: true })).then((hay) => hay
    || fetch(req).catch(() => (req.mode === 'navigate' ? caches.match('./index.html') : Response.error()))));
});

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: 'Empleos JC', body: e.data?.text() || '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Empleos JC', {
    body: d.body || 'Hay ofertas nuevas para ti',
    icon: 'icons/icon-192.png',
    badge: 'icons/favicon-32.png',
    tag: d.tag || 'empleos',
    data: { url: d.url || './' },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = e.notification.data?.url || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    const c = cs.find((x) => x.url.includes('/empleos/'));
    if (c) { c.navigate(url).catch(() => {}); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
