"use strict";

const path = require("path");
const test = require("node:test");
const assert = require("node:assert/strict");

const { loadPolicyFixture, runPolicyFixture } = require("../../scripts/network/policy-runner");

function fixture(name) {
  return loadPolicyFixture(path.resolve(__dirname, "fixtures", name));
}

test("retry policy retries transient 500 and succeeds", () => {
  const result = runPolicyFixture(fixture("retry-then-success.json"));
  assert.equal(result.retryCount, 1);
  assert.equal(result.finalStatus, 200);
});

test("auth policy refreshes once after 401 before replay succeeds", () => {
  const result = runPolicyFixture(fixture("auth-refresh-success.json"));
  assert.equal(result.refreshCount, 1);
  assert.equal(result.finalStatus, 200);
});

test("cache policy falls back to stale cache on network failure", () => {
  const result = runPolicyFixture(fixture("cache-fallback.json"));
  assert.equal(result.cacheHit, true);
  assert.equal(result.finalStatus, "stale-cache");
  assert.deepEqual(result.value, {
    items: ["cached-item"],
  });
});
