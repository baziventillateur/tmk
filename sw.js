// TMK : appli installable, ouverture hors ligne (historique lisible) et notifications. Les échanges avec l'IA ne passent jamais par ce cache.
const C = 'tmk-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('tmk-') && x !== C).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
/** Fichier versionné : une seule version gardée. */
const keep = async (req, res) => { const c = await caches.open(C), u = new URL(req.url); for (const k of await c.keys()) { const o = new URL(k.url); if (o.origin === u.origin && o.pathname === u.pathname && k.url !== req.url) await c.delete(k); } await c.put(req, res); };
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET') return;
  const own = u.origin === location.origin, lib = u.hostname === 'cdn.jsdelivr.net';
  // La page est toujours redemandée : une nouvelle version s'affiche dès sa publication. L'admin n'est jamais gardé.
  if (r.mode === 'navigate') { if (!own || !/^\/(index\.html)?$/.test(u.pathname)) return;
    e.respondWith(fetch(u.href, { cache: 'no-cache', credentials: 'same-origin' }).then((res) => { if (res.ok && !res.redirected) { const c = res.clone(); e.waitUntil(caches.open(C).then((k) => k.put('/', c))); } return res; }).catch(() => caches.match('/').then((m) => m ?? Response.error()))); return; }
  if ((own && /^\?v=\d+\.\d+$/.test(u.search)) || lib) { e.respondWith(caches.match(r).then((m) => m ?? fetch(r).then((res) => { if (res.ok) e.waitUntil(keep(r, res.clone())); return res; }))); return; }
  if (own && /^\/(config\.js|icon.*|badge\.png|manifest\.webmanifest)$/.test(u.pathname)) e.respondWith(fetch(r).then((res) => { if (res.ok) e.waitUntil(keep(r, res.clone())); return res; }).catch(() => caches.match(r).then((m) => m ?? Response.error())));
});
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data?.json() ?? {}; } catch { /* vide */ }
  e.waitUntil(self.registration.showNotification(d.titre || 'TMK', { body: d.texte || '', icon: '/icon-192.png', badge: '/badge.png', tag: d.tag || 'tmk', renotify: true, data: {} }));
});
self.addEventListener('notificationclick', (e) => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((l) => { const c = l.find((x) => !/\/admin\//.test(x.url)); return c ? c.focus() : self.clients.openWindow('/?appli=1'); })); });
