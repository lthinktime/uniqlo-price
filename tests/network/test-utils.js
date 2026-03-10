"use strict";

const { EventEmitter } = require("events");
const { Readable } = require("stream");

function createMockRequest(options = {}) {
  const chunks = [];
  if (Object.prototype.hasOwnProperty.call(options, "body")) {
    const payload = typeof options.body === "string" ? options.body : JSON.stringify(options.body);
    chunks.push(payload);
  }

  const request = Readable.from(chunks);
  request.method = options.method || "GET";
  request.url = options.url || "/";
  request.headers = options.headers || {};
  return request;
}

class MockResponse extends EventEmitter {
  constructor() {
    super();
    this.chunks = [];
    this.headers = {};
    this.statusCode = 200;
    this.finished = false;
    this.destroyed = false;
    this.socket = {
      destroy: () => {
        this.destroyed = true;
        this.emit("close");
      },
    };
  }

  writeHead(statusCode, headers = {}) {
    this.statusCode = statusCode;
    this.headers = headers;
  }

  write(chunk) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
    this.chunks.push(buffer);
  }

  end(chunk) {
    if (chunk !== undefined) {
      this.write(chunk);
    }
    this.finished = true;
    this.emit("finish");
  }

  bodyString() {
    return Buffer.concat(this.chunks).toString("utf8");
  }

  json() {
    return JSON.parse(this.bodyString() || "{}");
  }
}

function invokeHandler(handler, requestOptions) {
  return new Promise((resolve, reject) => {
    const request = createMockRequest(requestOptions);
    const response = new MockResponse();

    const maybePromise = handler(request, response);
    const settle = () => resolve(response);

    response.once("finish", settle);
    response.once("close", settle);

    Promise.resolve(maybePromise)
      .then(() => {
        if (response.finished || response.destroyed) {
          settle();
        }
      })
      .catch(reject);
  });
}

module.exports = {
  invokeHandler,
};
