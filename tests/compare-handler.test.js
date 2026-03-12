"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { handleCompare } = require("../scripts/compare-handler");
const { invokeHandler } = require("./network/test-utils");

test("compare handler rejects non-POST requests", async () => {
  const response = await invokeHandler(handleCompare, {
    method: "GET",
    url: "/api/compare",
  });

  assert.equal(response.statusCode, 405);
  assert.deepEqual(response.json(), { error: "Method not allowed" });
});

test("compare handler validates missing codes before network work", async () => {
  const response = await invokeHandler(handleCompare, {
    method: "POST",
    url: "/api/compare",
    headers: { "content-type": "application/json" },
    body: { codes: [], regions: ["jp"] },
  });

  assert.equal(response.statusCode, 400);
  assert.deepEqual(response.json(), {
    error: "At least one six-digit product code is required.",
  });
});

test("compare handler validates selected regions", async () => {
  const response = await invokeHandler(handleCompare, {
    method: "POST",
    url: "/api/compare",
    headers: { "content-type": "application/json" },
    body: { codes: ["484610"], regions: ["unknown"] },
  });

  assert.equal(response.statusCode, 400);
  assert.deepEqual(response.json(), { error: "No valid regions selected." });
});
