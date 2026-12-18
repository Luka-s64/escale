const C='escale-v19';
const SKIP=['firebasedatabase.app','tiktok.com','noembed.com','ytimg.com','arcgisonline.com','tile.openstreetmap.org','open-meteo.com','claude.ai'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(['./','index.html','manifest.webmanifest','icon-192.png','apple-touch-icon.png'])));self.skipWaiting();});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C&&k!=='thai-files').map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=e.request.url;
  if(e.request.method!=='GET'||SKIP.some(h=>u.includes(h)))return;
  e.respondWith(caches.open(C).then(async c=>{
    const key=u.split('?')[0].startsWith(self.location.origin)?new Request(u.split('?')[0]):e.request;
    const hit=await c.match(key);
    const net=fetch(e.request).then(r=>{if(r&&(r.ok||r.type==='opaque'))c.put(key,r.clone());return r;}).catch(()=>hit);
    return hit||net;
  }));
});