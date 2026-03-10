#!/usr/bin/env node
"use strict";

const {
  buildRegionConfigs,
  compareCodes,
  loadCodes,
  parseArgs,
  renderJson,
  renderTable,
  writeOutput,
} = require("./uniqlo-compare-lib");

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const codes = loadCodes(options);

  if (codes.length === 0) {
    console.error("Usage: node scripts/compare-by-code.js 483835 484150");
    console.error("   or: node scripts/compare-by-code.js --file codes.txt --format json");
    process.exitCode = 1;
    return;
  }

  const regionConfigs = buildRegionConfigs(options.regions);
  if (regionConfigs.length === 0) {
    console.error("No valid regions selected. Use --regions jp,hk,cn");
    process.exitCode = 1;
    return;
  }

  const results = await compareCodes(codes, regionConfigs, options);
  const output =
    options.format === "json"
      ? renderJson(results)
      : renderTable(results, regionConfigs.map((region) => region.id));

  if (options.out) {
    writeOutput(output, options.out);
  }

  process.stdout.write(`${output}\n`);
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
