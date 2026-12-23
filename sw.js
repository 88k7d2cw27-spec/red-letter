/* Keeps a copy of the app on the device so it opens offline.
   Serves that copy at once and refreshes it in the background, so an update shows on the next open. */
const CACHE='speed-reader-v1';
const FILES=['./','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','icons/apple-touch-icon.png','icons/paper.png',
  'fonts/literata-latin-ext-500.woff2','fonts/literata-latin-500.woff2','fonts/literata-latin-ext-700.woff2','fonts/literata-latin-700.woff2','fonts/atkinson-hyperlegible-latin-ext-400.woff2','fonts/atkinson-hyperlegible-latin-400.woff2','fonts/atkinson-hyperlegible-latin-ext-700.woff2','fonts/atkinson-hyperlegible-latin-700.woff2','fonts/opendyslexic-latin-400.woff2','fonts/opendyslexic-latin-700.woff2',
  'lib/jszip.min.js','lib/pdf.min.js','lib/pdf.worker.min.js'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(clients.claim()));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  e.respondWith((async()=>{
    const c=await caches.open(CACHE),hit=await c.match(e.request,{ignoreSearch:true});
    const fresh=fetch(e.request).then(async r=>{if(r.ok)await c.put(e.request,r.clone());return r});
    if(!hit)return fresh;
    e.waitUntil(fresh.catch(()=>{}));
    return hit;
  })());
});
