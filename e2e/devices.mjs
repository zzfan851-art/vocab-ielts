// Two separate browser storage contexts sharing only a simulated cloud row.
import {createRequire} from "node:module";
import {resolve,sep} from "node:path";
import assert from "node:assert/strict";
const {chromium}=createRequire(import.meta.url)("playwright-core");
const browser=await chromium.launch({executablePath:process.env.EDGE_PATH,headless:true});
let row=null,version=0;
try{
  const devices=[];
  for(const label of ["A","B"]){
    const page=await browser.newPage({serviceWorkers:"block"});
    page.setDefaultTimeout(6000);
    await page.route("**/*",async route=>{
      const url=new URL(route.request().url());
      const path=resolve("dist","."+(url.pathname==="/"?"/index.html":url.pathname));
      if(url.origin!=="https://device.test"||!path.startsWith(resolve("dist")+sep))return route.abort();
      try{await route.fulfill({path});}catch{await route.abort();}
    });
    await page.exposeFunction("cloud",(value,expected)=>{
      if(!value)return {data:row};
      if((row?.updated_at??null)!==expected)return {data:null};
      row=value;version++;
      return {data:{user_id:"demo"}};
    });
    await page.addInitScript(label=>{
      const day=new Date();
      window.day=[day.getFullYear(),String(day.getMonth()+1).padStart(2,"0"),String(day.getDate()).padStart(2,"0")].join("-");
      const key="vocab-ielts-data-v2:user:demo";
      if(!localStorage[key])localStorage[key]=JSON.stringify({quizzes:{[window.day]:{
        attemptId:label,questions:Array.from({length:15},(_,i)=>({word:"word",meaning:label+i})),answers:[]
      }}});
      window.online=false;
      Object.defineProperty(navigator,"onLine",{get:()=>window.online});
      const worker=new EventTarget();
      worker.state="installed";worker.postMessage=()=>window.activated=true;
      const sw=new EventTarget(),registration=new EventTarget();
      registration.update=async()=>{};sw.controller={};sw.register=async()=>registration;
      Object.defineProperty(navigator,"serviceWorker",{value:sw});
      window.signalUpdate=()=>{
        registration.installing=worker;
        registration.dispatchEvent(new Event("updatefound"));
      };
      window.supabase={createClient:()=>({
        auth:{getSession:async()=>({data:{session:{user:{id:"demo"}}}}),onAuthStateChange(){window.ready=true;}},
        from:()=>({expected:null,eq(k,v){if(k==="updated_at")this.expected=v;return this;},
          select(){return this;},insert(v){this.value=v;return this;},update(v){this.value=v;return this;},
          maybeSingle(){return cloud(this.value,this.expected);}
        })
      })};
    },label);
    await page.goto("https://device.test/");
    await page.waitForFunction(()=>window.ready);
    await page.evaluate(label=>{
      document.querySelector("#daily-test").click();
      document.querySelector("#quiz-answer").value=label==="A"?"word":"wrong";
      document.querySelector("#quiz-answer-form").requestSubmit();
      window.signalUpdate();
    },label);
    assert.equal(await page.evaluate(()=>!!window.activated),false);
    devices.push(page);
  }
  assert.equal(version,0);
  for(const page of [...devices,devices[0]]){
    const previous=version;
    await page.evaluate(()=>{
      window.online=true;
      document.querySelector("#sync-now").click();
    });
    await page.waitForFunction(()=>document.querySelector("#sync-status").textContent.startsWith("已同步"));
    assert.ok(version>previous);
  }
  const [a]=devices;
  const day=await a.evaluate(()=>window.day);
  const quiz=row.payload.quizzes[day];
  assert.equal(quiz.alternatives.length,1);
  const answers=Object.fromEntries([quiz,...quiz.alternatives].map(q=>[q.attemptId,q.answers]));
  assert.deepEqual(answers,{A:[true],B:[false]});
  await a.evaluate(()=>{
    document.querySelector("#quiz-dialog").close();
    document.querySelector("#daily-test").click();
  });
  assert.equal(await a.locator("#quiz-attempt option").count(),2);
  await a.selectOption("#quiz-attempt","1");
  assert.equal(await a.locator("#quiz-question").textContent(),"B1");
  assert.equal(await a.evaluate(()=>!!window.activated),false);
  await a.evaluate(()=>{
    document.querySelector("#quiz-dialog").close();
    for(const node of document.querySelectorAll(".modal-backdrop.open,#service-gate.open"))node.classList.remove("open");
    document.activeElement.blur();
    document.body.click();
  });
  await a.waitForFunction(()=>window.activated);
  console.log("Two offline devices, alternate answers and deferred update activation passed");
}finally{await browser.close();}
