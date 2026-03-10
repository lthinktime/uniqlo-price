"use strict";

const http = require("http");
const path = require("path");

const { loadFixtures, matchFixture, parseTarget } = require("./fixture-utils");
const { readJsonBody } = require("./replay-server");

function defaultFixturesDir() {
  return path.resolve(__dirname, "../../tests/network/fixtures");
}

function classifyHttpStatus(status) {
  if (status === 401) {
    return "auth";
  }
  if (status === 429) {
    return "rate-limit";
  }
  if (status >= 500) {
    return "server";
  }
  if (status >= 400) {
    return "client";
  }
  return "ok";
}

function createFaultHandler(options = {}) {
  const fixturesDir = options.fixturesDir || defaultFixturesDir();
  const fixtures = loadFixtures(fixturesDir).filter((fixture) =>
    Array.isArray(fixture.labels) && fixture.labels.some((label) => String(label).startsWith("foundation/"))
  );

  return async (request, response) => {
    try {
      const target = parseTarget(request.url || "/");
      const body = request.method === "POST" || request.method === "PUT" || request.method === "PATCH"
        ? await readJsonBody(request)
        : undefined;

      const match = fixtures.find((fixture) =>
        matchFixture(fixture, {
          method: request.method,
          path: target.path,
          query: target.query,
          headers: request.headers,
          body,
        })
      );

      if (!match) {
        response.writeHead(404, { "content-type": "application/json; charset=utf-8" });
        response.end(JSON.stringify({ error: "No fault fixture matched request", path: target.path }));
        return;
      }

      const responseConfig = match.response || {};
      const delayMs = Number(responseConfig.delayMs || 0);
      if (delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }

      const headers = {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-cache",
        ...responseConfig.headers,
      };
      const payload = typeof responseConfig.body === "string"
        ? responseConfig.body
        : JSON.stringify(responseConfig.body || {});

      if (responseConfig.truncateAfterBytes) {
        const cut = Number(responseConfig.truncateAfterBytes);
        response.writeHead(responseConfig.status || 200, {
          ...headers,
          "content-length": Buffer.byteLength(payload),
        });
        response.write(payload.slice(0, cut));
        response.socket.destroy();
        return;
      }

      response.writeHead(responseConfig.status || 200, headers);
      response.end(payload);
    } catch (error) {
      response.writeHead(500, { "content-type": "application/json; charset=utf-8" });
      response.end(JSON.stringify({ error: error.message || "Fault server failed" }));
    }
  };
}

function createFaultServer(options = {}) {
  return http.createServer(createFaultHandler(options));
}

if (require.main === module) {
  const server = createFaultServer();
  const port = Number(process.env.PORT || 4320);
  server.listen(port, () => {
    process.stdout.write(`Fault server listening on http://127.0.0.1:${port}\n`);
  });
}

module.exports = {
  classifyHttpStatus,
  createFaultHandler,
  createFaultServer,
};
