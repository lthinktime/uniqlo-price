"use strict";

const fs = require("fs");

function loadPolicyFixture(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function transientFailure(step) {
  if (!step || !step.response) {
    return false;
  }
  if (step.response.error) {
    return true;
  }
  return Number(step.response.status || 0) >= 500;
}

function runRetryPolicy(fixture) {
  const maxRetries = Number((fixture.policy && fixture.policy.maxRetries) || 0);
  const attempts = fixture.steps.filter((step) => step.request && step.request.name === "primary");
  let retryCount = 0;
  let finalStatus = null;

  for (let index = 0; index < attempts.length; index += 1) {
    const step = attempts[index];
    if (transientFailure(step)) {
      if (retryCount < maxRetries) {
        retryCount += 1;
        continue;
      }
      finalStatus = step.response.status || "network-error";
      break;
    }
    finalStatus = step.response.status;
    break;
  }

  return {
    cacheHit: false,
    finalStatus,
    refreshCount: 0,
    retryCount,
  };
}

function runAuthRefreshPolicy(fixture) {
  const primarySteps = fixture.steps.filter((step) => step.request && step.request.name === "primary");
  const refreshSteps = fixture.steps.filter((step) => step.request && step.request.name === "refresh");

  let refreshCount = 0;
  let finalStatus = primarySteps[0] && primarySteps[0].response && primarySteps[0].response.status;

  if (finalStatus === 401 && refreshSteps.length > 0) {
    refreshCount = 1;
    const replayed = primarySteps[1];
    finalStatus = replayed && replayed.response ? replayed.response.status : finalStatus;
  }

  return {
    cacheHit: false,
    finalStatus,
    refreshCount,
    retryCount: 0,
  };
}

function runCacheFallbackPolicy(fixture) {
  const networkStep = fixture.steps.find((step) => step.request && step.request.name === "network");
  const hasFailure = !networkStep || transientFailure(networkStep);
  const allowStale = Boolean(fixture.policy && fixture.policy.allowStaleCache);
  const cachePayload = fixture.cache && fixture.cache.body;

  return {
    cacheHit: hasFailure && allowStale && Boolean(cachePayload),
    finalStatus: hasFailure && allowStale && cachePayload ? "stale-cache" : networkStep.response.status,
    refreshCount: 0,
    retryCount: 0,
    value: hasFailure && allowStale && cachePayload ? cachePayload : (networkStep.response && networkStep.response.body),
  };
}

function runPolicyFixture(fixture) {
  if (!fixture || !fixture.policy || !fixture.policy.type) {
    throw new Error("Policy fixture must define policy.type");
  }

  if (fixture.policy.type === "retry") {
    return runRetryPolicy(fixture);
  }
  if (fixture.policy.type === "auth-refresh") {
    return runAuthRefreshPolicy(fixture);
  }
  if (fixture.policy.type === "cache-fallback") {
    return runCacheFallbackPolicy(fixture);
  }

  throw new Error(`Unsupported policy type: ${fixture.policy.type}`);
}

module.exports = {
  loadPolicyFixture,
  runPolicyFixture,
};
