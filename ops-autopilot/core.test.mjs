import test from "node:test";
import assert from "node:assert/strict";
import { parseCurlResponse } from "./lib/core.mjs";

test("proxy response preserves successful HTTP status and JSON body", () => {
  const result = parseCurlResponse('{"ok":true}\\n__VOCAB_HTTP_STATUS__:201');
  assert.equal(result.ok, true);
  assert.equal(result.status, 201);
  assert.deepEqual(result.data, { ok: true });
});

test("proxy response does not treat HTTP errors as successful transfers", () => {
  for (const status of [401, 403, 429, 500]) {
    const result = parseCurlResponse('{"error":"upstream"}\\n__VOCAB_HTTP_STATUS__:' + status);
    assert.equal(result.ok, false);
    assert.equal(result.status, status);
    assert.deepEqual(result.data, { error: "upstream" });
  }
});

test("proxy transport errors remain failures even with a partial 2xx response", () => {
  const result = parseCurlResponse('partial\\n__VOCAB_HTTP_STATUS__:200', true);
  assert.equal(result.ok, false);
  assert.equal(result.status, 200);
});

test("missing or malformed status marker fails closed", () => {
  assert.equal(parseCurlResponse('{"ok":true}').status, 0);
  assert.equal(parseCurlResponse('body\\n__VOCAB_HTTP_STATUS__:oops').ok, false);
});
