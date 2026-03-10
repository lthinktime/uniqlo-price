"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const test = require("node:test");
const assert = require("node:assert/strict");

test("aggregator exits non-zero on failed suites and prints label summary", () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "network-agg-"));
  const passFile = path.join(tempDir, "pass.test.js");
  const failFile = path.join(tempDir, "fail.test.js");

  fs.writeFileSync(
    passFile,
    "\"use strict\";\nconst test = require(\"node:test\");\ntest(\"pass\", () => {});\n"
  );
  fs.writeFileSync(
    failFile,
    "\"use strict\";\nconst test = require(\"node:test\");\nconst assert = require(\"node:assert/strict\");\ntest(\"fail\", () => { assert.equal(1, 2); });\n"
  );

  const result = spawnSync(
    process.execPath,
    [
      path.resolve(__dirname, "../../scripts/network/run-all-tests.js"),
      "--fixtures-dir",
      path.resolve(__dirname, "fixtures"),
      passFile,
      failFile,
    ],
    {
      encoding: "utf8",
    }
  );

  assert.notEqual(result.status, 0);
  assert.match(result.stdout, /Fixture label summary:/);
  assert.match(result.stdout, /foundation:/);
  assert.match(result.stdout, /policy:/);
  assert.match(result.stdout, /replay:/);
});
