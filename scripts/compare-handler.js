"use strict";

const { buildRegionConfigs, compareCodes, normalizeCode } = require("./uniqlo-compare-lib");

async function handleCompare(request, response) {
  if (String(request.method || "GET").toUpperCase() !== "POST") {
    return sendJson(response, 405, { error: "Method not allowed" });
  }

  try {
    const body = await readJsonBody(request);
    const codes = Array.isArray(body.codes)
      ? Array.from(new Set(body.codes.map(normalizeCode).filter(Boolean)))
      : [];
    const regionIds = Array.isArray(body.regions) && body.regions.length ? body.regions : ["jp", "hk", "cn"];

    if (codes.length === 0) {
      return sendJson(response, 400, { error: "At least one six-digit product code is required." });
    }

    const regionConfigs = buildRegionConfigs(regionIds);
    if (regionConfigs.length === 0) {
      return sendJson(response, 400, { error: "No valid regions selected." });
    }

    const results = await compareCodes(codes, regionConfigs, { verbose: true });
    return sendJson(response, 200, { results });
  } catch (error) {
    return sendJson(response, 500, { error: error.message || "Internal server error" });
  }
}

function readJsonBody(request) {
  if (request && request.body !== undefined) {
    if (typeof request.body === "string") {
      return Promise.resolve(request.body ? JSON.parse(request.body) : {});
    }

    if (Buffer.isBuffer(request.body)) {
      const raw = request.body.toString("utf8");
      return Promise.resolve(raw ? JSON.parse(raw) : {});
    }

    if (typeof request.body === "object" && request.body !== null) {
      return Promise.resolve(request.body);
    }
  }

  return new Promise((resolve, reject) => {
    let raw = "";
    request.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(new Error("Request body too large"));
        if (typeof request.destroy === "function") {
          request.destroy();
        }
      }
    });
    request.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (error) {
        reject(new Error("Invalid JSON body"));
      }
    });
    request.on("error", reject);
  });
}

function sendJson(response, statusCode, payload) {
  if (typeof response.status === "function" && typeof response.json === "function") {
    return response.status(statusCode).json(payload);
  }

  if (typeof response.setHeader === "function") {
    response.statusCode = statusCode;
    response.setHeader("content-type", "application/json; charset=utf-8");
    response.setHeader("cache-control", "no-cache");
    response.end(JSON.stringify(payload));
    return;
  }

  response.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-cache",
  });
  response.end(JSON.stringify(payload));
}

module.exports = {
  handleCompare,
  readJsonBody,
  sendJson,
};
