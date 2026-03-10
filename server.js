"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");

const { buildRegionConfigs, compareCodes, normalizeCode } = require("./scripts/uniqlo-compare-lib");

const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host}`);

  if (request.method === "POST" && url.pathname === "/api/compare") {
    return handleCompare(request, response);
  }

  if (request.method !== "GET") {
    return sendJson(response, 405, { error: "Method not allowed" });
  }

  return serveStatic(url.pathname, response);
});

async function handleCompare(request, response) {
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
  return new Promise((resolve, reject) => {
    let raw = "";
    request.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(new Error("Request body too large"));
        request.destroy();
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

function serveStatic(requestPath, response) {
  const resolvedPath = requestPath === "/" ? "/index.html" : requestPath;
  const filePath = path.join(ROOT, path.normalize(resolvedPath).replace(/^(\.\.[/\\])+/, ""));

  if (!filePath.startsWith(ROOT)) {
    sendJson(response, 403, { error: "Forbidden" });
    return;
  }

  fs.readFile(filePath, (error, data) => {
    if (error) {
      if (error.code === "ENOENT") {
        sendJson(response, 404, { error: "Not found" });
        return;
      }
      sendJson(response, 500, { error: "Failed to read file" });
      return;
    }

    const ext = path.extname(filePath);
    response.writeHead(200, {
      "content-type": MIME_TYPES[ext] || "application/octet-stream",
      "cache-control": "no-cache",
    });
    response.end(data);
  });
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-cache",
  });
  response.end(JSON.stringify(payload));
}

server.listen(PORT, () => {
  process.stdout.write(`UNIQLO price PoC running at http://localhost:${PORT}\n`);
});
