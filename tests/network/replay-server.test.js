"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { createReplayHandler } = require("../../scripts/network/replay-server");
const { invokeHandler } = require("./test-utils");

test("replay server serves deterministic fixtures and returns 404 for misses", async () => {
  const handler = createReplayHandler();

  const profileResponse = await invokeHandler(handler, { url: "/login/profile" });
  assert.equal(profileResponse.statusCode, 200);
  assert.deepEqual(profileResponse.json(), {
    id: "user-1",
    name: "Replay User",
  });

  const feedResponse = await invokeHandler(handler, { url: "/feed/home" });
  assert.equal(feedResponse.statusCode, 500);
  assert.deepEqual(feedResponse.json(), {
    error: "feed unavailable",
  });

  const missResponse = await invokeHandler(handler, { url: "/missing/path" });
  assert.equal(missResponse.statusCode, 404);
  assert.match(missResponse.json().error, /No replay fixture matched/);
});
