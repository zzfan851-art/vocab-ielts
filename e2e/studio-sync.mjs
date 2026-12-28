// Two independent browser stores with one in-memory, version-checked user_state.
// Never send account data or requests outside the test origin.
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)('playwright-core')
const browser=await chromium.launch({executablePath:process.env.EDGE_PATH,headless:true})
let row=null,edits=0
const errors=[]
async function device(mobile,account='a'){
 const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1366,height:900},isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'})
 p.setDefaultTimeout(6000)
 p.on('pageerror',e=>errors.push(e.message))
 await p.route('**/*',async r=>{
  const url=new URL(r.request().url())
  if(url.origin!=='https://vocab.test')return r.abort()
  try{await r.fulfill({path:resolve('dist','.'+(url.pathname==='/'?'/index.html':url.pathname))})}catch{await r.abort()}
 })
 await p.exposeFunction('stateCall',req=>{
  if(req.id!=='a')throw Error('Wrong account')
  if(!req.write)return {data:row}
  if((row?.updated_at||'new')!==req.base)return {error:{code:'40001'}}
  row=req.write;edits++;return {data:{user_id:'a'}}
 })
 await p.addInitScript(({mobile,account})=>{
  const prefix='vocab-ielts-data-v2:user:a:studio:'
  if(mobile&&!localStorage.getItem(prefix+'migrated')){
   localStorage.setItem(prefix+'ieltsnote00',JSON.stringify('原有批注'))
   localStorage.setItem(prefix+'ielts'+new Date().toLocaleDateString('sv-SE'),JSON.stringify({new:['word'],review:[],ms:12345,scores:[[3,4]]}))
  }
  localStorage.setItem('vocab-ielts-data-v2:guest:studio:ieltsnote01','"游客私密"')
  localStorage.setItem('vocab-ielts-service-mode','ielts')
  localStorage.setItem('vocab-ielts-onboarding-v1','1')
  localStorage.setItem('vocab-ielts-seen-release','1.4.1')
  sessionStorage.setItem('vocab-launch-seen','1')
  sessionStorage.setItem('vocab-ielts-push-prompt-seen','1')
  const session=account?{user:{id:account,email:'user@example.test'}}:null
  window.supabase={createClient:()=>({
   auth:{getSession:async()=>({data:{session}}),onAuthStateChange(){}},
   rpc:async()=>({data:[]}),functions:{invoke:async()=>({data:{}})},
   from(table){
    const req={}
    const q={select(){return q},eq(k,v){if(k==='user_id')req.id=v;return q},limit(){return q},order(){return q},is(){return q},
     insert(v){req.write=v;req.id=v.user_id;return q},update(v){req.write=v;return q},setHeader(k,v){req.base=v;return q},
     maybeSingle(){return table==='user_state'?window.stateCall(req):Promise.resolve({data:null})}}
    return q
   }
  })}
 },{mobile,account})
 await p.goto('https://vocab.test/')
 await ready(p,account)
 return p
}
async function ready(p,account=true){
 await p.waitForSelector('.active .portal')
 if(account)await p.waitForFunction(()=>document.querySelector('#sync-status').textContent.includes('已同步'))
}
async function open(p,n=0){
 await p.locator('.active .portal').first().click()
 const t=p.locator('.reader textarea').nth(n)
 if(!await t.isVisible())await p.locator('.reader section').nth(n).getByText('批注',{exact:true}).click()
 return t
}
async function close(p){await p.locator('.studio>.srow button:last-child').click()}
async function saved(p,key,text){
 await p.waitForFunction(({key,text})=>JSON.parse(localStorage.getItem('vocab-ielts-data-v2:user:a')).studio.notes[key]?.text===text,{key,text})
 for(let i=0;i<60;i++){if(row.payload.studio.notes[key]?.text===text)return;await new Promise(r=>setTimeout(r,100))}
 throw Error('Missing cloud note '+key)
}
try{
 const phone=await device(true),desktop=await device(false)
 const note=await open(desktop)
 assert.equal(await note.inputValue(),'原有批注')
 await note.fill('电脑批注');await close(desktop)
 const other=await open(phone,1)
 await other.fill('手机批注');await close(phone)
 await saved(phone,'ieltsnote01','手机批注');await saved(desktop,'ieltsnote00','电脑批注')
 await phone.reload();await ready(phone)
 const updated=await open(phone)
 assert.equal(await updated.inputValue(),'电脑批注')
 await updated.fill('');await close(phone);await saved(phone,'ieltsnote00','')
 await desktop.reload();await ready(desktop)
 assert.equal(await (await open(desktop)).inputValue(),'')
 await close(desktop)
 await desktop.locator('.active .portal').last().click()
 const report=await desktop.locator('.day-poster').getAttribute('aria-label')
 assert.match(report,/12 秒/);assert.match(report,/75%/);assert.match(report,/新学单词 1 词/)
 assert(!JSON.stringify(row).includes('游客私密'))
 const guest=await device(false,null)
 assert.equal(await (await open(guest,1)).inputValue(),'游客私密')
 assert.deepEqual(errors,[])
 console.log('Two clients: migrated notes, parallel edits, deletion, report, guest isolation passed. Writes:',edits)
}finally{await browser.close()}
