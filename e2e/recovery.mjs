import {createRequire} from 'node:module';import {resolve} from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright-core');
const root=resolve('dist');
const base={words:{baseword:{seen:1,saved:true}},journey:{'ielts-plan':{value:{goal:'user:a',minutes:30,weak:'词义'},at:1}},updatedAt:'2026-12-19T00:00:00.000Z'};
const guestFull={words:{guestword:{seen:2,saved:true}},examEntries:{e1:{id:'e1',title:'mock',updatedAt:'2026-12-19T01:00:00.000Z'}},examArchive:[{id:'e1',completedAt:'2026-12-19T01:00:00.000Z',totalScore:6}],cet6:{words:{what:{seen:1,known:0,wrong:1,status:'learning',nextAt:1}},daily:{'2026-12-19':['what']},streak:1,lastStudy:'2026-12-19'},journey:{'cet6-plan':{value:{goal:500,minutes:30,weak:'听力'},at:1}}};
const accountData=JSON.stringify(base);
const browser=await chromium.launch({executablePath:process.env.EDGE_PATH,headless:true});
async function newPage(){const context=await browser.newContext({serviceWorkers:'block'});const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',async route=>{const u=new URL(route.request().url());if(u.origin!=='https://vocab.test')return route.abort();try{return await route.fulfill({path:resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname))});}catch{return route.abort();}});await page.addInitScript(({accountData,guestFull})=>{
 localStorage.setItem('vocab-ielts-onboarding-v1','1');localStorage.setItem('vocab-ielts-seen-release','1.3.0');localStorage.setItem('vocab-ielts-service-mode','ielts');sessionStorage.setItem('vocab-ielts-push-prompt-seen','1');localStorage.account='a';
 localStorage.setItem('vocab-ielts-data-v2:user:a',accountData);localStorage.setItem('sent:a',accountData);
 localStorage.setItem('vocab-ielts-data-v2:guest',JSON.stringify(guestFull));
 const session=()=>localStorage.account?{user:{id:localStorage.account,email:localStorage.account+'@example.test'}}:null;
 const chain=()=>{const state={};const q={select(){return q},eq(){return q},order(){return q},is(){return q},limit(){return q},setHeader(){return q},delete(){state.removing=true;return q},update(){state.updating=true;return q},maybeSingle:async()=>{const id=localStorage.account;return {data:localStorage.getItem('sent:'+id)?{updated_at:new Date().toISOString(),payload:JSON.parse(localStorage.getItem('sent:'+id))}:null};},insert(row){localStorage.setItem('sent:'+row.user_id,JSON.stringify(row.payload));return {setHeader(){return this;},select:()=>({maybeSingle:async()=>({data:{user_id:row.user_id}})})};}};return q;};
 window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:session()}}),onAuthStateChange(fn){window.switchTo=id=>{localStorage.account=id;fn(id?'SIGNED_IN':'SIGNED_OUT',session());};},signOut:async()=>({error:null}),resend:async()=>({error:null}),signInWithPassword:async()=>({error:{message:'x'}}),signUp:async()=>({data:{user:null,session:null},error:null}),resetPasswordForEmail:async()=>({error:null}),verifyOtp:async()=>({error:null}),updateUser:async()=>({error:null})},functions:{invoke:async()=>({data:{}})},from:()=>chain()})};
},{accountData,guestFull});
 await page.goto('https://vocab.test/');await page.waitForFunction(()=>typeof window.__vocabSpeak==='function',null,{timeout:15000});return {page,context,errors};}
