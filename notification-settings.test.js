import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('./notification-settings.js',import.meta.url),'utf8');
function fixture(initialOwner='a'){
  const state={user:'a',owner:initialOwner,calls:[],unsubscribed:0,time:'08:00'};
  const subscription={
    endpoint:'https://example.test/push',
    toJSON:()=>({endpoint:'https://example.test/push'}),
    async unsubscribe(){state.unsubscribed++;return state.unsubscribeResult ?? true;}
  };
  const manager={async getSubscription(){await state.lookup?.();return state.gone ? null : state.replacement ?? subscription;}};
  const client={async rpc(name,args){
    state.calls.push([state.user,name,args.reminder_time]);
    await state.onRpc?.(name);
    return {error:null};
  }};
  const storage=new Map();
  state.invalidateFromPeer=()=>storage.set('vocab-ielts-push-owner:revision','1');
  const context={
    window:{PushManager:{},Notification:{}},Notification:{permission:'granted'},
    navigator:{serviceWorker:{getRegistration:async()=>({active:true,pushManager:manager})}},
    document:{querySelector:()=>({addEventListener(){}})},
    localStorage:{getItem:key=>key.endsWith(':revision')?storage.get(key):state.owner,
      setItem:(key,id)=>key.endsWith(':revision')?storage.set(key,id):state.owner=id,
      removeItem:()=>state.owner=null},
    fetch:async()=>({ok:true,json:async()=>({publicKey:'key'})}),URL
  };
  const setup=runInNewContext(source.replace('export function','function')+'\nsetupPushSettings',context);
  const settings=setup({getClient:()=>client,getUser:()=>({id:state.user}),
    getTime:()=>state.time,getConfig:()=>({url:'https://example.test'})});
  return {state,settings};
}

test('changing accounts during lookup cancels reminder time update',async()=>{
  const {state,settings}=fixture();
  state.lookup=()=>{state.user=state.owner='b';};
  await assert.rejects(settings.updateTime(),/切换|变更/);
  assert.deepEqual(state.calls,[]);
});
test('late enable response cannot replace another account owner',async()=>{
  const {state,settings}=fixture(null);
  state.onRpc=()=>{state.user=state.owner='b';};
  await assert.rejects(settings.enable(),/切换|变更/);
  assert.equal(state.owner,'b');
});
test('old logout cannot unsubscribe a replacement owner',async()=>{
  const {state,settings}=fixture();
  state.onRpc=()=>{state.owner='b';};
  await assert.rejects(settings.stopForSignOut(),/切换/);
  assert.equal(state.unsubscribed,0);
  assert.equal(state.owner,'b');
});
test('logout fallback never removes a different account subscription',async()=>{
  const {state,settings}=fixture();
  state.onRpc=()=>{state.user=state.owner='b';throw Error('offline');};
  await assert.rejects(settings.stopForSignOut(),/切换/);
  assert.equal(state.owner,'b');
  assert.equal(state.unsubscribed,0);
});
test('normal enable, reminder update and signout still work',async()=>{
  const {state,settings}=fixture(null);
  await settings.enable();
  assert.equal(state.owner,'a');
  state.time='10:00';
  await settings.updateTime();
  assert.equal(state.calls[1][2],'10:00');
  await settings.stopForSignOut();
  assert.equal(state.owner,null);
  assert.equal(state.unsubscribed,1);
});

test('rapid time changes preserve order and capture each value',async()=>{
  const {state,settings}=fixture();
  const first=settings.updateTime();
  state.time='12:00';
  const second=settings.updateTime();
  await Promise.all([first,second]);
  assert.deepEqual(state.calls.map(call=>call[2]),['08:00','12:00']);
});
test('signout cancels an enable still waiting for subscription lookup',async()=>{
  const {state,settings}=fixture(null);
  const entered=Promise.withResolvers(),release=Promise.withResolvers();
  state.lookup=()=>{entered.resolve();return release.promise;};
  const enabling=settings.enable();
  await entered.promise;
  const leaving=settings.stopForSignOut();
  release.resolve();
  await assert.rejects(enabling,/取消/);
  await leaving;
  assert.equal(state.owner,null);
  assert.deepEqual(state.calls,[]);
});
test('signout drains an in-flight save before removing its subscription',async()=>{
  const {state,settings}=fixture(null);
  const entered=Promise.withResolvers(),release=Promise.withResolvers();
  state.onRpc=name=>{
    if(name==='vocab_save_push_reminder'){entered.resolve();return release.promise;}
  };
  const enabling=settings.enable();
  await entered.promise;
  const leaving=settings.stopForSignOut();
  release.resolve();
  await Promise.all([enabling,leaving]);
  assert.equal(state.owner,null);
  assert.equal(state.unsubscribed,1);
  assert.deepEqual(state.calls.map(call=>call[1]),['vocab_save_push_reminder','vocab_delete_push_reminder']);
});
test('offline fallback cleans up the original owner only',async()=>{
  const {state,settings}=fixture();
  state.onRpc=()=>{throw Error('offline');};
  await settings.stopForSignOut();
  assert.equal(state.owner,null);
  assert.equal(state.unsubscribed,1);
});

test('without Web Locks an owner change away and back invalidates stale requests',async()=>{
  const {state,settings}=fixture();
  state.lookup=()=>{state.invalidateFromPeer();};
  await assert.rejects(settings.updateTime(),/切换/);
  assert.deepEqual(state.calls,[]);
  assert.equal(state.owner,'a');
});

test('offline logout preserves owner when browser still has the subscription',async()=>{
  const {state,settings}=fixture();
  state.onRpc=()=>{throw Error('offline');};
  state.unsubscribeResult=false;
  await assert.rejects(settings.stopForSignOut(),/退订/);
  assert.equal(state.owner,'a');
});
test('already removed subscription is cleared even if unsubscribe returned false',async()=>{
  const {state,settings}=fixture();
  state.unsubscribeResult=false;
  state.lookup=()=>{if(state.unsubscribed)state.gone=true;};
  await settings.stopForSignOut();
  assert.equal(state.owner,null);
  assert.equal(state.unsubscribed,1);
});

test('signout never retries a failed browser unsubscribe on a replacement endpoint',async()=>{
  const {state,settings}=fixture();
  state.unsubscribeResult=false;
  let touched=false;
  state.lookup=()=>{
    if(state.unsubscribed)state.replacement={endpoint:'https://example.test/new',async unsubscribe(){touched=true;return true;}};
  };
  await assert.rejects(settings.stopForSignOut(),/退订|切换/);
  assert.equal(touched,false);
  assert.equal(state.owner,'a');
});
test('offline logout checks for endpoint replacement before local cleanup',async()=>{
  const {state,settings}=fixture();
  let touched=false;
  state.onRpc=()=>{
    state.replacement={endpoint:'https://example.test/new',async unsubscribe(){touched=true;return true;}};
    throw Error('offline');
  };
  await assert.rejects(settings.stopForSignOut(),/切换/);
  assert.equal(touched,false);
  assert.equal(state.owner,'a');
});
