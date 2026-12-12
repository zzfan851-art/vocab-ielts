/* Only cache a complete app shell. Never save an EdgeOne error/preview page as the offline homepage. */
const SCOPE = new URL(self.registration.scope);
const PREFIX = "vocab-ielts-scope:" + SCOPE.pathname + ":";
const CACHE = PREFIX + "v0.38.0-app";
const SHELL = new URL("./index.html", self.location.href).href;
const STATIC = ["./manifest.webmanifest","./icon.svg","./icons/icon-192.png","./icons/icon-512.png","./icons/icon-maskable-512.png","./icons/apple-touch-icon.png"];
const scope = SCOPE;

self.addEventListener("install", event => event.waitUntil((async () => {
  // Check all required responses before publishing the cache.
  const shell = await fetch(SHELL,{cache:"reload"});
  const markup = await shell.clone().text();
  if (!shell.ok || !markup.includes('name="vocab-ielts-app"')) throw new Error("Invalid app shell");
  const assets = [...new Set([...markup.matchAll(/(?:src|href)=["']([^"']+\.(?:js|css)(?:\?[^"']*)?)["']/g)]
    .map(match => new URL(match[1],SHELL))
    .filter(url => url.origin===scope.origin&&url.pathname.startsWith(scope.pathname))
    .map(url => url.href))];
  if (!assets.some(url=>new URL(url).pathname.endsWith(".css")) || !assets.some(url=>new URL(url).pathname.endsWith(".js"))) throw new Error("Missing app assets");
  const entries=await Promise.all([...assets,...STATIC.map(path=>new URL(path,SHELL).href)].map(async url=>{
    const response=await fetch(url,{cache:"reload"});
    const type=response.headers.get("content-type")||"";
    const pathname=new URL(url).pathname;
    if(!response.ok||type.includes("text/html")||pathname.endsWith(".css")&&!type.includes("text/css")||pathname.endsWith(".js")&&!/(javascript|ecmascript)/i.test(type)){
      throw new Error("Invalid shell resource");
    }
    return [url,response];
  }));
  const cache=await caches.open(CACHE);
  try{
    for(const [url,response] of [[SHELL,shell],...entries]) await cache.put(url,response);
  }
  catch(error){await caches.delete(CACHE);throw error;}
})()));

self.addEventListener("activate", event => event.waitUntil((async () => {
  const keys=await caches.keys();
  await Promise.all(keys.filter(key=>key.startsWith(PREFIX)&&key!==CACHE).map(key=>caches.delete(key)));
  await self.clients.claim();
})()));

self.addEventListener("message", event => {
  if(event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", event => {
  const request=event.request;
  const url=new URL(request.url);
  if(request.method!=="GET"||url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname))return;
  if(request.mode==="navigate"){
    const home=[scope.pathname,new URL(SHELL).pathname].includes(url.pathname);
    if(!home||url.searchParams.has("eo_time")||url.searchParams.has("eo_token"))return;
    event.respondWith((async()=>{
      try{return await fetch(request);}
      catch{return (await (await caches.open(CACHE)).match(SHELL))||Response.error();}
    })());
    return;
  }
  // Send audio range requests to the origin so the browser receives partial content.
  if(request.headers.has("range"))return;
  const pathname=url.pathname;
  if(/\/exam-bundles\/.*\.json$/.test(pathname)||/\/mock\/.*\.(m4a|mp3)$/.test(pathname)){
    event.respondWith((async()=>{
      const cache=await caches.open(CACHE);
      const cached=await cache.match(request);
      if(cached)return cached;
      const response=await fetch(request);
      if(response.ok){try{await cache.put(request,response.clone());}catch{}}
      return response;
    })());
    return;
  }
  if(!["script","style","image","manifest","audio"].includes(request.destination))return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    const cached=await cache.match(request);
    if(cached)return cached;
    const response=await fetch(request);
    const type=response.headers.get("content-type")||"";
    if(response.ok&&!type.includes("text/html")){try{await cache.put(request,response.clone());}catch{}}
    return response;
  })());
});

self.addEventListener("push",event=>{
  event.waitUntil(self.registration.showNotification("Vocab IELTS",{
    body:"到每日复习时间了，打开应用开始学习。",
    icon:new URL("./icons/icon-192.png",scope).href,
    tag:"vocab-daily-review"
  }));
});
self.addEventListener("notificationclick",event=>{
  if(event.notification.tag!=="vocab-daily-review")return;
  event.notification.close();
  event.waitUntil((async()=>{
    const windows=await self.clients.matchAll({type:"window",includeUncontrolled:true});
    const home=windows.find(client=>client.url===scope.href);
    if(home)await home.focus();
    else await self.clients.openWindow(scope.href);
  })());
});