async function openAccount(page){await page.click('#account-button');await page.waitForSelector('#account-modal.open');}
async function acceptDialog(page,fn){let msg='';page.once('dialog',d=>{msg=d.message();d.accept();});await fn();return msg;}
try{
 // 模拟跨日发生在拼写正确后的 450ms 内，验证旧卡关闭且可以重启。
 for(const prefix of ['cet4','cet6']){
   const {page,context,errors}=await newPage();
   await page.clock.setFixedTime(new Date('2026-12-20T12:00:00Z'));
   await page.evaluate(p=>document.getElementById(p+'-start').click(),prefix);
   const body=page.locator('#'+prefix+'-study-body');
   const word=await body.locator('.card-prompt').first().textContent({timeout:6000});
   await body.getByText('显示释义',{exact:true}).evaluate(el=>el.click());
   await body.getByText('认识这个词',{exact:true}).evaluate(el=>el.click());
   await body.locator('input').evaluate((input,text)=>{input.value=text;input.form.requestSubmit()},word);
   if(!await body.locator('input').isDisabled())throw Error(prefix+' did not submit');
   await page.clock.setFixedTime(new Date('2026-12-21T12:00:00Z'));
   await page.waitForSelector('#'+prefix+'-study-modal.open',{state:'detached',timeout:3000});
   await page.evaluate(p=>document.getElementById(p+'-start').click(),prefix);
   await page.waitForSelector('#'+prefix+'-study-modal.open',{state:'attached',timeout:4000});
   if(errors.length)throw Error(errors.join(';'));
   console.log(prefix,'midnight close and restart passed');
   await context.close();
 }
 // 实际账号面板恢复旧记录，等待自动同步周期后撤销。
 {
   const {page,context,errors}=await newPage();
   const old='vocab-ielts-data-v2', key=old+':user:a';
   await page.evaluate(k=>localStorage.setItem(k,JSON.stringify({words:{original:{seen:9}}})),old);
   await openAccount(page);
   const accept=d=>d.accept();
   page.on('dialog',accept);
   await page.click('#recover-legacy',{timeout:5000});
   await page.waitForFunction(k=>JSON.parse(localStorage[k]).words.original?.seen===9,key,{timeout:4000});
   await page.waitForTimeout(1200);
   const paused=await page.evaluate(k=>localStorage[k+':cloud']==='paused'&&!JSON.parse(localStorage['sent:a']).words.original,key);
   if(!paused)throw Error('unexpected legacy upload');
   await openAccount(page);
   await page.click('#restore-pre-merge');
   await page.waitForFunction(k=>!localStorage[k+':migration-v1']&&!JSON.parse(localStorage[k+':user:a']).words.original,old,{timeout:2500});
   if(errors.length)throw Error(errors.join(';'));
   console.log('legacy local-only undo and claim release passed');
   await context.close();
 }
 // 完整游客导入、合并前备份、撤销、基础导入与存储不足
 {const {page,context,errors}=await newPage();await openAccount(page);await page.waitForSelector('#import-guest-full',{state:'visible'});const msg=await acceptDialog(page,()=>page.click('#import-guest-full'));console.log('dialog',msg.slice(0,120));if(!msg.includes('a@example.test')||!msg.includes('合并前会保存本机备份')||!msg.includes('完整导入'))throw Error('dialog text');await page.waitForFunction(()=>{const d=JSON.parse(localStorage['vocab-ielts-data-v2:user:a']);return d.examEntries&&d.examEntries.e1&&d.cet6?.words?.what;},null,{timeout:4000});const backup=await page.evaluate(()=>JSON.parse(localStorage['vocab-ielts-data-v2:user:a:pre-merge-backup']));console.log('backup',{kind:backup.kind,target:backup.targetId,hasBase:backup.before.includes('baseword')});if(backup.kind!=='guest-full'||backup.targetId!=='a'||!backup.before.includes('baseword'))throw Error('backup rec');await page.waitForSelector('#restore-pre-merge',{state:'visible'});const rmsg=await acceptDialog(page,()=>page.click('#restore-pre-merge'));console.log('restore dialog',rmsg.slice(0,100));await page.waitForNavigation({waitUntil:'load',timeout:6000});await page.waitForFunction(()=>typeof window.__vocabSpeak==='function',null,{timeout:10000});const after=await page.evaluate(()=>({data:JSON.parse(localStorage['vocab-ielts-data-v2:user:a']),backup:localStorage['vocab-ielts-data-v2:user:a:pre-merge-backup'],cloud:localStorage['vocab-ielts-data-v2:user:a:cloud']}));console.log('after restore',{hasExam:!!after.data.examEntries,hasBase:!!after.data.words.baseword,backup:after.backup,cloud:after.cloud});if(after.data.examEntries||!after.data.words.baseword||after.backup!=null||after.cloud!=='paused')throw Error('restore failed');if(errors.length)throw Error(errors.join(';'));await context.close();}
 // Standard import excludes full records
 {const {page,context,errors}=await newPage();await openAccount(page);await page.waitForSelector('#import-guest',{state:'visible'});const msg=await acceptDialog(page,()=>page.click('#import-guest'));if(!msg.includes('不包含模考、批注'))throw Error('basic dialog');await page.waitForFunction(()=>JSON.parse(localStorage['vocab-ielts-data-v2:user:a']).words.guestword,null,{timeout:4000});const d=await page.evaluate(()=>JSON.parse(localStorage['vocab-ielts-data-v2:user:a']));console.log('basic import',{hasExam:!!d.examEntries?.e1,hasCET6:!!d.cet6,hasPlan:!!d.journey?.['cet6-plan']});if(d.examEntries?.e1||(d.examArchive||[]).length||d.journey?.['cet6-plan'])throw Error('basic should exclude full');if(errors.length)throw Error(errors.join(';'));await context.close();}
 // Storage full aborts before merge
 {const {page,context,errors}=await newPage();await page.evaluate(()=>{const orig=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(String(k).includes('pre-merge-backup')){const e=new Error('quota');e.name='QuotaExceededError';throw e;}return orig.call(this,k,v);};});await openAccount(page);page.once('dialog',d=>d.accept());await page.click('#import-guest');await page.waitForTimeout(600);const d=await page.evaluate(()=>({hasGuestWord:!!JSON.parse(localStorage['vocab-ielts-data-v2:user:a']).words.guestword,backup:localStorage['vocab-ielts-data-v2:user:a:pre-merge-backup']}));console.log('quota abort',d);if(d.hasGuestWord||d.backup)throw Error('quota abort');if(errors.length)throw Error(errors.join(';'));await context.close();}
 console.log('B5_FLOW_PASSED');
}finally{await browser.close();}
