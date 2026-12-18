import {createRequire} from "node:module";
import {resolve,sep} from "node:path";
import assert from "node:assert/strict";
const {chromium}=createRequire(import.meta.url)("playwright-core");
const browser=await chromium.launch({executablePath:process.env.EDGE_PATH,headless:true});
try{
 const page=await browser.newPage({serviceWorkers:"block"});
 page.setDefaultTimeout(6000);
 const errors=[];
 let failAudio=true;
 page.on("pageerror",e=>errors.push(e.message));
 await page.route("**/*",async route=>{
  const url=new URL(route.request().url());
  const path=resolve("dist","."+(url.pathname==="/"?"/index.html":url.pathname));
  if(url.origin!=="https://practice.test"||!path.startsWith(resolve("dist")+sep))return route.abort();
  if(failAudio&&url.pathname.includes("/cet4/audio/"))return route.abort();
  try{await route.fulfill({path});}catch{await route.abort();}
 });
 await page.addInitScript(()=>{
   localStorage.setItem("vocab-ielts-service-mode","cet4");
   window.supabase={createClient:()=>({auth:{
     getSession:async()=>({data:{session:null}}),
     signUp:async()=>({error:{status:429}}),
     resetPasswordForEmail:async()=>({error:{code:"over_email_send_rate_limit"}}),
     onAuthStateChange(){window.ready=true;}
   }})};
 });
 const click=selector=>page.locator(selector).first().evaluate(el=>el.click());
 const input=(selector,text)=>page.locator(selector).first().evaluate((el,text)=>{
   el.value=text;el.dispatchEvent(new Event("input",{bubbles:true}));
 },text);
 const boot=()=>page.waitForFunction(()=>window.ready&&window.VOCAB_IELTS_WORDS);
 await page.goto("https://practice.test/");await boot();
 await input("#account-email","student@example.test");
 await input("#account-password","test-only-123");
 await click("#account-signup");
 assert.match(await page.locator("#sync-status").textContent(),/邮件发送次数/);
 await click("#forgot-password");
 assert.match(await page.locator("#sync-status").textContent(),/邮件发送次数/);
 await click("[data-cet4-practice=listening]");
 await click("#cet4-practice-body .cet4-pack-card .primary-button");
 await page.waitForFunction(()=>document.querySelector(".listen-meta")?.textContent.includes("失败"));
 failAudio=false;
 await click(".listen-ops button");
 await page.waitForFunction(()=>document.querySelector(".listen-audio audio")?.readyState>=1);
 console.log("Audio failure and local metadata reload passed");
 async function openWriting(){
   await click("[data-cet4-practice=writing]");
   await click(".cet4-writing-grid .primary-button");
 }
 await openWriting();
 const text="Offline writing draft that should survive. ".repeat(12);
 await input(".cet4-writing-area",text);
 await page.evaluate(()=>{window.__aiGrade=async()=>{throw Error("offline");};});
 await click(".cet4-writing-actions .primary-button");
 await page.reload();await boot();await openWriting();
 assert.equal(await page.locator(".cet4-writing-area").inputValue(),text);
 await page.evaluate(()=>{
   const set=Storage.prototype.setItem;
   Storage.prototype.setItem=function(key,value){
     if(key==="vocab-ielts-data-v2:guest")throw new DOMException("full","QuotaExceededError");
     return set.call(this,key,value);
   };
   document.querySelector(".cet4-writing-actions .text-button").click();
   Storage.prototype.setItem=set;
 });
 assert.equal(await page.evaluate(()=>Object.keys(localStorage).some(key=>key.includes(":cet4-draft:writing:"))),true);
 await page.evaluate(()=>{window.__aiGrade=async()=>({band:6,summary:"demo"});});
 await click(".cet4-writing-actions .primary-button");
 await page.waitForFunction(()=>document.querySelector(".cet4-writing-output")?.textContent.includes("demo"));
 console.log("Simulated registration limit, recovery and failed grading draft/retry passed");
 await click("[data-view=cet4-mock]");
 await click("#cet4-mock-start");
 await input("#cet4-mock-panel textarea",text);
 await page.reload();await boot();
 await click("[data-view=cet4-mock]");
 await click("#cet4-mock-resume");
 assert.equal(await page.locator("#cet4-mock-panel textarea").inputValue(),text);
 await page.evaluate(()=>{const now=Date.now();Date.now=()=>now+8000000;document.dispatchEvent(new Event("visibilitychange"));});
 await page.waitForFunction(()=>JSON.parse(localStorage["vocab-ielts-data-v2:guest"]).cet4.exams.length===1);
 const state=await page.evaluate(()=>JSON.parse(localStorage["vocab-ielts-data-v2:guest"]).cet4);
 assert.equal(state.mockDraft,null);
 assert.equal(state.exams[0].writing.text,text);
 assert.equal(state.exams[0].elapsedSec,7500);
 await page.evaluate(()=>{
   const key="vocab-ielts-data-v2:guest",value=JSON.parse(localStorage[key]);
   value.cet4.words={abandon:{status:"mastered",seen:7}};
   localStorage[key]=JSON.stringify(value);
 });
 await page.reload();await boot();
 await click("[data-service=cet6]");
 assert.equal(await page.locator("[data-start=bridge]").count(),0);
 await click("#launch-cet6 [data-start=plan]");
 await click("#journey #bridge");
 await click("#journey button.accent");
 await click("#launch-cet6 [data-start=bridge]");
 await page.waitForFunction(()=>document.querySelector("#journey h2")?.textContent==="abandon");
 await click("#journey section button");
 const after=await page.evaluate(()=>JSON.parse(localStorage["vocab-ielts-data-v2:guest"]));
 assert.equal(after.journey["cet6-bridge"].value.total,1);
 assert.deepEqual(after.cet4.words,{abandon:{status:"mastered",seen:7}});
 await click("#journey [data-close]");
 console.log("CET6 opt-in review preserved the original CET4 progress");
 assert.deepEqual(errors,[]);
 console.log("Mock reload, deadline and automatic submission passed");
}finally{await browser.close();}
