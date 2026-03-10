"use strict";

const fs = require("fs");
const path = require("path");

function sortValue(value) {
  if (Array.isArray(value)) {
    return value.map(sortValue);
  }
  if (!value || typeof value !== "object") {
    return value;
  }

  const sorted = {};
  Object.keys(value)
    .sort()
    .forEach((key) => {
      sorted[key] = sortValue(value[key]);
    });
  return sorted;
}

function stableStringify(value) {
  return JSON.stringify(sortValue(value));
}

function loadFixtures(fixturesDir) {
  return fs
    .readdirSync(fixturesDir)
    .filter((file) => file.endsWith(".json"))
    .sort()
    .map((file) => {
      const fullPath = path.join(fixturesDir, file);
      const fixture = JSON.parse(fs.readFileSync(fullPath, "utf8"));
      fixture.__file = file;
      return fixture;
    });
}

function parseTarget(targetPath) {
  const url = new URL(targetPath, "http://127.0.0.1");
  const query = {};
  url.searchParams.forEach((value, key) => {
    query[key] = value;
  });
  return {
    path: url.pathname,
    query,
  };
}

function normalizeHeaders(headers) {
  const normalized = {};
  Object.entries(headers || {}).forEach(([key, value]) => {
    normalized[String(key).toLowerCase()] = value;
  });
  return normalized;
}

function objectContains(expected, actual) {
  return Object.entries(expected || {}).every(([key, value]) => {
    return stableStringify(value) === stableStringify((actual || {})[key]);
  });
}

function matchFixture(fixture, request) {
  if (!fixture || !fixture.request || !fixture.response) {
    return false;
  }

  const expectedMethod = String(fixture.request.method || "").toUpperCase();
  const actualMethod = String(request.method || "").toUpperCase();
  if (expectedMethod !== actualMethod) {
    return false;
  }

  if (fixture.request.path !== request.path) {
    return false;
  }

  if (!objectContains(fixture.request.query, request.query)) {
    return false;
  }

  if (!objectContains(normalizeHeaders(fixture.request.headers), normalizeHeaders(request.headers))) {
    return false;
  }

  if (Object.prototype.hasOwnProperty.call(fixture.request, "body")) {
    return stableStringify(fixture.request.body) === stableStringify(request.body);
  }

  return true;
}

function inferLabelFamilies(fixtures) {
  return fixtures.reduce((summary, fixture) => {
    (fixture.labels || []).forEach((label) => {
      const family = String(label).split("/")[0];
      summary[family] = (summary[family] || 0) + 1;
    });
    return summary;
  }, {});
}

module.exports = {
  inferLabelFamilies,
  loadFixtures,
  matchFixture,
  normalizeHeaders,
  parseTarget,
  stableStringify,
};
