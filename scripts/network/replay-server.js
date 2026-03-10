"use strict";

const http = require("http");
const path = require("path");

const { loadFixtures, matchFixture, parseTarget } = require("./fixture-utils");

function defaultFixturesDir() {
  return path.resolve(__dirname, "../../tests/network/fixtures");
}

function readJsonBody(request) {
  return new Promise((resolve, reject) => {
    let raw = "";
    request.on("data", (chunk) => {
      raw += chunk;
    });
    request.on("end", () => {
      if (!raw) {
        resolve(undefined);
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch (error) {
        reject(new Error("Invalid JSON body"));
      }
    });
    request.on("error", reject);
  });
}

function sendFixtureResponse(response, fixture) {
  const responseConfig = fixture.response || {};
  const headers = {
    "cache-control": "no-cache",
    ...responseConfig.headers,
  };

  let payload = responseConfig.body;
  if (payload === undefined) {
    payload = "";
  }

  if (typeof payload === "object" && payload !== null && !Buffer.isBuffer(payload)) {
    headers["content-type"] = headers["content-type"] || "application/json; charset=utf-8";
    payload = JSON.stringify(payload);
  } else {
    payload = String(payload);
  }

  response.writeHead(responseConfig.status || 200, headers);
  response.end(payload);
}

function createReplayHandler(options = {}) {
  const fixturesDir = options.fixturesDir || defaultFixturesDir();
  let fixtures = loadFixtures(fixturesDir).filter((fixture) => fixture.request && fixture.response && !fixture.policy);

  const handler = async (request, response) => {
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
        response.writeHead(404, {
          "content-type": "application/json; charset=utf-8",
          "cache-control": "no-cache",
        });
        response.end(
          JSON.stringify({
            error: "No replay fixture matched request",
            method: request.method,
            path: target.path,
          })
        );
        return;
      }

      const delayMs = Number(match.response.delayMs || 0);
      if (delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }

      sendFixtureResponse(response, match);
    } catch (error) {
      response.writeHead(500, {
        "content-type": "application/json; charset=utf-8",
      });
      response.end(JSON.stringify({ error: error.message || "Replay server failed" }));
    }
  };

  handler.reloadFixtures = () => {
    fixtures = loadFixtures(fixturesDir).filter((fixture) => fixture.request && fixture.response && !fixture.policy);
  };
  handler.fixturesDir = fixturesDir;
  return handler;
}

function createReplayServer(options = {}) {
  const handler = createReplayHandler(options);
  const server = http.createServer(handler);
  server.reloadFixtures = handler.reloadFixtures;
  server.fixturesDir = handler.fixturesDir;
  return server;
}

if (require.main === module) {
  const server = createReplayServer();
  const port = Number(process.env.PORT || 4310);
  server.listen(port, () => {
    process.stdout.write(`Replay server listening on http://127.0.0.1:${port}\n`);
  });
}

module.exports = {
  createReplayHandler,
  createReplayServer,
  defaultFixturesDir,
  readJsonBody,
  sendFixtureResponse,
};
