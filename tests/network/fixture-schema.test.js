"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const schema = require("../../docs/network-automation/replay-fixture-schema.json");

test("fixture schema requires request response and labels", () => {
  assert.deepEqual(schema.required, ["labels", "request", "response"]);
});

test("request schema requires method and path", () => {
  assert.ok(schema.properties.request);
  assert.deepEqual(schema.properties.request.required, ["method", "path"]);
});

test("response schema requires status", () => {
  assert.ok(schema.properties.response);
  assert.deepEqual(schema.properties.response.required, ["status"]);
});
