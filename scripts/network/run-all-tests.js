"use strict";

const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const { inferLabelFamilies, loadFixtures } = require("./fixture-utils");

function parseArgs(argv) {
  const options = {
    fixturesDir: path.resolve(__dirname, "../../tests/network/fixtures"),
    testFiles: [],
  };

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === "--fixtures-dir") {
      options.fixturesDir = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    options.testFiles.push(path.resolve(token));
  }

  return options;
}

function defaultTestFiles() {
  const dir = path.resolve(__dirname, "../../tests/network");
  return fs
    .readdirSync(dir)
    .filter((file) => file.endsWith(".test.js"))
    .sort()
    .map((file) => path.join(dir, file));
}

function printLabelSummary(fixturesDir) {
  const fixtures = loadFixtures(fixturesDir);
  const families = inferLabelFamilies(fixtures);
  process.stdout.write("Fixture label summary:\n");
  Object.keys(families)
    .sort()
    .forEach((family) => {
      process.stdout.write(`- ${family}: ${families[family]}\n`);
    });
}

function run(argv) {
  const options = parseArgs(argv);
  const testFiles = options.testFiles.length > 0 ? options.testFiles : defaultTestFiles();
  const childEnv = { ...process.env };
  delete childEnv.NODE_TEST_CONTEXT;

  printLabelSummary(options.fixturesDir);

  const result = spawnSync(process.execPath, ["--test", ...testFiles], {
    encoding: "utf8",
    env: childEnv,
  });

  if (result.stdout) {
    process.stdout.write(result.stdout);
  }
  if (result.stderr) {
    process.stderr.write(result.stderr);
  }

  const combinedOutput = `${result.stdout || ""}\n${result.stderr || ""}`;
  const failedInOutput = /(^|\n)not ok\b/m.test(combinedOutput) || /# fail\s+[1-9]/.test(combinedOutput);
  const exitCode = result.status === null ? 1 : (result.status === 0 && failedInOutput ? 1 : result.status);
  process.exit(exitCode);
}

if (require.main === module) {
  run(process.argv.slice(2));
}

module.exports = {
  defaultTestFiles,
  parseArgs,
  run,
};
