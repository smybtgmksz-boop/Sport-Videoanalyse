'use strict';
const PREFIX = 'sportanalyse-' + self.registration.scope + '-';
const CACHE = PREFIX + '4.2.0-beta.3';
const root = new URL('./', self.location.href);
const files = ['index.html','app.css','app.js','pwa.js','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png','maskable-512.png','sequence.js','sequence.css'];
const urls = files.map(f => new URL(f,root).href);
const index = urls[0];
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(urls.map(url => new Request(url,{cache:'reload',credentials:'same-origin'})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== root.origin) return;
  const key = req.mode === 'navigate' && (url.pathname === root.pathname || url.pathname === new URL(index).pathname) ? index : urls.includes(url.href) ? url.href : null;
  if (!key) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    return (await cache.match(key)) || fetch(key, {credentials:'same-origin'});
  })());
});
