// Run with playwright-core and EDGE_PATH. All browser requests are intercepted.
import {createRequire} from "node:module";
import {resolve,sep} from "node:path";
import {readFileSync,readdirSync,statSync} from "node:fs";
import assert from "node:assert/strict";
const {chromium}=createRequire(import.meta.url)("playwright-core");
const browser=await chromium.launch({executablePath:process.env.EDGE_PATH,headless:true});
try{
  const context=await browser.newContext({serviceWorkers:"block"});
  const page=await context.newPage();
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.route("**/*",async route=>{
    const url=new URL(route.request().url());
    if(url.origin!=="https://vocab.test")return route.abort();
    const path=resolve("dist","."+ (url.pathname==="/"?"/index.html":url.pathname));
    if(!path.startsWith(resolve("dist")+sep))return route.abort();
    try{await route.fulfill({path});}catch{await route.abort();}
  });
  await page.addInitScript(()=>{
    const key="vocab-ielts-data-v2";
    if(!localStorage.getItem(key)){
      localStorage.setItem(key,"legacy");
      for(const name of ["guest","user:a","user:b"]){
        const bad='<img id="injected" src=x>';
        localStorage.setItem(key+":"+name,JSON.stringify({journey:{"ielts-plan":{value:{goal:name,minutes:bad,weak:bad}}}}));
      }
    }
    const session=()=>localStorage.account?{user:{id:localStorage.account,email:localStorage.account+"@example.test"}}:null;
    window.supabase={createClient:()=>({
      auth:{getSession:async()=>({data:{session:session()}}),onAuthStateChange(fn){
        window.switchTo=id=>{localStorage.account=id;fn(id?"SIGNED_IN":"SIGNED_OUT",session());};
      }},
      functions:{invoke:async()=>{window.aiSent=true;return {data:{}}}},
      from:()=>({
        setHeader(){return this;},select(){return this;},eq(){return this;},delete(){this.removing=true;return this;},
        update(){
          this.updating=true;
          return this;
        },
        async maybeSingle(){
          if(this.updating){
            window.retries=(window.retries||0)+1;
            return {data:null};
          }
          if(window.rejectUpdates){
            return {data:{updated_at:new Date().toISOString(),payload:{goal:95,updatedAt:"2099-01-01T00:00:00Z"}}};
          }
          const id=localStorage.account;
          if(this.removing){
            localStorage.removeItem("sent:"+id);
            return {data:{user_id:id}};
          }
          const value=localStorage.getItem("sent:"+id);
          return {data:value?{updated_at:new Date().toISOString(),payload:JSON.parse(value)}:null};
        },
        insert(row){
        localStorage.setItem("sent:"+row.user_id,JSON.stringify(row.payload));
        return {setHeader(){return this;},select:()=>({maybeSingle:async()=>({data:{user_id:row.user_id}})})};
      }})
    })};
  });
  await page.goto("https://vocab.test/");
  for(const file of readdirSync("dist/assets").filter(f=>f.endsWith(".js"))){
    assert.ok(statSync(resolve("dist/assets",file)).size<500000,file);
  }
  assert.equal(readFileSync("dist/support-config.js","utf8"),readFileSync("public/support-config.js","utf8"));
  await page.waitForFunction(()=>window.VOCAB_SUPPORT&&window.VOCAB_IELTS_WORDS&&window.VOCAB_HIGHSCHOOL_WORDS,null,{timeout:8000});
  for(const pack of ["highschool","ielts"]){
    const source=readFileSync("vocabulary-"+pack+".js","utf8").trim();
    const expected=JSON.parse(source.slice(source.indexOf("=")+1,-1));
    const actual=await page.evaluate(key=>window[key],"VOCAB_"+pack.toUpperCase()+"_WORDS");
    assert.deepEqual(actual,expected);
    console.log(pack,actual.length,"entries identical");
  }
  const draftKey="vocab-ielts-data-v2:guest:study-draft";
  await page.bringToFront();
  const snapshot=await page.evaluate(key=>{
    const now=Math.floor(performance.now());
    let offset=0;
    Object.defineProperty(performance,"now",{value:()=>now+offset});
    document.querySelector("#start-learning").click();
    offset=240000;
    document.dispatchEvent(new Event("visibilitychange"));
    const paused=document.querySelector("#session-timer").textContent;
    document.querySelector("#know-word").click();
    return {paused,draft:JSON.parse(sessionStorage.getItem(key))};
  },draftKey);
  assert.match(snapshot.paused,/暂停/);
  assert.equal(snapshot.draft.ms,90000);
  assert.equal(snapshot.draft.mode,1);
  await page.reload();
  await page.waitForFunction(()=>document.querySelector("#start-learning")?.dataset.action==="resume",null,{timeout:5000});
  assert.equal(await page.locator("#study-modal").evaluate(el=>el.classList.contains("open")),false);
  await page.evaluate(()=>document.querySelector("#start-learning").click());
  await page.waitForFunction(()=>document.querySelector("#study-modal.open")&&document.querySelector("#study-mode-label").textContent.includes("2/3"),null,{timeout:5000});
  const resumed=await page.evaluate(key=>JSON.parse(sessionStorage.getItem(key)),draftKey);
  assert.equal(resumed.ms,90000);
  assert.deepEqual(resumed.ids,snapshot.draft.ids);
  assert.equal(resumed.index,snapshot.draft.index);
  const readCard=()=>page.evaluate(id=>JSON.parse(localStorage.getItem("vocab-ielts-data-v2:guest")).words[id],resumed.ids[resumed.index]);
  const answer=wrong=>page.evaluate(wrong=>{
    document.querySelector("#type-answer").value=wrong?"definitely-wrong-123":document.querySelector("#card-sound").dataset.speak;
    document.querySelector("#check-answer").click();
  },wrong);
  for(let i=0;i<3;i++)await answer(true);
  const miss=await readCard();
  assert.equal(miss.seen,1);
  assert.equal(Date.parse(miss.dueAt)-Date.parse(miss.lastSeen),600000);
  await page.reload();
  await page.waitForFunction(()=>document.querySelector("#start-learning")?.dataset.action==="resume");
  await page.evaluate(()=>document.querySelector("#start-learning").click());
  await page.waitForFunction(()=>document.querySelector("#study-modal.open #study-mode-label")?.textContent.includes("2/3"));
  await answer(true);
  await answer(false);
  await page.waitForFunction(()=>document.querySelector("#study-mode-label").textContent.includes("3/3"));
  await answer(true);
  await answer(false);
  await page.waitForFunction(id=>JSON.parse(localStorage.getItem("vocab-ielts-data-v2:guest")).words[id].modes.typing,resumed.ids[resumed.index]);
  const done=await readCard();
  assert.equal(done.seen,1);
  assert.equal(done.dueAt,miss.dueAt);
  assert.notEqual(done.status,"mastered");
  await page.waitForFunction(()=>document.querySelector("#study-mode-label").textContent.includes("1/3"));
  await page.evaluate(()=>document.querySelector("#know-word").click());
  await page.waitForFunction(()=>document.querySelector("#study-mode-label").textContent.includes("2/3"));
  await answer(false);
  await page.waitForFunction(()=>document.querySelector("#study-mode-label").textContent.includes("3/3"));
  const next=()=>page.evaluate(id=>JSON.parse(localStorage.getItem("vocab-ielts-data-v2:guest")).words[id],resumed.ids[resumed.index+1]);
  assert.equal((await next()).seen,0);
  await answer(true);
  const typingMiss=await next();
  assert.equal(typingMiss.seen,1);
  assert.equal(Date.parse(typingMiss.dueAt)-Date.parse(typingMiss.lastSeen),600000);
  console.log("Spelling misses survive reload and correction without duplicate penalties");
  await page.evaluate(()=>document.querySelector("#close-study").click());
  assert.equal(await page.evaluate(key=>sessionStorage.getItem(key),draftKey),null);
  console.log("Idle cap, reload, manual resume at stage two and explicit close passed");
  // Simulate a previous-day card answered before the next timer tick.
  for(const action of ["#dont-know","#know-word"]){
  const rollover=await page.evaluate(action=>{
    const key="vocab-ielts-data-v2:guest",RealDate=Date;
    const click=id=>document.querySelector(id).click();
    click("#start-learning");
    const before=localStorage.getItem(key);
    try{
      window.Date=class extends RealDate{
        constructor(...args){super(...args);if(!args.length)this.setDate(this.getDate()+1);}
      };
      click(action);
      return {closed:!document.querySelector("#study-modal.open"),unchanged:before===localStorage.getItem(key)};
    }finally{window.Date=RealDate;}
  },action);
  assert.deepEqual(rollover,{closed:true,unchanged:true});
  }
  console.log("Previous-day cards closed without writes for both recognition actions");
  // Seed only the isolated guest profile with a completed session.
  const day=await page.evaluate(()=>{
    const key="vocab-ielts-data-v2:guest",data=JSON.parse(localStorage[key]);
    const now=new Date(),day=[now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-");
    const words=window.VOCAB_HIGHSCHOOL_WORDS.slice(0,60);
    const ids=words.map(w=>w.id);
    data.goal=5;
    data.daily={[day]:ids};
    data.sessions={demo:{day,ms:600000}};
    data.words={sustainable:{status:"mastered",saved:true,dueAt:"2020-01-01T00:00:00Z",seen:3,repetitions:2}};
    localStorage.setItem(key,JSON.stringify(data));
    return day;
  });
  await page.reload();
  await page.waitForFunction(()=>window.VOCAB_HIGHSCHOOL_WORDS&&!document.querySelector("#daily-test").disabled,null,{timeout:8000});
  const state=await page.evaluate(day=>{
    const snapshot=()=>JSON.parse(localStorage["vocab-ielts-data-v2:guest"]);
    document.querySelector("#daily-test").click();
    const quiz=snapshot().quizzes[day];
    document.querySelector("#quiz-answer").value="deliberately incorrect";
    document.querySelector("#quiz-answer-form").requestSubmit();
    document.querySelector("#quiz-dialog").close();
    document.querySelector("#start-review").click();
    document.querySelector("#dont-know").click();
    document.querySelector("#dont-know").click();
    document.querySelector("#know-word").click();
    document.querySelector("#close-study").click();
    const saved=snapshot();
    return {id:quiz.questions[0].id,answers:saved.quizzes[day].answers,word:saved.words.sustainable};
  },day);
  assert.ok(state.id);
  assert.deepEqual(state.answers,[false]);
  assert.equal(state.word.seen,4);
  assert.equal(state.word.saved,true);
  assert.equal(state.word.status,"learning");
  await page.reload();
  await page.waitForFunction(()=>window.switchTo);
  const missed=await page.evaluate(id=>JSON.parse(localStorage["vocab-ielts-data-v2:guest"]).words[id],state.id);
  assert.equal(Date.parse(missed.dueAt)-Date.parse(missed.progressAt),600000);
  console.log("Quiz miss, repeated feedback and persistence checks passed");
  for(const id of ["","a","b",""]){
    const name=id?"user:"+id:"guest";
    await page.waitForFunction(name=>window.switchTo&&document.querySelector("#launch-ielts")?.textContent.includes("目标 "+name),name,{timeout:5000});
    assert.equal(await page.locator("#injected").count(),0);
    assert.equal(await page.evaluate(()=>localStorage["vocab-ielts-data-v2"]),"legacy");
    if(id){
      await page.waitForFunction(id=>localStorage["sent:"+id],id,{timeout:3000});
      assert.equal(await page.evaluate(id=>JSON.parse(localStorage["sent:"+id]).journey["ielts-plan"].value.goal,id),name);
    }
    if(id==="a"){
      let info="";
      page.once("dialog",d=>{info=d.message();return d.dismiss()});
      await page.evaluate(()=>window.__aiGrade({kind:"speaking",transcript:"sample"}).catch(()=>{}));
      assert.match(info,/DeepSeek/);
      assert.equal(await page.evaluate(()=>!!window.aiSent),false);
      const peer=await page.context().newPage();
      await peer.route("**/*",route=>route.fulfill({contentType:"text/html",body:"<title>peer</title>"}));
      await peer.goto("https://vocab.test/peer");
      await peer.evaluate(()=>new Promise(ready=>{
        navigator.locks.request("vocab-ielts-data-v2:user:a:sync",()=>new Promise(release=>{
          window.release=release;
          ready();
        }));
      }));
      const before=await page.evaluate(()=>localStorage["vocab-ielts-data-v2:user:a"]);
      await page.evaluate(()=>{
        window.rejectUpdates=true;
        document.querySelector("#sync-now").click();
      });
      await peer.waitForFunction(async()=>(await navigator.locks.query()).pending.some(lock=>lock.name.endsWith(":sync")),null,{timeout:3000});
      assert.equal(await page.evaluate(()=>window.retries),undefined);
      await peer.evaluate(()=>window.release());
      await peer.close();
      await page.waitForFunction(()=>window.retries===4&&document.querySelector("#sync-status").textContent.includes("失败"),null,{timeout:4000});
      assert.equal(await page.evaluate(()=>localStorage["vocab-ielts-data-v2:user:a"]),before);
      await page.evaluate(()=>{window.rejectUpdates=false;});
      page.once("dialog",dialog=>dialog.accept());
      await page.evaluate(()=>document.querySelector("#delete-cloud-data").click());
      await page.waitForFunction(()=>!localStorage["sent:a"]);
      await page.reload();
      await page.waitForFunction(()=>window.switchTo&&document.querySelector("#launch-ielts")?.textContent.includes("user:a"));
      await page.evaluate(()=>window.dispatchEvent(new Event("online")));
      const guest=await page.evaluate(()=>localStorage["vocab-ielts-data-v2:guest"]);
      const accountKey="vocab-ielts-data-v2:user:a";
      const account=await page.evaluate(key=>localStorage[key],accountKey);
      page.once("dialog",dialog=>dialog.dismiss());
      await page.evaluate(()=>document.querySelector("#import-guest").click());
      assert.equal(await page.evaluate(key=>localStorage[key],accountKey),account);
      for(let i=0;i<2;i++){
        page.once("dialog",dialog=>dialog.accept());
        await page.evaluate(()=>document.querySelector("#import-guest").click());
      }
      const merged=await page.evaluate(key=>JSON.parse(localStorage[key]),accountKey);
      assert.equal(merged.journey["ielts-plan"].value.goal,"user:a");
      assert.equal(merged.sessions.demo.ms,600000);
      assert.equal(merged.quizzes[day].alternatives,undefined);
      assert.equal(await page.evaluate(()=>localStorage["vocab-ielts-data-v2:guest"]),guest);
      console.log("Guest consent, cancellation, idempotence and account settings passed");
      page.once("dialog",dialog=>dialog.dismiss());
      await page.evaluate(()=>document.querySelector("#sync-now").click());
      assert.equal(await page.evaluate(()=>localStorage.getItem("sent:a")),null);
      assert.equal(await page.evaluate(()=>localStorage["vocab-ielts-data-v2:user:a:cloud"]),"paused");
      page.once("dialog",dialog=>dialog.accept());
      await page.evaluate(()=>document.querySelector("#sync-now").click());
      await page.waitForFunction(()=>!!localStorage["sent:a"]);
      assert.notEqual(await page.evaluate(()=>JSON.parse(localStorage["sent:a"]).goal),95);
    }
    if(!id&&await page.evaluate(()=>!!localStorage["sent:b"]))break;
    await Promise.all([page.waitForEvent("load"),page.evaluate(next=>window.switchTo(next),id==="a"?"b":id==="b"?"":"a")]);
  }
  const legacy="vocab-ielts-data-v2";
  const original=JSON.stringify({words:{"former-card":{seen:9}},profile:{name:"not-imported"}});
  await page.evaluate(([k,v])=>{localStorage.setItem(k,v);document.querySelector("#account-button").click()},[legacy,original]);
  await page.waitForSelector("#recover-legacy",{state:"visible"});
  const recover=()=>page.evaluate(()=>document.querySelector("#recover-legacy").click());
  page.once("dialog",d=>d.dismiss());await recover();
  assert.equal(await page.evaluate(k=>localStorage[k+":migration-v1"],legacy),undefined);
  const accept=d=>d.accept();page.on("dialog",accept);await recover();
  await page.waitForFunction(k=>!!localStorage[k+":migration-v1"],legacy,{timeout:4000});
  page.off("dialog",accept);
  assert.equal(await page.evaluate(k=>localStorage[k],legacy),original);
  assert.equal(await page.evaluate(k=>JSON.parse(localStorage[k+":guest"]).words["former-card"].seen,legacy),9);
  assert.ok(!await page.evaluate(k=>localStorage[k+":guest"].includes("not-imported"),legacy));
  assert.deepEqual(errors,[]);
  console.log("Edge guest -> A -> B -> guest, isolated writes and HTML checks passed");
}finally{await browser.close();}
