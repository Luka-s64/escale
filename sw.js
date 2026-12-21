const C='escale-v26';
const SKIP=['firebasedatabase.app','tiktok.com','noembed.com','ytimg.com','arcgisonline.com','tile.openstreetmap.org','open-meteo.com','claude.ai'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(['./','index.html','manifest.webmanifest','icon-192.png','apple-touch-icon.png'].map(u=>new Request(u,{cache:'reload'})))));self.skipWaiting();});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C&&k!=='thai-files').map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=e.request.url;
  if(e.request.method!=='GET'||SKIP.some(h=>u.includes(h)))return;
  const page=e.request.mode==='navigate'||/\/(index\.html)?(\?.*)?$/.test(u.split('#')[0])||/sw\.js$/.test(u);
  if(page&&u.startsWith(self.location.origin)){
    // Page de l'app : toujours la dernière version en ligne, la copie locale seulement hors connexion
    e.respondWith(caches.open(C).then(async c=>{
      const key=new Request(u.split('?')[0].split('#')[0]);
      try{ const r=await fetch(e.request,{cache:'no-store'}); if(r&&r.ok) c.put(key,r.clone()); return r; }
      catch(_){ return (await c.match(key))||(await c.match('index.html'))||Response.error(); }
    }));
    return;
  }
  e.respondWith(caches.open(C).then(async c=>{
    const key=u.split('?')[0].startsWith(self.location.origin)?new Request(u.split('?')[0]):e.request;
    const hit=await c.match(key);
    const net=fetch(e.request).then(r=>{if(r&&(r.ok||r.type==='opaque'))c.put(key,r.clone());return r;}).catch(()=>hit);
    return hit||net;
  }));
});
/* Notifications */
self.addEventListener('push',e=>{
  let d={}; try{ d=e.data?e.data.json():{}; }catch(_){ d={body:e.data?e.data.text():''}; }
  e.waitUntil((async()=>{
    await self.registration.showNotification(d.title||'Escale',{body:d.body||'',icon:'icon-192.png',badge:'icon-192.png',tag:d.tag||'escale',renotify:true,data:{url:d.url||'./'}});
    try{ if(self.navigator&&self.navigator.setAppBadge){ const n=(await self.registration.getNotifications()).length; self.navigator.setAppBadge(n); } }catch(_){}
  })());
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  const url=(e.notification.data&&e.notification.data.url)||'./';
  e.waitUntil((async()=>{
    const all=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    for(const c of all){ if('focus' in c){ try{ await c.navigate(url); }catch(_){} return c.focus(); } }
    return self.clients.openWindow(url);
  })());
});
