/* Keeps the app on the device so it opens with no signal. Goes to the network first when it can (3 s limit),
   so the page and its scripts always come from the same version. */
const CACHE='second-wind-v1';
const FILES=['./','style.css','app.js','core.js','store.js','fit.js','strava.js','ui.js','live.js','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','icons/apple-touch-icon.png',
  'fonts/barlow-latin-400-normal.woff2','fonts/barlow-latin-600-normal.woff2','fonts/barlow-semi-condensed-latin-600-normal.woff2'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(clients.claim()));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  e.respondWith((async()=>{
    const c=await caches.open(CACHE),key=e.request.mode==='navigate'?'./':e.request,hit=await c.match(key,{ignoreSearch:true}); // pages share one copy, so sign-in codes in the address are never stored
    const fresh=fetch(e.request,{cache:'no-cache'}).then(async r=>{if(r.ok)await c.put(key,r.clone());return r});
    if(!hit)return fresh;
    e.waitUntil(fresh.catch(()=>{}));
    return Promise.race([fresh.then(r=>r.ok?r:hit,()=>hit),new Promise(r=>setTimeout(r,3000,hit))]);
  })());
});
