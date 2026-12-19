const root=self.registration.scope,prefix='north-trip:'+root+'|',name=prefix+'a8f3854bdd7c56';
const resources=['index.html','guide-a8f3854bdd7c56.bin','icon-192.png','icon-512.png','mask-512.png','manifest.webmanifest'].map(x=>new URL(x,root).href);
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(name);
  await cache.addAll(resources.map(url=>new Request(url,{cache:'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const old of await caches.keys())if(old.startsWith(prefix)&&old!==name)await caches.delete(old);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET'||!req.url.startsWith(root))return;
  const u=new URL(req.url);u.search='';u.hash='';
  const link=u.href===root?resources[0]:u.href;
  if(!resources.includes(link))return;
  event.respondWith((async()=>{
    const cache=await caches.open(name);
    const found=await cache.match(link);
    if(found)return found;
    const res=await fetch(link);
    if(res.ok)await cache.put(link,res.clone());
    return res;
  })());
});
