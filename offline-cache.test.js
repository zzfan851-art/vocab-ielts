import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";

const worker=await readFile(new URL("./public/sw.js",import.meta.url),"utf8");
const scope="https://example.invalid/vocab/";
const fixtures=new Map([
  ["/vocab/index.html",["text/html",'<meta name="vocab-ielts-app" content="1"><script src="./assets/app.js"></script><link rel="stylesheet" href="./assets/app.css">']],
  ["/vocab/assets/app.js",["application/javascript","window.loaded=true"]],
  ["/vocab/assets/app.css",["text/css","body{color:#222}"]],
  ...["manifest.webmanifest","icon.svg","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","icons/apple-touch-icon.png"].map(path=>["/vocab/"+path,["application/octet-stream","asset"]])
]);
function boot({brokenCSS=false,showNotification,openWindow}={}){
 const registered={},stores=new Map();
 let online=true,denied=false;
 const self={location:{href:scope+"sw.js",origin:new URL(scope).origin},registration:{scope,showNotification},clients:{claim(){},matchAll:async()=>[],openWindow},addEventListener(name,cb){registered[name]=cb;}};
 const caches={
   keys:async()=>[...stores.keys()],
   delete:async name=>stores.delete(name),
   async open(name){
     if(!stores.has(name))stores.set(name,new Map());
     const map=stores.get(name);
     const url=request=>typeof request==="string"?request:request.url;
     return {put:async (key,response)=>map.set(url(key),response.clone()),match:async key=>map.get(url(key))?.clone()};
   }
 };
 const fetch=async input=>{
   if(!online)throw new Error("offline");
   if(denied)return new Response("Access denied",{status:401});
   const pathname=new URL(input?.url||input).pathname;
   if(brokenCSS&&pathname.endsWith(".css"))return new Response("Proxy HTML",{headers:{"content-type":"text/html"}});
   const entry=fixtures.get(pathname);
   return entry?new Response(entry[1],{headers:{"content-type":entry[0]}}):new Response("Not found",{status:404});
 };
 runInNewContext(worker,{self,caches,fetch,URL,Response,Promise,Set,Error});
 return {stores,caches,setOffline(){online=false;},setDenied(){denied=true;},
  dispatch(name,request,details){let result;registered[name]({request,...details,respondWith(p){result=p;},waitUntil(p){result=p;}});return result;}
 };
}
const nav=(url=scope)=>({url,mode:"navigate",method:"GET",destination:"document"});
test("offline launch uses a complete cached shell with the matching CSS and JS",async()=>{
 const app=boot();
 await app.dispatch("install");await app.dispatch("activate");
 app.setOffline();
 const home=await app.dispatch("fetch",nav());
 assert.match(await home.text(),/vocab-ielts-app/);
 for(const [path,destination] of [["assets/app.css","style"],["assets/app.js","script"]]){
  const response=await app.dispatch("fetch",{url:scope+path,method:"GET",destination,headers:new Headers()});
  assert.equal(response.status,200);
 }
});
test("missing CSS cannot install a new cache; a live error never overwrites cached HTML",async()=>{
 const broken=boot({brokenCSS:true});
 await assert.rejects(broken.dispatch("install"));
 assert.equal(broken.stores.size,0);
 const app=boot();await app.dispatch("install");
 app.setDenied();
 assert.equal((await app.dispatch("fetch",nav())).status,401);
 assert.equal(app.dispatch("fetch",nav(scope+"?eo_time=123")),undefined);
 assert.equal(app.dispatch("fetch",nav(scope+"?eo_token=fake")),undefined);
 app.setOffline();
 assert.match(await (await app.dispatch("fetch",nav())).text(),/vocab-ielts-app/);
});
test("audio range requests bypass the service worker cache",async()=>{
 const app=boot();await app.dispatch("install");await app.dispatch("activate");
 const request={url:scope+"mock/listening-1.m4a",method:"GET",headers:new Headers({range:"bytes=0-"}),destination:"audio",mode:"no-cors"};
 assert.equal(app.dispatch("fetch",request),undefined);
});

test("daily reminder displays a system notification and opens the app when tapped",async()=>{
 const notifications=[], opened=[];
 const app=boot({showNotification:(title,options)=>notifications.push({title,options}),openWindow:url=>opened.push(url)});
 await app.dispatch("push");
 assert.equal(notifications[0].title,"Vocab IELTS");
 assert.equal(notifications[0].options.tag,"vocab-daily-review");
 let closed=false;
 await app.dispatch("notificationclick",undefined,{notification:{tag:"vocab-daily-review",close(){closed=true;}}});
 assert.equal(closed,true);
 assert.deepEqual(opened,[scope]);
});
