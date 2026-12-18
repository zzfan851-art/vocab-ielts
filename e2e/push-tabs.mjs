// Two same-origin tabs and simulated push services. Never requests real permission.
import {createRequire} from "node:module";
import assert from "node:assert/strict";
import {resolve} from "node:path";
const {chromium}=createRequire(import.meta.url)("playwright-core");
const browser=await chromium.launch({executablePath:process.env.EDGE_PATH,headless:true});
try{
  const context=await browser.newContext({serviceWorkers:"block"});
  await context.route("**/*",route=>{
    const url=new URL(route.request().url());
    if(url.origin!=="https://tabs.test")return route.abort();
    if(url.pathname==="/notification-settings.js")return route.fulfill({path:resolve("notification-settings.js")});
    return route.fulfill({contentType:"text/html",body:"<title>Push tests</title>"});
  });
  const a=await context.newPage(),b=await context.newPage();
  for(const page of [a,b]){
    page.setDefaultTimeout(5000);
    await page.goto("https://tabs.test/");
    await page.evaluate(async()=>{
      const {setupPushSettings}=await import("/notification-settings.js");
      const sub={endpoint:"https://example.test",toJSON:()=>({}),unsubscribe:async()=>{window.unsubscribed=true;}};
      const manager={getSubscription:async()=>sub};
      Object.defineProperty(navigator,"serviceWorker",{value:{getRegistration:async()=>({active:true,pushManager:manager})}});
      Object.defineProperty(window,"Notification",{value:{permission:"granted"}});
      window.fetch=async()=>{
        if(window.waitKey)await new Promise(resolve=>window.releaseKey=resolve);
        return {ok:true,json:async()=>({publicKey:"mock"})};
      };
      window.calls=[];
      const client={rpc:async name=>{
        calls.push(name);
        if(window.waitSave)await new Promise(resolve=>window.releaseSave=resolve);
        return {error:null};
      }};
      window.settings=setupPushSettings({getClient:()=>client,getUser:()=>({id:"a"}),
        getTime:()=>"12:00",getConfig:()=>({url:location.origin})});
    });
  }
  // Logout while the other tab waits for a public key invalidates the old operation.
  await a.evaluate(()=>{window.waitKey=true;window.first=settings.enable().then(()=>"saved",e=>e.message);});
  await a.waitForFunction(()=>!!window.releaseKey);
  await b.evaluate(()=>settings.stopForSignOut());
  assert.match(await a.evaluate(()=>{releaseKey();return first;}),/切换|取消/);
  assert.deepEqual(await a.evaluate(()=>calls),[]);
  // Once a save has started the second tab waits, then removes its subscription.
  await a.evaluate(()=>{window.waitKey=false;window.waitSave=true;window.save=settings.enable();});
  await a.waitForFunction(()=>!!window.releaseSave);
  await b.evaluate(()=>{window.leaving=settings.stopForSignOut();});
  await b.waitForFunction(async()=>(await navigator.locks.query()).pending.some(l=>l.name==="vocab-ielts-push-owner"));
  assert.deepEqual(await b.evaluate(()=>calls),[]);
  await a.evaluate(()=>{releaseSave();return save;});
  await b.evaluate(()=>leaving);
  assert.deepEqual(await b.evaluate(()=>calls),["vocab_delete_push_reminder"]);
  assert.equal(await b.evaluate(()=>window.unsubscribed),true);
  assert.equal(await a.evaluate(()=>localStorage.getItem("vocab-ielts-push-owner")),null);
  console.log("Two-tab push cancellation and ordered logout passed");
}finally{await browser.close();}
