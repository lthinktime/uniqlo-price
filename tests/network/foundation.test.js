"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { classifyHttpStatus, createFaultHandler } = require("../../scripts/network/fault-server");
const { invokeHandler } = require("./test-utils");

test("foundation server simulates timeout truncated body and status classifications", async () => {
  const handler = createFaultHandler();

  const timeoutTimedOut = await Promise.race([
    invokeHandler(handler, { url: "/fault/timeout" }).then(() => false),
    new Promise((resolve) => setTimeout(() => resolve(true), 40)),
  ]);
  assert.equal(timeoutTimedOut, true);

  const truncated = await invokeHandler(handler, { url: "/fault/truncated" });
  assert.equal(truncated.statusCode, 200);
  assert.equal(truncated.destroyed, true);
  assert.match(truncated.bodyString(), /message/);
  assert.ok(truncated.bodyString().length < JSON.stringify({ message: "this body will be truncated" }).length);

  const unauthorized = await invokeHandler(handler, { url: "/fault/auth" });
  const rateLimited = await invokeHandler(handler, { url: "/fault/rate-limit" });
  const serverError = await invokeHandler(handler, { url: "/fault/server-error" });

  assert.equal(classifyHttpStatus(unauthorized.statusCode), "auth");
  assert.equal(classifyHttpStatus(rateLimited.statusCode), "rate-limit");
  assert.equal(classifyHttpStatus(serverError.statusCode), "server");
});
