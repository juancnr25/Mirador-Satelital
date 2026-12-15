// Mirador Satelital — service worker. Sube CACHE en cada despliegue.
const CACHE = 'mirador-v1.2.2';
const IA = 'mirador-ia-v1';
const THUMBS = 'mirador-thumbs-v1';
const SHELL = [
  './', './index.html', './app.js', './app.css', './styles.css', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png',
  './icons/apple-touch-icon.png', './icons/favicon-32.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('mirador-') && k !== CACHE && k !== THUMBS && k !== IA).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function trim(name, max) {
  const c = await caches.open(name);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - max; i++) await c.delete(keys[i]);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  // Las lecturas por rango de los GeoTIFF van directo a la red.
  if (req.headers.has('range')) return;
  const url = new URL(req.url);

  // Motor y modelo de IA (pesados): caché primero, se bajan una sola vez.
  if (url.origin === self.location.origin && /\/(ort|models)\/[^/]+\.(js|wasm|onnx|bin)$/.test(url.pathname)) {
    e.respondWith(
      caches.open(IA).then(async (c) => {
        const hit = await c.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) c.put(req, res.clone());
        return res;
      })
    );
    return;
  }

  if (url.origin === self.location.origin) {
    // App: red primero (para recibir actualizaciones), caché si no hay conexión.
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) caches.open(CACHE).then((c) => c.put(req, res.clone()));
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('./index.html')))
    );
    return;
  }

  // Miniaturas de escenas: caché y actualización en segundo plano.
  if (/\.(jpg|jpeg|png)$/i.test(url.pathname) && /(sentinel|e84-earth-search)/.test(url.hostname)) {
    e.respondWith(
      caches.open(THUMBS).then(async (c) => {
        const hit = await c.match(req);
        const net = fetch(req)
          .then((res) => {
            if (res.ok || res.type === 'opaque') {
              c.put(req, res.clone());
              trim(THUMBS, 400);
            }
            return res;
          })
          .catch(() => hit);
        return hit || net;
      })
    );
  }
});
