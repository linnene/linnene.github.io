const root=self.registration.scope,prefix='north-trip:'+root+'|';
const build='open-5b75f11e448f',name=prefix+build;
const shell=new URL('index.html',root).href;
const icons=['icon-192.png','icon-512.png','mask-512.png','manifest.webmanifest'].map(file=>new URL(file,root).href);
async function readyPage(url,mode){
  const res=await fetch(url,{cache:mode});
  if(!res.ok)return null;
  const reader=res.clone().body.getReader();
  let head='';
  try{
    while(head.length<640){
      const {done,value}=await reader.read();
      if(done)break;
      head+=new TextDecoder().decode(value.subarray(0,640));
      if(head.includes('data-guide="'+build+'"'))return res;
    }
  }finally{reader.cancel().catch(()=>{})}
  return null;
}
self.addEventListener('install',evt=>evt.waitUntil((async()=>{
  const cache=await caches.open(name);
  // Reuse the initial page request whenever possible.
  const page=await readyPage(root,'force-cache')||await readyPage(shell+'?v='+build,'reload');
  if(!page)throw Error('Waiting for the matching map edition');
  await cache.put(shell,page);
  await cache.addAll(icons.map(url=>new Request(url,{cache:'force-cache'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate',evt=>evt.waitUntil((async()=>{
  await self.clients.claim();
  for(const id of await caches.keys()){
    if(id!==name && id.startsWith(prefix))await caches.delete(id);
  }
})()));
self.addEventListener('fetch',evt=>{
  const r=evt.request;
  if(r.method!=='GET'||!r.url.startsWith(root))return;
  const url=new URL(r.url);
  url.search='';url.hash='';
  const dest=url.href===root?shell:url.href;
  if(dest!==shell&&!icons.includes(dest))return;
  evt.respondWith((async()=>{
    const cache=await caches.open(name);
    const saved=await cache.match(dest);
    if(saved)return saved;
    const response=await fetch(r);
    if(response.ok)await cache.put(dest,response.clone()).catch(()=>{});
    return response;
  })());
});
