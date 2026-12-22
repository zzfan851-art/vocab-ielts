import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html=readFileSync('index.html','utf8');
const match=html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/);

test('CSP allows the MyMemory translation API in connect-src', () => {
  assert.ok(match,'CSP meta tag exists');
  const csp=match[1];
  const connect=csp.split(';').map(x=>x.trim()).find(x=>x.startsWith('connect-src '))||'';
  assert.ok(connect,'connect-src directive exists');
  assert.ok(connect.split(/\s+/).includes('https://api.mymemory.translated.net'),'MyMemory endpoint whitelisted');
  for(const required of ['https://ggezeecxdzvzxsioylio.supabase.co','wss://ggezeecxdzvzxsioylio.supabase.co','https://cdn.ieltsactualtests.com']){
    assert.ok(connect.includes(required),'existing connect-src preserved: '+required);
  }
  assert.ok(csp.includes("script-src 'self'"),'script-src remains self-only');
  assert.ok(csp.includes("object-src 'none'"),'object-src remains none');
});
