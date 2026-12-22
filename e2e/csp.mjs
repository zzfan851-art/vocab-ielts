// Offline MyMemory translation/CSP check. Local dist + mocked MyMemory; no real API call.
import {createRequire} from "node:module";
import {resolve} from "node:path";
const {chromium}=createRequire(import.meta.url)("playwright-core");
const root=resolve("dist");
const browser=await chromium.launch({executablePath:process.env.EDGE_PATH,headless:true});
try{
 const context=await browser.newContext({serviceWorkers:"block"});const page=await context.newPage();
 const errors=[];const cspErrors=[];let mymemory=0;
 page.on("pageerror",e=>errors.push(e.message));
 page.on("console",m=>{if(m.type()==="error"&&/content security policy|connect-src|mymemory/i.test(m.text()))cspErrors.push(m.text());});
 await page.route("**/*",async route=>{
  const u=new URL(route.request().url());
  if(u.hostname==="api.mymemory.translated.net"){
   mymemory++;
   return route.fulfill({status:200,headers:{"Access-Control-Allow-Origin":"*","Content-Type":"application/json"},body:JSON.stringify({responseStatus:200,responseData:{translatedText:"测试译文"}})});
  }
  if(u.origin!=="https://vocab.test")return route.abort();
  try{return await route.fulfill({path:resolve(root,"."+(u.pathname==="/"?"/index.html":u.pathname))});}catch{return route.abort();}
 });
 await page.addInitScript(()=>{localStorage.setItem("vocab-ielts-onboarding-v1","1");localStorage.setItem("vocab-ielts-service-mode","ielts");sessionStorage.setItem("vocab-ielts-push-prompt-seen","1");});
 await page.goto("https://vocab.test/");await page.waitForFunction(()=>typeof window.__vocabSpeak==="function",null,{timeout:15000});
 await page.evaluate(()=>document.querySelector('[data-view="practice"]')?.click());await page.waitForSelector("#view-practice.active",{timeout:5000});await page.waitForTimeout(1000);
 const hasText=await page.evaluate(()=>!!document.querySelector("#ex-text")?.textContent?.trim());if(!hasText)throw Error("no exam text");
 await page.evaluate(()=>{const el=document.querySelector("#ex-text");const r=document.createRange();r.selectNodeContents(el);const s=window.getSelection();s.removeAllRanges();s.addRange(r);document.dispatchEvent(new Event("selectionchange"));});
 await page.click("#ex-translate");await page.waitForTimeout(250);
 const online=page.locator("#ex-translation button",{hasText:"MyMemory"}).first();if(!await online.count())throw Error("MyMemory action missing");await online.click();
 await page.waitForFunction(()=>document.querySelector("#ex-translation")?.textContent.includes("测试译文"),null,{timeout:5000});
 if(mymemory<1||cspErrors.length||errors.length)throw Error(JSON.stringify({mymemory,cspErrors,errors}));
 console.log("MyMemory translation UI and CSP passed");
}finally{await browser.close();}
