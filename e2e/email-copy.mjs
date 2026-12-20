// Offline email-input/copy checks. Uses local dist and mocked Supabase auth; no real accounts or network.
import {createRequire} from "node:module";
import {resolve} from "node:path";
const {chromium}=createRequire(import.meta.url)("playwright-core");
const root=resolve("dist");
const browser=await chromium.launch({executablePath:process.env.EDGE_PATH,headless:true});
try{
 const context=await browser.newContext({serviceWorkers:"block"});
 const page=await context.newPage();
 const errors=[];page.on("pageerror",e=>errors.push(e.message));
 await page.route("**/*",async route=>{
  const u=new URL(route.request().url());
  if(u.origin!=="https://vocab.test")return route.abort();
  try{return await route.fulfill({path:resolve(root,"."+(u.pathname==="/"?"/index.html":u.pathname))});}catch{return route.abort();}
 });
 await page.addInitScript(()=>{
  localStorage.setItem("vocab-ielts-onboarding-v1","1");localStorage.setItem("vocab-ielts-seen-release","1.3.0");localStorage.setItem("vocab-ielts-service-mode","ielts");sessionStorage.setItem("vocab-ielts-push-prompt-seen","1");
  window.__authCalls=[];
  window.supabase={createClient:()=>({auth:{
   getSession:async()=>({data:{session:null}}),onAuthStateChange(){},
   signInWithPassword:async(p)=>{window.__authCalls.push(["login",p.email]);return {error:p.email==="rate@example.com"?{status:429,message:"Request rate limit reached"}:{message:"Invalid login credentials"}}},
   signUp:async(p)=>{window.__authCalls.push(["signup",p.email]);return p.email==="rate@example.com"?{data:null,error:{status:429}}:{data:{user:null,session:null},error:null}},
   resetPasswordForEmail:async(e)=>{window.__authCalls.push(["reset",e]);return {error:e==="rate@example.com"?{status:429}:null}},
   resend:async(e)=>{window.__authCalls.push(["resend",e]);return {error:(e.email||e)==="rate@example.com"?{status:429}:null}}
  }})};
 });
 await page.goto("https://vocab.test/");await page.waitForFunction(()=>typeof window.__vocabSpeak==="function",null,{timeout:15000});
 await page.click("#account-button");await page.waitForSelector("#account-modal.open");
 const cases=[
  ["login-empty","login","","", "请输入邮箱和密码",0],
  ["login-spaces","login","   ","x", "请输入邮箱地址",0],
  ["login-abc","login","abc","x", "邮箱格式不正确",0],
  ["login-a@","login","a@","x", "邮箱格式不正确",0],
  ["login-space-inner","login","a b@c.com","x", "邮箱格式不正确",0],
  ["login-unicode","login","测试@例子.中国","x", "邮箱格式不正确",0],
  ["login-xss","login","<img src=x onerror=alert(1)>@x.com","x", "邮箱格式不正确",0],
  ["login-valid","login","student@example.com","x", "邮箱或密码不正确",1],
  ["signup-empty","signup","","", "请输入邮箱，并设置至少 6 位密码",0],
  ["signup-abc-short","signup","abc","123", "邮箱格式不正确",0],
  ["signup-valid-short","signup","student@example.com","123", "密码至少 6 位",0],
  ["signup-empty-pass","signup","","abcdef", "请输入邮箱地址",0],
  ["forgot-empty","forgot","","", "请先填写邮箱地址",0],
  ["forgot-abc","forgot","abc","", "邮箱格式不正确",0],
  ["resend-empty","resend","","", "请先填写邮箱地址",0],
  ["resend-abc","resend","abc","", "邮箱格式不正确",0],
  ["login-rate","login","rate@example.com","x", "操作过于频繁，请稍后再试",1],
  ["signup-rate","signup","rate@example.com","abcdef", "邮件发送次数已达上限，请先检查收件箱和垃圾邮件，稍后再试",1],
  ["forgot-rate","forgot","rate@example.com","", "邮件发送次数已达上限，请先检查收件箱和垃圾邮件，稍后再试",1],
  ["resend-rate","resend","rate@example.com","", "邮件发送次数已达上限，请先检查收件箱和垃圾邮件，稍后再试",1]
 ];
 for(const [label,kind,email,password,expected,calls] of cases){
  await page.evaluate(()=>window.__authCalls=[]);
  await page.fill("#account-email",email);await page.fill("#account-password",password);
  const sel={login:"#account-login",signup:"#account-signup",forgot:"#forgot-password",resend:"#resend-verify"}[kind];
  await page.click(sel);await page.waitForTimeout(180);
  const out=await page.evaluate(()=>({toast:document.querySelector("#toast").textContent,sync:document.querySelector("#sync-status").textContent,imgs:document.querySelectorAll("#toast img,#sync-status img").length,calls:window.__authCalls.length}));
  if(out.toast!==expected||out.sync!==expected||out.calls!==calls||out.imgs)throw Error(label+" => "+JSON.stringify(out)+" expected "+JSON.stringify({toast:expected,calls}));
  console.log(`PASS ${label}: ${expected}`);
 }
 if(errors.length)throw Error(errors.join(";"));
}finally{await browser.close();}
