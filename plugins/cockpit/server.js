import { createRequire } from "node:module"; const require = createRequire(import.meta.url);

// src/shared/launch.ts
import { existsSync, readdirSync, readFileSync as readFileSync2, rmSync, writeFileSync as writeFileSync2 } from "node:fs";

// src/shared/paths.ts
import { chmodSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
function dataDir() {
  const custom = process.env.COCKPIT_HOME;
  if (custom) return resolve(custom);
  if (process.platform === "win32") {
    return join(process.env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local"), "cockpit");
  }
  return join(homedir(), ".cockpit");
}
function ensureDataDir() {
  const dir = dataDir();
  mkdirSync(dir, { recursive: true, mode: 448 });
  if (process.platform !== "win32") chmodSync(dir, 448);
  return dir;
}
var dbPath = () => join(dataDir(), "cockpit.db");
var tokenPath = () => join(dataDir(), "token");
var runtimePath = () => join(dataDir(), "server.json");
var logPath = () => join(dataDir(), "server.log");
var startErrorPath = () => join(dataDir(), "start-error.txt");
var deliveryDir = () => join(dataDir(), "deliveries");
function pathKey(path, platform = process.platform) {
  let key = path.replace(/\\/g, "/").replace(/\/+$/, "");
  if (key === "") key = "/";
  return platform === "win32" ? key.toLowerCase() : key;
}

// src/shared/secrets.ts
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
var randomToken = () => randomBytes(32).toString("base64url");
var hashToken = (token) => createHash("sha256").update(token).digest("hex");
function sameToken(a, b) {
  return timingSafeEqual(Buffer.from(hashToken(a)), Buffer.from(hashToken(b)));
}
function readLocalToken() {
  try {
    return readFileSync(tokenPath(), "utf8").trim() || null;
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}
var proofOf = (key, port, nonce) => createHmac("sha256", key).update(`cockpit:${port}:${nonce}`).digest("hex");
function ensureLocalToken() {
  const existing = readLocalToken();
  if (existing) return existing;
  ensureDataDir();
  try {
    writeFileSync(tokenPath(), randomToken(), { flag: "wx", mode: 384 });
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  }
  const token = readLocalToken();
  if (!token) throw new Error("\u5408\u8A00\u8449\u306E\u30D5\u30A1\u30A4\u30EB\u3092\u8AAD\u307F\u8FBC\u3081\u307E\u305B\u3093");
  return token;
}

// src/shared/launch.ts
function readPort() {
  try {
    const info = JSON.parse(readFileSync2(runtimePath(), "utf8"));
    return typeof info.port === "number" ? info.port : null;
  } catch {
    return null;
  }
}
async function isCockpit(port, token) {
  const nonce = randomToken();
  const response = await fetch(`http://127.0.0.1:${port}/api/hello?nonce=${nonce}`, {
    signal: AbortSignal.timeout(2e3),
    redirect: "error"
  });
  if (!response.ok) return false;
  const { proof } = await response.json();
  return typeof proof === "string" && sameToken(proof, proofOf(token, port, nonce));
}
async function health() {
  const port = readPort();
  const token = readLocalToken();
  if (!port || !token) return null;
  try {
    if (!await isCockpit(port, token)) return null;
    const response = await fetch(`http://127.0.0.1:${port}/api/health`, {
      redirect: "error",
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(2e3)
    });
    if (!response.ok) return null;
    return { ...await response.json(), port };
  } catch {
    return null;
  }
}

// src/shared/log.ts
import { appendFileSync } from "node:fs";
function log(message, error) {
  const detail = error instanceof Error ? ` (${error.name}: ${error.message.split("\n")[0]})` : "";
  const line = `${(/* @__PURE__ */ new Date()).toISOString()} ${message}${detail}
`;
  process.stderr.write(line);
  try {
    ensureDataDir();
    appendFileSync(logPath(), line);
  } catch {
  }
}

// src/server/start.ts
import { existsSync as existsSync4, readdirSync as readdirSync5, readFileSync as readFileSync3, renameSync, rmSync as rmSync3, writeFileSync as writeFileSync4 } from "node:fs";
import { extname, join as join5, relative as relative2 } from "node:path";
import { fileURLToPath as fileURLToPath2 } from "node:url";

// node_modules/@hono/node-server/dist/index.mjs
import { STATUS_CODES, ServerResponse, createServer } from "node:http";
import { Http2ServerRequest, constants } from "node:http2";
import { Readable } from "node:stream";

// node_modules/hono/dist/helper/websocket/index.js
var defineWebSocketHelper = (handler) => {
  return ((...args) => {
    if (typeof args[0] === "function") {
      const [createEvents, options] = args;
      return async function upgradeWebSocket2(c, next) {
        const result = await handler(c, await createEvents(c), options);
        if (result) return result;
        await next();
      };
    } else {
      const [c, events, options] = args;
      return (async () => {
        const upgraded = await handler(c, events, options);
        if (!upgraded) throw new Error("Failed to upgrade WebSocket");
        return upgraded;
      })();
    }
  });
};

// node_modules/@hono/node-server/dist/index.mjs
var RequestError = class extends Error {
  constructor(message, options) {
    super(message, options);
    this.name = "RequestError";
  }
};
var nonJoinedHeaders = /* @__PURE__ */ new Set([
  "age",
  "authorization",
  "content-length",
  "content-type",
  "etag",
  "expires",
  "from",
  "host",
  "if-modified-since",
  "if-unmodified-since",
  "last-modified",
  "location",
  "max-forwards",
  "proxy-authorization",
  "referer",
  "retry-after",
  "server",
  "user-agent"
]);
var validHeaderName = /^[!#$%&'*+\-.^_`|~\dA-Za-z]+$/;
var isHttpWhitespace = (code) => code === 9 || code === 10 || code === 13 || code === 32;
var normalizeHeaderValue = (value) => {
  if (!isHttpWhitespace(value.charCodeAt(0)) && !isHttpWhitespace(value.charCodeAt(value.length - 1))) return value;
  let start = 0;
  let end = value.length;
  while (start < end && isHttpWhitespace(value.charCodeAt(start))) start++;
  while (end > start && isHttpWhitespace(value.charCodeAt(end - 1))) end--;
  return value.slice(start, end);
};
var forbiddenHeaderValue = /[\0\r\n]/;
var GlobalHeaders = globalThis.Headers;
var materializeHeaders = (rawHeaders, HeadersCtor = GlobalHeaders) => {
  const headers = new HeadersCtor();
  for (let i = 0; i < rawHeaders.length; i += 2) {
    const name = rawHeaders[i];
    if (!name.startsWith(":")) headers.append(name, rawHeaders[i + 1]);
  }
  return headers;
};
var RequestHeaders = class {
  #incoming;
  #rawHeaders;
  #headers;
  #invalidValue;
  constructor(incoming) {
    this.#incoming = incoming;
    if (incoming instanceof Http2ServerRequest) this.#rawHeaders = incoming.rawHeaders.slice();
  }
  get #lazyRawHeaders() {
    return this.#rawHeaders ??= this.#incoming.rawHeaders.slice();
  }
  get #native() {
    if (!this.#headers) {
      this.#headers = materializeHeaders(this.#lazyRawHeaders);
      this.#rawHeaders = void 0;
    }
    return this.#headers;
  }
  #normalizedName(name) {
    if (typeof name !== "string") return;
    if (!validHeaderName.test(name)) throw new TypeError(`Invalid header name: ${name}`);
    return name.toLowerCase();
  }
  #lookupHttp1(lowerName) {
    const headers = this.#incoming instanceof Http2ServerRequest ? void 0 : this.#incoming.headers;
    if (!headers || nonJoinedHeaders.has(lowerName) || lowerName === "set-cookie" || lowerName === "__proto__") return;
    if (!Object.hasOwn(headers, lowerName)) return null;
    const rawValue = headers[lowerName];
    if (typeof rawValue === "string") {
      const value = normalizeHeaderValue(rawValue);
      return forbiddenHeaderValue.test(value) ? void 0 : value;
    }
  }
  #lookup(rawHeaders, lowerName) {
    const separator = lowerName === "cookie" ? "; " : ", ";
    let value = null;
    for (let i = 0; i < rawHeaders.length; i += 2) {
      const rawName = rawHeaders[i];
      if (rawName.length === lowerName.length && rawName.toLowerCase() === lowerName) {
        const rawValue = normalizeHeaderValue(rawHeaders[i + 1]);
        if (forbiddenHeaderValue.test(rawValue)) {
          this.#invalidValue = true;
          return;
        }
        value = value === null ? rawValue : value + separator + rawValue;
      }
    }
    return value;
  }
  append(name, value) {
    this.#native.append(name, value);
  }
  delete(name) {
    this.#native.delete(name);
  }
  get(name) {
    const lowerName = this.#normalizedName(name);
    if (lowerName && !this.#headers && !this.#invalidValue) {
      const http1Value = this.#lookupHttp1(lowerName);
      if (http1Value !== void 0) return http1Value;
      const value = this.#lookup(this.#lazyRawHeaders, lowerName);
      if (value !== void 0) return value;
    }
    return this.#native.get(name);
  }
  has(name) {
    const lowerName = this.#normalizedName(name);
    if (lowerName && !this.#headers && !this.#invalidValue) {
      const http1Value = this.#lookupHttp1(lowerName);
      if (http1Value !== void 0) return http1Value !== null;
      const value = this.#lookup(this.#lazyRawHeaders, lowerName);
      if (value !== void 0) return value !== null;
    }
    return this.#native.has(name);
  }
  set(name, value) {
    this.#native.set(name, value);
  }
  getSetCookie() {
    return this.#native.getSetCookie();
  }
  keys() {
    return this.#native.keys();
  }
  values() {
    return this.#native.values();
  }
  entries() {
    return this.#native.entries();
  }
  forEach(callback, thisArg) {
    this.#native.forEach((value, key) => {
      callback.call(thisArg, value, key, this);
    });
  }
  [Symbol.iterator]() {
    return this.entries();
  }
};
Object.defineProperty(RequestHeaders.prototype, /* @__PURE__ */ Symbol.for("nodejs.util.inspect.custom"), { value: function(depth, options, inspectFn) {
  return `Headers (lightweight) ${inspectFn(Object.fromEntries(this), {
    ...options,
    depth: depth == null ? null : depth - 1
  })}`;
} });
Object.setPrototypeOf(RequestHeaders.prototype, GlobalHeaders.prototype);
var newHeadersFromIncoming = (incoming) => globalThis.Headers === GlobalHeaders ? new RequestHeaders(incoming) : materializeHeaders(incoming.rawHeaders, globalThis.Headers);
var reValidRequestUrl = /^\/[!#$&-;=?-\[\]_a-z~]*$/;
var reDotSegment = /\/\.\.?(?:[/?#]|$)/;
var reValidHost = /^[a-z0-9._-]+(?::(?:[1-5]\d{3,4}|[6-9]\d{3}))?$/;
var reEncodedDotSegment = /\/(?:%2e(?:\.|%2e)?|\.%2e)(?=[/?#]|$)/i;
var validateRequestTarget = (target) => {
  const query = target.indexOf("?");
  const backslash = target.indexOf("\\");
  if (backslash !== -1 && (query === -1 || backslash < query)) throw new RequestError("Backslash in request path");
  const path = query === -1 ? target : target.slice(0, query);
  if (path.includes("%") && reEncodedDotSegment.test(path)) throw new RequestError("Encoded dot segment in request path");
};
var buildUrl = (scheme, host, incomingUrl) => {
  const url = `${scheme}://${host}${incomingUrl}`;
  if (!reValidHost.test(host)) {
    validateRequestTarget(incomingUrl);
    const urlObj = new URL(url);
    if (urlObj.hostname !== (host.includes(":") ? host.replace(/:\d+$/, "") : host).toLowerCase()) throw new RequestError("Invalid host header");
    return urlObj.href;
  } else if (incomingUrl.length === 0) return url + "/";
  else {
    if (incomingUrl.charCodeAt(0) !== 47) throw new RequestError("Invalid URL");
    if (!reValidRequestUrl.test(incomingUrl) || reDotSegment.test(incomingUrl)) {
      validateRequestTarget(incomingUrl);
      return new URL(url).href;
    }
    return url;
  }
};
var toRequestError = (e) => {
  if (e instanceof RequestError) return e;
  return new RequestError(e.message, { cause: e });
};
var GlobalRequest = global.Request;
var Request$1 = class Request$12 extends GlobalRequest {
  static [Symbol.hasInstance](instance) {
    if (this === Request$12) return instance instanceof GlobalRequest || Function.prototype[Symbol.hasInstance].call(this, instance);
    return Function.prototype[Symbol.hasInstance].call(this, instance);
  }
  constructor(input, options) {
    if (typeof input === "object" && getRequestCache in input) {
      const hasReplacementBody = options !== void 0 && "body" in options && options.body != null;
      if (input[bodyConsumedDirectlyKey] && !hasReplacementBody) throw new TypeError("Cannot construct a Request with a Request object that has already been used.");
      input = input[getRequestCache]();
    }
    if (typeof options?.body?.getReader !== "undefined") options.duplex ??= "half";
    super(input, options);
  }
};
var wrapBodyStream = /* @__PURE__ */ Symbol("wrapBodyStream");
var byteExactEncodings = /* @__PURE__ */ new Set([
  "latin1",
  "binary",
  "hex",
  "base64",
  "base64url"
]);
var isByteExactEncoding = (encoding) => encoding === null || byteExactEncodings.has(encoding);
var bodyBufferedBeforeDisconnectKey = /* @__PURE__ */ Symbol("bodyBufferedBeforeDisconnect");
var bodyBufferedLengthBeforeDisconnectKey = /* @__PURE__ */ Symbol("bodyBufferedLengthBeforeDisconnect");
var toBufferChunk = (chunk, encoding) => Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding ?? "utf8");
var isRecoverableDisconnectedIncoming = (incoming) => !(incoming instanceof Http2ServerRequest) && !!incoming.complete && !!incoming.readableAborted && typeof incoming.read === "function" && isByteExactEncoding(incoming.readableEncoding);
var recordBodyBufferedBeforeDisconnect = (incoming) => {
  if (incoming.readableDidRead || !isRecoverableDisconnectedIncoming(incoming)) return;
  const incomingWithRecovery = incoming;
  incomingWithRecovery[bodyBufferedLengthBeforeDisconnectKey] ??= incoming.readableLength;
};
var readBodyBufferedBeforeDisconnect = (incoming, chunks) => {
  if (incoming.readableDidRead && !chunks || !isRecoverableDisconnectedIncoming(incoming)) return;
  const incomingWithRecovery = incoming;
  if (incomingWithRecovery[bodyBufferedBeforeDisconnectKey] !== void 0) return incomingWithRecovery[bodyBufferedBeforeDisconnectKey];
  let result;
  const errored = incoming.errored;
  if (errored && errored.code !== "ECONNRESET") result = errored;
  else if (incomingWithRecovery[bodyBufferedLengthBeforeDisconnectKey] !== void 0 && incoming.readableLength !== incomingWithRecovery[bodyBufferedLengthBeforeDisconnectKey]) result = newBodyUnusableError();
  else {
    const bodyChunks = chunks ?? [];
    let chunk;
    while ((chunk = incoming.read()) !== null) bodyChunks.push(toBufferChunk(chunk, incoming.readableEncoding));
    const buffer = bodyChunks.length === 1 ? bodyChunks[0] : Buffer.concat(bodyChunks);
    result = buffer;
    const contentLength = incoming.headers["content-length"];
    if (typeof contentLength === "string" && /^\d+$/.test(contentLength)) {
      const expectedLength = Number(contentLength);
      if (Number.isSafeInteger(expectedLength) && buffer.length !== expectedLength) result = newBodyUnusableError();
    }
  }
  incomingWithRecovery[bodyBufferedBeforeDisconnectKey] = result;
  return result;
};
var enqueueBufferedBody = (controller, buffered) => {
  if (buffered instanceof Error) {
    controller.error(buffered);
    return;
  }
  if (buffered.length > 0) controller.enqueue(buffered);
  controller.close();
};
var newRequestFromIncoming = (method, url, headers, incoming, abortController) => {
  const init = {
    method,
    headers,
    signal: abortController.signal
  };
  if (method === "TRACE") {
    init.method = "GET";
    const req = new Request$1(url, init);
    Object.defineProperty(req, "method", { get() {
      return "TRACE";
    } });
    return req;
  }
  if (!(method === "GET" || method === "HEAD")) {
    if ("rawBody" in incoming && incoming.rawBody instanceof Buffer) init.body = new ReadableStream({ start(controller) {
      controller.enqueue(incoming.rawBody);
      controller.close();
    } });
    else if (incoming[wrapBodyStream]) {
      let reader;
      init.body = new ReadableStream({ async pull(controller) {
        try {
          if (!reader) {
            const buffered = readBodyBufferedBeforeDisconnect(incoming);
            if (buffered !== void 0) {
              enqueueBufferedBody(controller, buffered);
              return;
            }
          }
          reader ||= Readable.toWeb(incoming).getReader();
          const { done, value } = await reader.read();
          if (done) controller.close();
          else controller.enqueue(value);
        } catch (error) {
          controller.error(error);
        }
      } });
    } else {
      const buffered = readBodyBufferedBeforeDisconnect(incoming);
      if (buffered !== void 0) init.body = new ReadableStream({ start(controller) {
        enqueueBufferedBody(controller, buffered);
      } });
      else init.body = Readable.toWeb(incoming);
    }
  }
  return new Request$1(url, init);
};
var getRequestCache = /* @__PURE__ */ Symbol("getRequestCache");
var requestCache = /* @__PURE__ */ Symbol("requestCache");
var incomingKey = /* @__PURE__ */ Symbol("incomingKey");
var urlKey = /* @__PURE__ */ Symbol("urlKey");
var methodKey = /* @__PURE__ */ Symbol("methodKey");
var headersKey = /* @__PURE__ */ Symbol("headersKey");
var abortControllerKey = /* @__PURE__ */ Symbol("abortControllerKey");
var signalControllerKey = /* @__PURE__ */ Symbol("signalControllerKey");
var getAbortController = /* @__PURE__ */ Symbol("getAbortController");
var abortRequest = /* @__PURE__ */ Symbol("abortRequest");
var bodyBufferKey = /* @__PURE__ */ Symbol("bodyBuffer");
var bodyReadPromiseKey = /* @__PURE__ */ Symbol("bodyReadPromise");
var bodyConsumedDirectlyKey = /* @__PURE__ */ Symbol("bodyConsumedDirectly");
var bodyLockReaderKey = /* @__PURE__ */ Symbol("bodyLockReader");
var abortReasonKey = /* @__PURE__ */ Symbol("abortReason");
var newBodyUnusableError = () => {
  return /* @__PURE__ */ new TypeError("Body is unusable");
};
var rejectBodyUnusable = () => {
  return Promise.reject(newBodyUnusableError());
};
var textDecoder = new TextDecoder();
var consumeBodyDirectOnce = (request) => {
  if (request[bodyConsumedDirectlyKey]) return rejectBodyUnusable();
  request[bodyConsumedDirectlyKey] = true;
};
var toArrayBuffer = (buf) => {
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
};
var contentType = (request) => {
  return (request[headersKey] ||= newHeadersFromIncoming(request[incomingKey])).get("content-type") || "";
};
var methodTokenRegExp = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;
var normalizeIncomingMethod = (method) => {
  if (typeof method !== "string" || method.length === 0) return "GET";
  switch (method) {
    case "DELETE":
    case "GET":
    case "HEAD":
    case "OPTIONS":
    case "PATCH":
    case "POST":
    case "PUT":
    case "QUERY":
      return method;
  }
  const upper = method.toUpperCase();
  switch (upper) {
    case "DELETE":
    case "GET":
    case "HEAD":
    case "OPTIONS":
    case "POST":
    case "PUT":
      return upper;
    default:
      return method;
  }
};
var validateDirectReadMethod = (method) => {
  if (!methodTokenRegExp.test(method)) return /* @__PURE__ */ new TypeError(`'${method}' is not a valid HTTP method.`);
  const normalized = method.toUpperCase();
  if (normalized === "CONNECT" || normalized === "TRACK" || normalized === "TRACE" && method !== "TRACE") return /* @__PURE__ */ new TypeError(`'${method}' HTTP method is unsupported.`);
};
var readBodyWithFastPath = (request, method, fromBuffer) => {
  if (request[bodyConsumedDirectlyKey]) return rejectBodyUnusable();
  const methodName = request.method;
  if (methodName === "GET" || methodName === "HEAD") return request[getRequestCache]()[method]();
  const methodValidationError = validateDirectReadMethod(methodName);
  if (methodValidationError) return Promise.reject(methodValidationError);
  if (request[requestCache]) {
    if (methodName !== "TRACE") return request[requestCache][method]();
  }
  const alreadyUsedError = consumeBodyDirectOnce(request);
  if (alreadyUsedError) return alreadyUsedError;
  const raw2 = readRawBodyIfAvailable(request);
  if (raw2) {
    const result = Promise.resolve(fromBuffer(raw2, request));
    request[bodyBufferKey] = void 0;
    return result;
  }
  return readBodyDirect(request).then((buf) => {
    const result = fromBuffer(buf, request);
    request[bodyBufferKey] = void 0;
    return result;
  });
};
var readRawBodyIfAvailable = (request) => {
  const incoming = request[incomingKey];
  if ("rawBody" in incoming && incoming.rawBody instanceof Buffer) return incoming.rawBody;
};
var normalizeAbortError = (request, incoming) => {
  if (incoming.errored) return incoming.errored;
  const reason = request[abortReasonKey];
  if (reason !== void 0) return reason instanceof Error ? reason : new Error(String(reason));
  return /* @__PURE__ */ new Error("Client connection prematurely closed.");
};
var readBodyDirect = (request) => {
  if (request[bodyBufferKey]) return Promise.resolve(request[bodyBufferKey]);
  if (request[bodyReadPromiseKey]) return request[bodyReadPromiseKey];
  const incoming = request[incomingKey];
  if (incoming.readableDidRead) return rejectBodyUnusable();
  const buffered = readBodyBufferedBeforeDisconnect(incoming);
  if (buffered !== void 0) {
    if (buffered instanceof Error) return Promise.reject(buffered);
    request[bodyBufferKey] = buffered;
    return Promise.resolve(buffered);
  }
  const promise = new Promise((resolve2, reject) => {
    const chunks = [];
    let settled = false;
    const finish = (callback) => {
      if (settled) return;
      settled = true;
      cleanup();
      callback();
    };
    const recoverCompleteBodyAfterDisconnect = (error) => {
      const streamError = incoming.errored ?? error;
      if (!isRecoverableDisconnectedIncoming(incoming) || streamError && streamError.code !== "ECONNRESET") return false;
      finish(() => {
        const recovered = readBodyBufferedBeforeDisconnect(incoming, chunks);
        if (recovered instanceof Error) reject(recovered);
        else if (recovered === void 0) reject(error ?? normalizeAbortError(request, incoming));
        else {
          request[bodyBufferKey] = recovered;
          resolve2(recovered);
        }
      });
      return true;
    };
    const onData = (chunk) => {
      chunks.push(toBufferChunk(chunk, incoming.readableEncoding));
    };
    const onEnd = () => {
      finish(() => {
        const buffer = chunks.length === 1 ? chunks[0] : Buffer.concat(chunks);
        request[bodyBufferKey] = buffer;
        resolve2(buffer);
      });
    };
    const onError = (error) => {
      if (recoverCompleteBodyAfterDisconnect(error)) return;
      finish(() => {
        reject(error);
      });
    };
    const onClose = () => {
      if (incoming.readableEnded) {
        onEnd();
        return;
      }
      if (recoverCompleteBodyAfterDisconnect()) return;
      finish(() => {
        reject(normalizeAbortError(request, incoming));
      });
    };
    const cleanup = () => {
      incoming.off("data", onData);
      incoming.off("end", onEnd);
      incoming.off("error", onError);
      incoming.off("close", onClose);
      request[bodyReadPromiseKey] = void 0;
    };
    incoming.on("data", onData);
    incoming.on("end", onEnd);
    incoming.on("error", onError);
    incoming.on("close", onClose);
    queueMicrotask(() => {
      if (settled) return;
      if (incoming.readableEnded) onEnd();
      else if (incoming.errored) onError(incoming.errored);
      else if (incoming.destroyed) onClose();
    });
  });
  request[bodyReadPromiseKey] = promise;
  return promise;
};
var requestPrototype = {
  get method() {
    return this[methodKey];
  },
  get url() {
    return this[urlKey];
  },
  get headers() {
    return this[headersKey] ||= newHeadersFromIncoming(this[incomingKey]);
  },
  [abortRequest](reason) {
    if (this[abortReasonKey] === void 0) this[abortReasonKey] = reason;
    for (const key of [abortControllerKey, signalControllerKey]) {
      const abortController = this[key];
      if (abortController && !abortController.signal.aborted) abortController.abort(reason);
    }
  },
  [getAbortController]() {
    this[abortControllerKey] ||= new AbortController();
    if (this[abortReasonKey] !== void 0 && !this[abortControllerKey].signal.aborted) this[abortControllerKey].abort(this[abortReasonKey]);
    return this[abortControllerKey];
  },
  [getRequestCache]() {
    const abortController = this[getAbortController]();
    if (this[requestCache]) return this[requestCache];
    const method = this.method;
    if (this[bodyConsumedDirectlyKey] && !(method === "GET" || method === "HEAD")) {
      this[bodyBufferKey] = void 0;
      const init = {
        method: method === "TRACE" ? "GET" : method,
        headers: this.headers,
        signal: abortController.signal
      };
      if (method !== "TRACE") {
        init.body = new ReadableStream({ start(c) {
          c.close();
        } });
        init.duplex = "half";
      }
      const req = new Request$1(this[urlKey], init);
      if (method === "TRACE") Object.defineProperty(req, "method", { get() {
        return "TRACE";
      } });
      return this[requestCache] = req;
    }
    return this[requestCache] = newRequestFromIncoming(this.method, this[urlKey], this.headers, this[incomingKey], abortController);
  },
  get body() {
    if (!this[bodyConsumedDirectlyKey]) return this[getRequestCache]().body;
    const request = this[getRequestCache]();
    if (!this[bodyLockReaderKey] && request.body) this[bodyLockReaderKey] = request.body.getReader();
    return request.body;
  },
  get bodyUsed() {
    if (this[bodyConsumedDirectlyKey]) return true;
    if (this[requestCache]) return this[requestCache].bodyUsed;
    return false;
  }
};
Object.defineProperty(requestPrototype, "signal", { get() {
  const abortController = this[signalControllerKey] ||= new AbortController();
  if (this[abortReasonKey] !== void 0 && !abortController.signal.aborted) abortController.abort(this[abortReasonKey]);
  return abortController.signal;
} });
[
  "cache",
  "credentials",
  "destination",
  "duplex",
  "integrity",
  "mode",
  "redirect",
  "referrer",
  "referrerPolicy",
  "keepalive"
].forEach((k) => {
  Object.defineProperty(requestPrototype, k, { get() {
    return this[getRequestCache]()[k];
  } });
});
["clone", "formData"].forEach((k) => {
  Object.defineProperty(requestPrototype, k, { value: function() {
    if (this[bodyConsumedDirectlyKey]) {
      if (k === "clone") throw newBodyUnusableError();
      return rejectBodyUnusable();
    }
    return this[getRequestCache]()[k]();
  } });
});
Object.defineProperty(requestPrototype, "text", { value: function() {
  return readBodyWithFastPath(this, "text", (buf) => textDecoder.decode(buf));
} });
Object.defineProperty(requestPrototype, "arrayBuffer", { value: function() {
  return readBodyWithFastPath(this, "arrayBuffer", (buf) => toArrayBuffer(buf));
} });
Object.defineProperty(requestPrototype, "blob", { value: function() {
  return readBodyWithFastPath(this, "blob", (buf, request) => {
    const type = contentType(request);
    return new Response(buf, type ? { headers: { "content-type": type } } : void 0).blob();
  });
} });
Object.defineProperty(requestPrototype, "bytes", { value: function() {
  return this.arrayBuffer().then((buf) => new Uint8Array(buf));
} });
Object.defineProperty(requestPrototype, "json", { value: function() {
  if (this[bodyConsumedDirectlyKey]) return rejectBodyUnusable();
  return this.text().then(JSON.parse);
} });
Object.defineProperty(requestPrototype, /* @__PURE__ */ Symbol.for("nodejs.util.inspect.custom"), { value: function(depth, options, inspectFn) {
  return `Request (lightweight) ${inspectFn({
    method: this.method,
    url: this.url,
    headers: this.headers,
    nativeRequest: this[requestCache]
  }, {
    ...options,
    depth: depth == null ? null : depth - 1
  })}`;
} });
Object.setPrototypeOf(requestPrototype, Request$1.prototype);
var newRequest = (incoming, defaultHostname) => {
  const req = Object.create(requestPrototype);
  req[incomingKey] = incoming;
  req[methodKey] = normalizeIncomingMethod(incoming.method);
  const incomingUrl = incoming.url || "";
  if (incomingUrl[0] !== "/" && (incomingUrl.startsWith("http://") || incomingUrl.startsWith("https://"))) {
    if (incoming instanceof Http2ServerRequest) throw new RequestError("Absolute URL for :path is not allowed in HTTP/2");
    try {
      validateRequestTarget(incomingUrl);
      const url = new URL(incomingUrl);
      req[urlKey] = url.href;
    } catch (e) {
      throw new RequestError("Invalid absolute URL", { cause: e });
    }
    return req;
  }
  const host = (incoming instanceof Http2ServerRequest ? incoming.authority : incoming.headers.host) || defaultHostname;
  if (!host) throw new RequestError("Missing host header");
  let scheme;
  if (incoming instanceof Http2ServerRequest) {
    scheme = incoming.scheme;
    if (!(scheme === "http" || scheme === "https")) throw new RequestError("Unsupported scheme");
  } else scheme = incoming.socket && incoming.socket.encrypted ? "https" : "http";
  try {
    req[urlKey] = buildUrl(scheme, host, incomingUrl);
  } catch (e) {
    if (e instanceof RequestError) throw e;
    else throw new RequestError("Invalid URL", { cause: e });
  }
  return req;
};
var defaultContentType = "text/plain; charset=UTF-8";
var responseCache = /* @__PURE__ */ Symbol("responseCache");
var getResponseCache = /* @__PURE__ */ Symbol("getResponseCache");
var cacheKey = /* @__PURE__ */ Symbol("cache");
var GlobalResponse = global.Response;
var Response$1 = class Response$12 {
  #body;
  #init;
  static [Symbol.hasInstance](instance) {
    if (this === Response$12) return instance instanceof GlobalResponse || Function.prototype[Symbol.hasInstance].call(this, instance);
    return Function.prototype[Symbol.hasInstance].call(this, instance);
  }
  [getResponseCache]() {
    const cache = this[cacheKey];
    const liveHeaders = cache && cache[2] instanceof Headers ? cache[2] : void 0;
    delete this[cacheKey];
    return this[responseCache] ||= new GlobalResponse(this.#body, liveHeaders ? {
      status: this.#init?.status,
      statusText: this.#init?.statusText,
      headers: liveHeaders
    } : this.#init);
  }
  constructor(body, init) {
    let headers;
    this.#body = body;
    if (init instanceof GlobalResponse) {
      const cachedGlobalResponse = init[responseCache];
      if (cachedGlobalResponse) {
        this.#init = cachedGlobalResponse;
        this[getResponseCache]();
        return;
      }
      this.#init = #init in init ? init.#init : init;
      headers = new Headers(init.headers);
    } else this.#init = init;
    if (body == null || typeof body === "string" || typeof body?.getReader !== "undefined" || body instanceof Blob && !body.type || body instanceof Uint8Array) this[cacheKey] = [
      init?.status || 200,
      body ?? null,
      headers || init?.headers
    ];
  }
  get headers() {
    const cache = this[cacheKey];
    if (cache) {
      if (!(cache[2] instanceof Headers)) cache[2] = new Headers(cache[2] || (cache[1] === null ? void 0 : { "content-type": "text/plain; charset=UTF-8" }));
      return cache[2];
    }
    return this[getResponseCache]().headers;
  }
  get status() {
    return this[cacheKey]?.[0] ?? this[getResponseCache]().status;
  }
  get ok() {
    const status = this.status;
    return status >= 200 && status < 300;
  }
};
[
  "body",
  "bodyUsed",
  "redirected",
  "statusText",
  "trailers",
  "type",
  "url"
].forEach((k) => {
  Object.defineProperty(Response$1.prototype, k, { get() {
    return this[getResponseCache]()[k];
  } });
});
[
  "arrayBuffer",
  "blob",
  "bytes",
  "clone",
  "formData",
  "json",
  "text"
].forEach((k) => {
  Object.defineProperty(Response$1.prototype, k, { value: function() {
    return this[getResponseCache]()[k]();
  } });
});
Object.defineProperty(Response$1.prototype, /* @__PURE__ */ Symbol.for("nodejs.util.inspect.custom"), { value: function(depth, options, inspectFn) {
  return `Response (lightweight) ${inspectFn({
    status: this.status,
    headers: this.headers,
    ok: this.ok,
    nativeResponse: this[responseCache]
  }, {
    ...options,
    depth: depth == null ? null : depth - 1
  })}`;
} });
Object.setPrototypeOf(Response$1, GlobalResponse);
Object.setPrototypeOf(Response$1.prototype, GlobalResponse.prototype);
var validRedirectUrl = /^https?:\/\/[!#-;=?-[\]_a-z~A-Z]+$/;
var parseRedirectUrl = (url) => {
  if (url instanceof URL) return url.href;
  if (validRedirectUrl.test(url)) return url;
  return new URL(url).href;
};
var validRedirectStatuses = /* @__PURE__ */ new Set([
  301,
  302,
  303,
  307,
  308
]);
Object.defineProperty(Response$1, "redirect", {
  value: function redirect(url, status = 302) {
    if (!validRedirectStatuses.has(status)) throw new RangeError("Invalid status code");
    return new Response$1(null, {
      status,
      headers: { location: parseRedirectUrl(url) }
    });
  },
  writable: true,
  configurable: true
});
Object.defineProperty(Response$1, "json", {
  value: function json(data, init) {
    const body = JSON.stringify(data);
    if (body === void 0) throw new TypeError("The data is not JSON serializable");
    const initHeaders = init?.headers;
    let headers;
    if (initHeaders) {
      headers = new Headers(initHeaders);
      if (!headers.has("content-type")) headers.set("content-type", "application/json");
    } else headers = { "content-type": "application/json" };
    return new Response$1(body, {
      status: init?.status ?? 200,
      statusText: init?.statusText,
      headers
    });
  },
  writable: true,
  configurable: true
});
async function readWithoutBlocking(readPromise) {
  return Promise.race([readPromise, Promise.resolve().then(() => Promise.resolve(void 0))]);
}
function writeFromReadableStreamDefaultReader(reader, writable, currentReadPromise) {
  const cancel = (error) => {
    reader.cancel(error).catch(() => {
    });
  };
  const stream2 = writable.stream;
  if (writable.destroyed || stream2?.closed || stream2?.destroyed) {
    cancel();
    return reader.closed;
  }
  writable.on("close", cancel);
  writable.on("error", cancel);
  (currentReadPromise ?? reader.read()).then(flow, handleStreamError);
  return reader.closed.finally(() => {
    writable.off("close", cancel);
    writable.off("error", cancel);
  });
  function handleStreamError(error) {
    if (error) writable.destroy(error);
  }
  function onDrain() {
    reader.read().then(flow, handleStreamError);
  }
  function flow({ done, value }) {
    try {
      if (done) writable.end();
      else if (!writable.write(value)) writable.once("drain", onDrain);
      else reader.read().then(flow, handleStreamError);
    } catch (e) {
      handleStreamError(e);
    }
  }
}
function writeFromReadableStream(stream2, writable) {
  if (stream2.locked) throw new TypeError("ReadableStream is locked.");
  else if (writable.destroyed) {
    stream2.cancel().catch(() => {
    });
    return;
  }
  return writeFromReadableStreamDefaultReader(stream2.getReader(), writable);
}
var buildOutgoingHttpHeaders = (headers, defaultContentType2) => {
  const res = {};
  if (!(headers instanceof Headers)) headers = new Headers(headers ?? void 0);
  if (headers.has("set-cookie")) {
    const cookies = [];
    for (const [k, v] of headers) if (k === "set-cookie") cookies.push(v);
    else res[k] = v;
    if (cookies.length > 0) res["set-cookie"] = cookies;
  } else for (const [k, v] of headers) res[k] = v;
  if (defaultContentType2) res["content-type"] ??= defaultContentType2;
  return res;
};
var outgoingEnded = /* @__PURE__ */ Symbol("outgoingEnded");
var incomingDraining = /* @__PURE__ */ Symbol("incomingDraining");
var DRAIN_TIMEOUT_MS = 500;
var MAX_DRAIN_BYTES = 67108864;
var drainIncoming = (incoming) => {
  const incomingWithDrainState = incoming;
  if (incoming.destroyed || incomingWithDrainState[incomingDraining]) return;
  incomingWithDrainState[incomingDraining] = true;
  if (incoming instanceof Http2ServerRequest) {
    try {
      incoming.stream?.close?.(constants.NGHTTP2_NO_ERROR);
    } catch {
    }
    return;
  }
  let bytesRead = 0;
  const cleanup = () => {
    clearTimeout(timer);
    incoming.off("data", onData);
    incoming.off("end", cleanup);
    incoming.off("error", cleanup);
  };
  const forceClose = () => {
    cleanup();
    const socket = incoming.socket;
    if (socket && !socket.destroyed) {
      if (typeof socket.destroySoon === "function") socket.destroySoon();
      else if (typeof socket.destroy === "function") socket.destroy();
    }
  };
  const timer = setTimeout(forceClose, DRAIN_TIMEOUT_MS);
  timer.unref?.();
  const onData = (chunk) => {
    bytesRead += chunk.length;
    if (bytesRead > MAX_DRAIN_BYTES) forceClose();
  };
  incoming.on("data", onData);
  incoming.on("end", cleanup);
  incoming.on("error", cleanup);
  incoming.resume();
};
var makeCloseHandler = (req, incoming, outgoing, needsBodyCleanup) => () => {
  if (incoming.errored) {
    recordBodyBufferedBeforeDisconnect(incoming);
    req[abortRequest](incoming.errored.toString());
  } else if (!outgoing.writableFinished || incoming instanceof Http2ServerRequest && incoming.aborted) {
    recordBodyBufferedBeforeDisconnect(incoming);
    req[abortRequest]("Client connection prematurely closed.");
  }
  if (needsBodyCleanup && !incoming.readableEnded) setTimeout(() => {
    if (!incoming.readableEnded) setTimeout(() => {
      drainIncoming(incoming);
    });
  });
};
var isImmediateCacheableResponse = (res) => {
  if (!(cacheKey in res)) return false;
  const body = res[cacheKey][1];
  return body === null || typeof body === "string" || body instanceof Uint8Array;
};
var handleRequestError = () => new Response(null, { status: 400 });
var handleFetchError = (e) => new Response(null, { status: e instanceof Error && (e.name === "TimeoutError" || e.constructor.name === "TimeoutError") ? 504 : 500 });
var handleResponseError = (e, outgoing) => {
  const err = e instanceof Error ? e : new Error("unknown error", { cause: e });
  if (err.code === "ERR_STREAM_PREMATURE_CLOSE") console.info("The user aborted a request.");
  else {
    console.error(e);
    if (!outgoing.headersSent) {
      if (outgoing instanceof ServerResponse) outgoing._contentLength = null;
      outgoing.writeHead(500, { "Content-Type": "text/plain" });
      outgoing.end("Internal Server Error");
    }
    outgoing.destroy(err);
  }
};
var flushHeaders = (outgoing) => {
  if ("flushHeaders" in outgoing && outgoing.writable) outgoing.flushHeaders();
};
var trySetContentLength = (outgoing, status, length) => {
  const http1 = outgoing;
  if (http1._contentLength === null && http1._hasBody && http1.useChunkedEncodingByDefault && !http1._removedContLen && status >= 200 && status !== 204 && status !== 304 && !outgoing.hasHeader("content-length") && !outgoing.hasHeader("transfer-encoding") && !outgoing.hasHeader("trailer")) {
    http1._contentLength = length;
    return true;
  }
  return false;
};
var writeDefaultHeaders = (outgoing, status, length) => {
  if (trySetContentLength(outgoing, status, length)) outgoing.writeHead(status, { "Content-Type": defaultContentType });
  else outgoing.writeHead(status, {
    "Content-Type": defaultContentType,
    "Content-Length": length
  });
};
var responseViaCache = async (res, outgoing) => {
  let [status, body, header] = res[cacheKey];
  if (!header) {
    if (body === null) {
      outgoing.writeHead(status);
      outgoing.end();
    } else if (typeof body === "string") {
      writeDefaultHeaders(outgoing, status, Buffer.byteLength(body));
      outgoing.end(body);
    } else if (body instanceof Uint8Array) {
      writeDefaultHeaders(outgoing, status, body.byteLength);
      outgoing.end(body);
    } else if (body instanceof Blob) {
      writeDefaultHeaders(outgoing, status, body.size);
      outgoing.end(new Uint8Array(await body.arrayBuffer()));
    } else {
      outgoing.writeHead(status, { "Content-Type": defaultContentType });
      flushHeaders(outgoing);
      await writeFromReadableStream(body, outgoing)?.catch((e) => handleResponseError(e, outgoing));
    }
    outgoing[outgoingEnded]?.();
    return;
  }
  let hasContentLength = false;
  let plainHeaders = false;
  let canAutoLength = true;
  if (header instanceof Headers) {
    hasContentLength = header.has("content-length");
    header = buildOutgoingHttpHeaders(header, body === null ? void 0 : defaultContentType);
  } else if (Array.isArray(header)) {
    const headerObj = new Headers(header);
    hasContentLength = headerObj.has("content-length");
    header = buildOutgoingHttpHeaders(headerObj, body === null ? void 0 : defaultContentType);
  } else {
    plainHeaders = true;
    for (const key in header) {
      if (key.length === 14 && key.toLowerCase() === "content-length") {
        hasContentLength = true;
        break;
      }
      if (key.length === 17 && key.toLowerCase() === "transfer-encoding" || key.length === 7 && key.toLowerCase() === "trailer") canAutoLength = false;
    }
  }
  if (!hasContentLength) {
    let length;
    if (typeof body === "string") length = Buffer.byteLength(body);
    else if (body instanceof Uint8Array) length = body.byteLength;
    else if (body instanceof Blob) length = body.size;
    if (length !== void 0 && (!plainHeaders || !canAutoLength || !trySetContentLength(outgoing, status, length))) {
      if (plainHeaders) header = { ...header };
      header["Content-Length"] = length;
    }
  }
  outgoing.writeHead(status, header);
  if (body == null) outgoing.end();
  else if (typeof body === "string" || body instanceof Uint8Array) outgoing.end(body);
  else if (body instanceof Blob) outgoing.end(new Uint8Array(await body.arrayBuffer()));
  else {
    flushHeaders(outgoing);
    await writeFromReadableStream(body, outgoing)?.catch((e) => handleResponseError(e, outgoing));
  }
  outgoing[outgoingEnded]?.();
};
var isPromise = (res) => typeof res.then === "function";
var responseViaResponseObject = async (res, outgoing, options = {}) => {
  if (isPromise(res)) {
    if (options.errorHandler) try {
      res = await res;
    } catch (err) {
      const errRes = await options.errorHandler(err);
      if (!errRes) return;
      res = errRes;
    }
    else res = await res.catch(handleFetchError);
  }
  if (cacheKey in res) return responseViaCache(res, outgoing);
  const resHeaderRecord = buildOutgoingHttpHeaders(res.headers, res.body === null ? void 0 : defaultContentType);
  if (res.body) {
    const reader = res.body.getReader();
    const values = [];
    let done = false;
    let currentReadPromise = void 0;
    if (resHeaderRecord["transfer-encoding"] !== "chunked") {
      let maxReadCount = 2;
      for (let i = 0; i < maxReadCount; i++) {
        currentReadPromise ||= reader.read();
        const chunk = await readWithoutBlocking(currentReadPromise);
        if (!chunk) {
          if (i === 1) {
            await new Promise((resolve2) => setTimeout(resolve2));
            maxReadCount = 3;
            continue;
          }
          break;
        }
        currentReadPromise = void 0;
        if (chunk.value) values.push(chunk.value);
        if (chunk.done) {
          done = true;
          break;
        }
      }
      if (done && !("content-length" in resHeaderRecord)) resHeaderRecord["content-length"] = values.reduce((acc, value) => acc + value.length, 0);
    }
    outgoing.writeHead(res.status, resHeaderRecord);
    values.forEach((value) => {
      outgoing.write(value);
    });
    if (done) outgoing.end();
    else {
      if (values.length === 0) flushHeaders(outgoing);
      await writeFromReadableStreamDefaultReader(reader, outgoing, currentReadPromise);
    }
  } else if (resHeaderRecord["x-hono-already-sent"]) {
  } else {
    outgoing.writeHead(res.status, resHeaderRecord);
    outgoing.end();
  }
  outgoing[outgoingEnded]?.();
};
var getRequestListener = (fetchCallback, options = {}) => {
  const autoCleanupIncoming = options.autoCleanupIncoming ?? true;
  if (options.overrideGlobalObjects !== false && global.Request !== Request$1) {
    Object.defineProperty(global, "Request", { value: Request$1 });
    Object.defineProperty(global, "Response", { value: Response$1 });
  }
  return async (incoming, outgoing) => {
    let res, req;
    let needsBodyCleanup = false;
    let closeHandlerAttached = false;
    const ensureCloseHandler = () => {
      if (!req || closeHandlerAttached) return;
      closeHandlerAttached = true;
      outgoing.on("close", makeCloseHandler(req, incoming, outgoing, needsBodyCleanup));
    };
    try {
      req = newRequest(incoming, options.hostname);
      needsBodyCleanup = autoCleanupIncoming && !(incoming.method === "GET" || incoming.method === "HEAD");
      if (needsBodyCleanup) {
        incoming[wrapBodyStream] = true;
        if (incoming instanceof Http2ServerRequest) outgoing[outgoingEnded] = () => {
          if (!incoming.readableEnded) setTimeout(() => {
            if (!incoming.readableEnded) setTimeout(() => {
              incoming.destroy();
              outgoing.destroy();
            });
          });
        };
      }
      res = fetchCallback(req, {
        incoming,
        outgoing
      });
      if (!isPromise(res) && isImmediateCacheableResponse(res)) {
        if (needsBodyCleanup && !incoming.readableEnded) outgoing.once("finish", () => {
          if (!incoming.readableEnded) drainIncoming(incoming);
        });
        return await responseViaCache(res, outgoing);
      }
      ensureCloseHandler();
    } catch (e) {
      if (!res) {
        if (options.errorHandler) {
          ensureCloseHandler();
          res = await options.errorHandler(req ? e : toRequestError(e));
          if (!res) return;
        } else if (!req) res = handleRequestError();
        else res = handleFetchError(e);
      } else return handleResponseError(e, outgoing);
    }
    try {
      return await responseViaResponseObject(res, outgoing, options);
    } catch (e) {
      return handleResponseError(e, outgoing);
    }
  };
};
var CloseEvent = globalThis.CloseEvent ?? class extends Event {
  #eventInitDict;
  constructor(type, eventInitDict = {}) {
    super(type, eventInitDict);
    this.#eventInitDict = eventInitDict;
  }
  get wasClean() {
    return this.#eventInitDict.wasClean ?? false;
  }
  get code() {
    return this.#eventInitDict.code ?? 0;
  }
  get reason() {
    return this.#eventInitDict.reason ?? "";
  }
};
var ErrorEvent = globalThis.ErrorEvent ?? class extends Event {
  #eventInitDict;
  constructor(type, eventInitDict = {}) {
    super(type, eventInitDict);
    this.#eventInitDict = eventInitDict;
  }
  get message() {
    return this.#eventInitDict.message ?? "";
  }
  get filename() {
    return this.#eventInitDict.filename ?? "";
  }
  get lineno() {
    return this.#eventInitDict.lineno ?? 0;
  }
  get colno() {
    return this.#eventInitDict.colno ?? 0;
  }
  get error() {
    return this.#eventInitDict.error ?? null;
  }
};
var generateConnectionSymbol = () => /* @__PURE__ */ Symbol("connection");
var CONNECTION_SYMBOL_KEY = /* @__PURE__ */ Symbol("CONNECTION_SYMBOL_KEY");
var WAIT_FOR_WEBSOCKET_SYMBOL = /* @__PURE__ */ Symbol("WAIT_FOR_WEBSOCKET_SYMBOL");
var responseHeadersToSkip = /* @__PURE__ */ new Set([
  "connection",
  "content-length",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "sec-websocket-accept",
  "sec-websocket-extensions",
  "sec-websocket-protocol"
]);
var appendResponseHeaders = (headers, responseHeaders) => {
  if (!responseHeaders) return;
  responseHeaders.forEach((value, key) => {
    if (responseHeadersToSkip.has(key.toLowerCase())) return;
    headers.push(`${key}: ${value}`);
  });
};
var rejectUpgradeRequest = (socket, status, responseHeaders) => {
  if (socket.destroyed) return;
  const responseLines = ["Connection: close", "Content-Length: 0"];
  appendResponseHeaders(responseLines, responseHeaders);
  socket.end(`HTTP/1.1 ${status.toString()} ${STATUS_CODES[status] ?? ""}\r
${responseLines.join("\r\n")}\r
\r
`, () => socket.destroy());
};
var createUpgradeRequest = (request, signal) => {
  const protocol = request.socket.encrypted ? "https" : "http";
  const incomingUrl = request.url ?? "/";
  let url;
  try {
    if (incomingUrl[0] !== "/" && (incomingUrl.startsWith("http://") || incomingUrl.startsWith("https://"))) {
      validateRequestTarget(incomingUrl);
      url = new URL(incomingUrl).href;
    } else url = buildUrl(protocol, request.headers.host ?? "localhost", incomingUrl);
  } catch (e) {
    throw e instanceof RequestError ? e : new RequestError("Invalid URL", { cause: e });
  }
  const headers = newHeadersFromIncoming(request);
  return new Request(url, {
    headers,
    signal
  });
};
var setupWebSocket = (options) => {
  const { server, fetchCallback, wss } = options;
  const waiterMap = /* @__PURE__ */ new Map();
  wss.on("connection", (ws, request) => {
    const waiter = waiterMap.get(request);
    if (waiter) {
      waiter.resolve(ws);
      waiterMap.delete(request);
    }
  });
  const rejectWaiter = (request) => {
    const waiter = waiterMap.get(request);
    if (waiter) {
      waiterMap.delete(request);
      waiter.reject(/* @__PURE__ */ new Error("WebSocket handshake aborted"));
    }
  };
  const waitForWebSocket = (request, connectionSymbol) => {
    return new Promise((resolve2, reject) => {
      waiterMap.set(request, {
        resolve: resolve2,
        reject,
        connectionSymbol
      });
    });
  };
  server.on("upgrade", async (request, socket, head) => {
    const ignoreSocketError = () => {
    };
    socket.on("error", ignoreSocketError);
    if (request.headers.upgrade?.toLowerCase() !== "websocket") {
      if (server.listenerCount("upgrade") === 1) rejectUpgradeRequest(socket, 400);
      return;
    }
    const abortController = new AbortController();
    let handled = false;
    const reclaimWaiterOnClose = () => {
      rejectWaiter(request);
      if (!handled) abortController.abort();
    };
    socket.once("close", reclaimWaiterOnClose);
    const env = {
      incoming: request,
      outgoing: void 0,
      wss,
      [WAIT_FOR_WEBSOCKET_SYMBOL]: waitForWebSocket
    };
    let status = 400;
    let responseHeaders;
    try {
      const response = await fetchCallback(createUpgradeRequest(request, abortController.signal), env);
      if (response instanceof Response) {
        status = response.status;
        responseHeaders = response.headers;
        response.body?.cancel().catch(() => {
        });
      }
    } catch (error) {
      if (server.listenerCount("upgrade") === 1) rejectUpgradeRequest(socket, error instanceof RequestError ? 400 : 500);
      return;
    } finally {
      handled = true;
    }
    if (socket.destroyed) {
      rejectWaiter(request);
      return;
    }
    const waiter = waiterMap.get(request);
    if (!waiter || waiter.connectionSymbol !== env[CONNECTION_SYMBOL_KEY]) {
      rejectWaiter(request);
      if (server.listenerCount("upgrade") === 1) rejectUpgradeRequest(socket, status, responseHeaders);
      return;
    }
    const addResponseHeaders = (headers) => {
      appendResponseHeaders(headers, responseHeaders);
    };
    wss.on("headers", addResponseHeaders);
    try {
      wss.handleUpgrade(request, socket, head, (ws) => {
        socket.off("close", reclaimWaiterOnClose);
        socket.off("error", ignoreSocketError);
        wss.emit("connection", ws, request);
      });
    } finally {
      wss.off("headers", addResponseHeaders);
    }
  });
  server.on("close", () => {
    wss.close();
  });
};
var upgradeWebSocket = defineWebSocketHelper(async (c, events, options) => {
  if (c.req.header("upgrade")?.toLowerCase() !== "websocket") return;
  const env = c.env;
  const waitForWebSocket = env[WAIT_FOR_WEBSOCKET_SYMBOL];
  if (!waitForWebSocket || !env.incoming) return new Response(null, { status: 500 });
  const connectionSymbol = generateConnectionSymbol();
  env[CONNECTION_SYMBOL_KEY] = connectionSymbol;
  (async () => {
    let ws;
    try {
      ws = await waitForWebSocket(env.incoming, connectionSymbol);
    } catch {
      return;
    }
    const messagesReceivedInStarting = [];
    const bufferMessage = (data, isBinary) => {
      messagesReceivedInStarting.push([data, isBinary]);
    };
    ws.on("message", bufferMessage);
    const ctx = {
      binaryType: "arraybuffer",
      close(code, reason) {
        ws.close(code, reason);
      },
      protocol: ws.protocol,
      raw: ws,
      get readyState() {
        return ws.readyState;
      },
      send(source, opts) {
        ws.send(source, { compress: opts?.compress });
      },
      url: new URL(c.req.url)
    };
    try {
      events?.onOpen?.(new Event("open"), ctx);
    } catch (e) {
      (options?.onError ?? console.error)(e);
    }
    const handleMessage = (data, isBinary) => {
      const datas = Array.isArray(data) ? data : [data];
      for (const data2 of datas) try {
        events?.onMessage?.(new MessageEvent("message", { data: isBinary ? data2 instanceof ArrayBuffer ? data2 : data2.buffer.slice(data2.byteOffset, data2.byteOffset + data2.byteLength) : typeof data2 === "string" ? data2 : Buffer.from(data2).toString("utf-8") }), ctx);
      } catch (e) {
        (options?.onError ?? console.error)(e);
      }
    };
    ws.off("message", bufferMessage);
    for (const message of messagesReceivedInStarting) handleMessage(...message);
    ws.on("message", (data, isBinary) => {
      handleMessage(data, isBinary);
    });
    ws.on("close", (code, reason) => {
      try {
        events?.onClose?.(new CloseEvent("close", {
          code,
          reason: reason.toString()
        }), ctx);
      } catch (e) {
        (options?.onError ?? console.error)(e);
      }
    });
    ws.on("error", (error) => {
      try {
        events?.onError?.(new ErrorEvent("error", { error }), ctx);
      } catch (e) {
        (options?.onError ?? console.error)(e);
      }
    });
  })();
  return new Response();
});
var createAdaptorServer = (options) => {
  const fetchCallback = options.fetch;
  const requestListener = getRequestListener(fetchCallback, {
    hostname: options.hostname,
    overrideGlobalObjects: options.overrideGlobalObjects,
    autoCleanupIncoming: options.autoCleanupIncoming
  });
  const server = (options.createServer || createServer)(options.serverOptions || {}, requestListener);
  if (options.websocket && options.websocket.server) {
    if (options.websocket.server.options.noServer !== true) throw new Error("WebSocket server must be created with { noServer: true } option");
    setupWebSocket({
      server,
      fetchCallback,
      wss: options.websocket.server
    });
  }
  return server;
};
var serve = (options, listeningListener) => {
  const server = createAdaptorServer(options);
  server.listen(options?.port ?? 3e3, options.hostname, () => {
    const serverInfo = server.address();
    listeningListener && listeningListener(serverInfo);
  });
  return server;
};

// src/shared/errors.ts
var STATUS = {
  invalid_request: 400,
  unauthorized: 401,
  not_found: 404,
  already_answered: 409,
  not_in_trash: 409,
  location_in_use: 409,
  outside_project: 400,
  folder_missing: 404,
  file_exists: 409,
  too_large: 413,
  storage_failed: 500,
  internal: 500
};
var STORAGE_FAILED_MESSAGE = "\u30C7\u30FC\u30BF\u30D9\u30FC\u30B9\u306B\u66F8\u304D\u8FBC\u3081\u306A\u3044\u305F\u3081\u3001\u4FDD\u5B58\u306B\u5931\u6557\u3057\u307E\u3057\u305F\u3002\u518D\u8D77\u52D5\u3057\u3066\u3082\u4F55\u5EA6\u3082\u5931\u6557\u3059\u308B\u5834\u5408\u306F\u3001README.md \u3092\u53C2\u7167\u3057\u3066\u89E3\u6D88\u3057\u3066\u304F\u3060\u3055\u3044";
var AppError = class extends Error {
  code;
  constructor(code, message) {
    super(message);
    this.code = code;
  }
  get status() {
    return STATUS[this.code];
  }
};
function isStorageError(error) {
  let current = error;
  for (let depth = 0; depth < 5 && current instanceof Error; depth += 1) {
    if (current.code === "ERR_SQLITE_ERROR") return true;
    current = current.cause;
  }
  return false;
}

// src/shared/types.ts
var API_VERSION = "1.0.0";
var ITEM_VERSIONS = [1];
var MAX_VIEW_BYTES = 10 * 1024 * 1024;
var awaitsAnswer = (kind) => kind === "question" || kind === "discussion";

// node_modules/hono/dist/compose.js
var toError = (err) => err instanceof Error ? err : new Error(typeof err === "string" ? err : void 0, { cause: err });
var compose = (middleware, onError, onNotFound) => {
  return (context, next) => {
    let index2 = -1;
    return dispatch(0);
    async function dispatch(i) {
      if (i <= index2) throw new Error("next() called multiple times");
      index2 = i;
      let res;
      let isError = false;
      let handler;
      if (middleware[i]) {
        handler = middleware[i][0][0];
        context.req.routeIndex = i;
      } else handler = i === middleware.length && next || void 0;
      if (handler) try {
        res = await handler(context, () => {
          const routeIndex = context.req.routeIndex;
          return dispatch(i + 1).finally(() => context.req.routeIndex = routeIndex);
        });
      } catch (err) {
        if (onError) {
          const error = toError(err);
          context.error = error;
          res = await onError(error, context);
          isError = true;
        } else throw err;
      }
      else if (context.finalized === false && onNotFound) res = await onNotFound(context);
      if (res && (context.finalized === false || isError)) context.res = res;
      return context;
    }
  };
};

// node_modules/hono/dist/http-exception.js
var HTTPException = class extends Error {
  res;
  status;
  constructor(status = 500, options) {
    super(options?.message, { cause: options?.cause });
    this.res = options?.res;
    this.status = status;
  }
  getResponse() {
    if (this.res) return new Response(this.res.body, {
      status: this.status,
      headers: this.res.headers
    });
    return new Response(this.message, { status: this.status });
  }
};

// node_modules/hono/dist/request/constants.js
var GET_MATCH_RESULT = /* @__PURE__ */ Symbol();

// node_modules/hono/dist/utils/buffer.js
var bufferToFormData = (arrayBuffer, contentType2) => {
  return new Response(arrayBuffer, { headers: { "Content-Type": contentType2.replace(/^[^;]+/, (mediaType) => mediaType.toLowerCase()) } }).formData();
};

// node_modules/hono/dist/utils/body.js
var MAX_NESTED_OBJECTS = 1e4;
var isRawRequest = (request) => "headers" in request;
var parseBody = async (request, options = /* @__PURE__ */ Object.create(null)) => {
  const { all = false, dot = false } = options;
  const mediaType = (isRawRequest(request) ? request.headers : request.raw.headers).get("Content-Type")?.split(";")[0].trim().toLowerCase();
  if (mediaType === "multipart/form-data" || mediaType === "application/x-www-form-urlencoded") return parseFormData(request, {
    all,
    dot
  });
  return {};
};
async function parseFormData(request, options) {
  if (!isRawRequest(request) && request.bodyCache.formData) return convertFormDataToBodyData(await request.bodyCache.formData, options);
  const headers = isRawRequest(request) ? request.headers : request.raw.headers;
  const arrayBuffer = await request.arrayBuffer();
  const formDataPromise = bufferToFormData(arrayBuffer, headers.get("Content-Type") || "");
  if (!isRawRequest(request)) request.bodyCache.formData = formDataPromise;
  const formData = await formDataPromise;
  if (formData) return convertFormDataToBodyData(formData, options);
  return {};
}
function convertFormDataToBodyData(formData, options) {
  const form = /* @__PURE__ */ Object.create(null);
  const nestingState = { count: 0 };
  formData.forEach((value, key) => {
    if (!(options.all || key.endsWith("[]"))) form[key] = value;
    else handleParsingAllValues(form, key, value);
  });
  if (options.dot) Object.entries(form).forEach(([key, value]) => {
    if (key.includes(".")) {
      handleParsingNestedValues(form, key, value, nestingState);
      delete form[key];
    }
  });
  return form;
}
var handleParsingAllValues = (form, key, value) => {
  if (form[key] !== void 0) {
    if (Array.isArray(form[key])) form[key].push(value);
    else form[key] = [form[key], value];
  } else if (!key.endsWith("[]")) form[key] = value;
  else form[key] = [value];
};
var handleParsingNestedValues = (form, key, value, state) => {
  if (/(?:^|\.)(?:__proto__|constructor\.prototype)\./.test(key)) return;
  let nestedForm = form;
  const keys = key.split(".", 34);
  if (keys.length > 33) throwNestingLimitExceeded();
  keys.forEach((key2, index2) => {
    if (index2 === keys.length - 1) nestedForm[key2] = value;
    else {
      if (!nestedForm[key2] || typeof nestedForm[key2] !== "object" || Array.isArray(nestedForm[key2]) || nestedForm[key2] instanceof File) {
        if (state.count++ >= MAX_NESTED_OBJECTS) throwNestingLimitExceeded();
        nestedForm[key2] = /* @__PURE__ */ Object.create(null);
      }
      nestedForm = nestedForm[key2];
    }
  });
};
var throwNestingLimitExceeded = () => {
  throw new Error("Nesting limit exceeded");
};

// node_modules/hono/dist/utils/url.js
var splitPath = (path) => {
  const paths = path.split("/");
  if (paths[0] === "") paths.shift();
  return paths;
};
var splitRoutingPath = (routePath) => {
  const { groups, path } = extractGroupsFromPath(routePath);
  const paths = splitPath(path);
  return replaceGroupMarks(paths, groups);
};
var extractGroupsFromPath = (path) => {
  const groups = [];
  path = path.replace(/\{(?:\{[\d,]+\}|[^}])+\}/g, (match2, index2) => {
    const mark = `@${index2}`;
    groups.push([mark, match2]);
    return mark;
  });
  return {
    groups,
    path
  };
};
var replaceGroupMarks = (paths, groups) => {
  for (let i = groups.length - 1; i >= 0; i--) {
    const [mark] = groups[i];
    for (let j = paths.length - 1; j >= 0; j--) if (paths[j].includes(mark)) {
      paths[j] = paths[j].replace(mark, groups[i][1]);
      break;
    }
  }
  return paths;
};
var patternCache = {};
var getPattern = (label, next) => {
  if (label === "*") return "*";
  const match2 = label.match(/^\:([^\{\}]+)(?:\{(.+)\})?$/);
  if (match2) {
    const cacheKey2 = `${label}#${next}`;
    if (!patternCache[cacheKey2]) {
      if (match2[2]) patternCache[cacheKey2] = next === "" ? [
        cacheKey2,
        match2[1],
        new RegExp(`^(?:${match2[2]})(?=/$)`)
      ] : next && next[0] !== ":" && next[0] !== "*" ? [
        cacheKey2,
        match2[1],
        new RegExp(`^(?:${match2[2]})(?=/${next})`)
      ] : [
        label,
        match2[1],
        new RegExp(`^(?:${match2[2]})$`)
      ];
      else patternCache[cacheKey2] = [
        label,
        match2[1],
        true
      ];
    }
    return patternCache[cacheKey2];
  }
  return null;
};
var tryDecode = (str, decoder) => {
  try {
    return decoder(str);
  } catch {
    return str.replace(/(?:%[0-9A-Fa-f]{2})+/g, (match2) => {
      try {
        return decoder(match2);
      } catch {
        return match2;
      }
    });
  }
};
var decodeURIWithPreservedPercent = (value) => decodeURI(value.includes("%25") ? value.replace(/%25/g, "%2525") : value);
var getPath = (request) => {
  const url = request.url;
  const start = url.charCodeAt(0) === 47 ? 0 : url.indexOf("/", url.indexOf(":") + 4);
  let i = start;
  for (; i < url.length; i++) {
    const charCode = url.charCodeAt(i);
    if (charCode === 37) {
      const queryIndex = url.indexOf("?", i);
      const hashIndex = url.indexOf("#", i);
      const end = queryIndex === -1 ? hashIndex === -1 ? void 0 : hashIndex : hashIndex === -1 ? queryIndex : Math.min(queryIndex, hashIndex);
      const path = url.slice(start, end);
      const decoded = tryDecode(path, decodeURIWithPreservedPercent);
      if (/%(?![0-9A-Fa-f]{2})/.test(path)) {
        const rewritten = new URL("http://localhost");
        rewritten.pathname = decoded.replace(/[\\\t\n\r]/g, encodeURIComponent);
        if (tryDecode(rewritten.pathname, decodeURIWithPreservedPercent) !== decoded) return tryDecode(path.replace(/%(?![0-9A-Fa-f]{2})/g, "%25"), decodeURIWithPreservedPercent);
      }
      return decoded;
    } else if (charCode === 63 || charCode === 35) break;
  }
  return url.slice(start, i);
};
var getPathNoStrict = (request) => {
  const result = getPath(request);
  return result.length > 1 && result.at(-1) === "/" ? result.slice(0, -1) : result;
};
var mergePath = (base, sub, ...rest) => {
  if (rest.length) sub = mergePath(sub, ...rest);
  return `${base?.[0] === "/" ? "" : "/"}${base}${sub === "/" ? "" : `${base?.at(-1) === "/" ? "" : "/"}${sub?.[0] === "/" ? sub.slice(1) : sub}`}`;
};
var tryDecodeURIComponent = (str) => str.indexOf("%") !== -1 ? tryDecode(str, decodeURIComponent_) : str;
var _decodeURI = (value) => {
  if (value.indexOf("+") !== -1) value = value.replace(/\+/g, " ");
  return tryDecodeURIComponent(value);
};
var _getQueryParam = (url, key, multiple) => {
  const hashIndex = url.indexOf("#", 8);
  if (hashIndex !== -1) url = url.slice(0, hashIndex);
  let encoded;
  if (!multiple && key && !/[%+&=]/.test(key)) {
    const queryIndex = url.indexOf("?", 8);
    let keyIndex2 = queryIndex;
    if (keyIndex2 === -1) return;
    if (!url.startsWith(key, keyIndex2 + 1)) keyIndex2 = url.indexOf(`&${key}`, keyIndex2 + 1);
    while (keyIndex2 !== -1) {
      const trailingKeyCode = url.charCodeAt(keyIndex2 + key.length + 1);
      if (trailingKeyCode === 61 || trailingKeyCode === 38 || isNaN(trailingKeyCode)) {
        if (keyIndex2 > queryIndex && /(?:^|&)[^=&]*[%+]/.test(url.slice(queryIndex + 1, keyIndex2))) break;
        if (trailingKeyCode === 61) {
          const valueIndex = keyIndex2 + key.length + 2;
          const endIndex = url.indexOf("&", valueIndex);
          return _decodeURI(url.slice(valueIndex, endIndex === -1 ? void 0 : endIndex));
        }
        return "";
      }
      keyIndex2 = url.indexOf(`&${key}`, keyIndex2 + 1);
    }
    encoded = /[%+]/.test(url);
    if (!encoded) return;
  }
  const results = /* @__PURE__ */ Object.create(null);
  encoded ??= /[%+]/.test(url);
  let keyIndex = url.indexOf("?", 8);
  while (keyIndex !== -1) {
    const nextKeyIndex = url.indexOf("&", keyIndex + 1);
    let valueIndex = url.indexOf("=", keyIndex);
    if (valueIndex > nextKeyIndex && nextKeyIndex !== -1) valueIndex = -1;
    let name = url.slice(keyIndex + 1, valueIndex === -1 ? nextKeyIndex === -1 ? void 0 : nextKeyIndex : valueIndex);
    if (encoded) name = _decodeURI(name);
    keyIndex = nextKeyIndex;
    if (name === "") continue;
    let value;
    if (valueIndex === -1) value = "";
    else {
      value = url.slice(valueIndex + 1, nextKeyIndex === -1 ? void 0 : nextKeyIndex);
      if (encoded) value = _decodeURI(value);
    }
    if (multiple) {
      if (!(results[name] && Array.isArray(results[name]))) results[name] = [];
      results[name].push(value);
    } else results[name] ??= value;
  }
  return key ? results[key] : results;
};
var getQueryParam = _getQueryParam;
var getQueryParams = (url, key) => {
  return _getQueryParam(url, key, true);
};
var decodeURIComponent_ = decodeURIComponent;

// node_modules/hono/dist/request.js
var utf8TextRegex = /^(?:text\/|application\/(?:[\w.-]+\+)?json|application\/x-www-form-urlencoded)(?!.*charset=(?!utf-?8\b))/i;
var HonoRequest = class {
  raw;
  #validatedData;
  #matchResult;
  routeIndex = 0;
  path;
  bodyCache = {};
  constructor(request, path = "/", matchResult = [[]]) {
    this.raw = request;
    this.path = path;
    this.#matchResult = matchResult;
  }
  param(key) {
    return key ? this.#getDecodedParam(key) : this.#getAllDecodedParams();
  }
  #getDecodedParam(key) {
    const paramKey = this.#matchResult[0][this.routeIndex]?.[1][key];
    const param = this.#getParamValue(paramKey);
    return param && tryDecodeURIComponent(param);
  }
  #getAllDecodedParams() {
    const decoded = {};
    const keys = Object.keys(this.#matchResult[0][this.routeIndex]?.[1] ?? {});
    for (const key of keys) {
      const value = this.#getParamValue(this.#matchResult[0][this.routeIndex][1][key]);
      if (value !== void 0) decoded[key] = tryDecodeURIComponent(value);
    }
    return decoded;
  }
  #getParamValue(paramKey) {
    return this.#matchResult[1] ? this.#matchResult[1][paramKey] : paramKey;
  }
  query(key) {
    return getQueryParam(this.url, key);
  }
  queries(key) {
    return getQueryParams(this.url, key);
  }
  header(name) {
    if (name) return this.raw.headers.get(name) ?? void 0;
    const headerData = /* @__PURE__ */ Object.create(null);
    this.raw.headers.forEach((value, key) => {
      headerData[key] = value;
    });
    return headerData;
  }
  async parseBody(options) {
    return parseBody(this, options);
  }
  #cachedBody = (key) => {
    const { bodyCache, raw: raw2 } = this;
    const cached = bodyCache[key];
    if (cached) return cached;
    const contentType2 = raw2.headers.get("content-type");
    if (key === "text") return bodyCache.text ??= !bodyCache.arrayBuffer && contentType2 && utf8TextRegex.test(contentType2) ? raw2.text() : this.#cachedBody("arrayBuffer").then((buffer) => new TextDecoder().decode(buffer));
    const bytes = bodyCache.arrayBuffer ??= bodyCache.text ? bodyCache.text.then((text2) => new TextEncoder().encode(text2).buffer) : raw2.arrayBuffer();
    if (key === "arrayBuffer") return bytes;
    return bodyCache[key] ??= bytes.then((buffer) => new Response(buffer, { headers: contentType2 ? { "Content-Type": contentType2 } : void 0 })[key]());
  };
  json() {
    return this.#cachedBody("text").then((text2) => JSON.parse(text2));
  }
  text() {
    return this.#cachedBody("text");
  }
  arrayBuffer() {
    return this.#cachedBody("arrayBuffer");
  }
  bytes() {
    return this.#cachedBody("arrayBuffer").then((buffer) => new Uint8Array(buffer));
  }
  blob() {
    return this.#cachedBody("blob");
  }
  formData() {
    return this.#cachedBody("formData");
  }
  addValidatedData(target, data) {
    (this.#validatedData ??= {})[target] = data;
  }
  valid(target) {
    return this.#validatedData?.[target];
  }
  get url() {
    return this.raw.url;
  }
  get method() {
    return this.raw.method;
  }
  get [GET_MATCH_RESULT]() {
    return this.#matchResult;
  }
};

// node_modules/hono/dist/utils/html.js
var HtmlEscapedCallbackPhase = {
  Stringify: 1,
  BeforeStream: 2,
  Stream: 3
};
var raw = (value, callbacks) => {
  const escapedString = new String(value);
  escapedString.isEscaped = true;
  escapedString.callbacks = callbacks;
  return escapedString;
};
var resolveCallback = async (str, phase, preserveCallbacks, context, buffer) => {
  if (typeof str === "object" && !(str instanceof String)) {
    if (!(str instanceof Promise)) str = str.toString();
    if (str instanceof Promise) str = await str;
  }
  const callbacks = str.callbacks;
  if (!callbacks?.length) return Promise.resolve(str);
  if (buffer) buffer[0] += str;
  else buffer = [str];
  const resStr = Promise.all(callbacks.map((c) => c({
    phase,
    buffer,
    context
  }))).then((res) => Promise.all(res.filter(Boolean).map((str2) => resolveCallback(str2, phase, false, context, buffer))).then(() => buffer[0]));
  if (preserveCallbacks) return raw(await resStr, callbacks);
  else return resStr;
};

// node_modules/hono/dist/context.js
var TEXT_PLAIN = "text/plain; charset=UTF-8";
var setDefaultContentType = (contentType2, headers) => {
  return {
    "Content-Type": contentType2,
    ...headers
  };
};
var createResponseInstance = (body, init) => new Response(body, init);
var Context = class {
  #rawRequest;
  #req;
  errorHandler;
  env = {};
  #var;
  finalized = false;
  error;
  #status;
  #executionCtx;
  #res;
  #layout;
  #renderer;
  #notFoundHandler;
  #preparedHeaders;
  #matchResult;
  #path;
  constructor(req, options) {
    this.#rawRequest = req;
    if (options) {
      this.#executionCtx = options.executionCtx;
      this.env = options.env;
      this.#notFoundHandler = options.notFoundHandler;
      this.errorHandler = options.errorHandler;
      this.#path = options.path;
      this.#matchResult = options.matchResult;
    }
  }
  get req() {
    this.#req ??= new HonoRequest(this.#rawRequest, this.#path, this.#matchResult);
    return this.#req;
  }
  get event() {
    if (this.#executionCtx && "respondWith" in this.#executionCtx) return this.#executionCtx;
    else throw Error("This context has no FetchEvent");
  }
  get executionCtx() {
    if (this.#executionCtx) return this.#executionCtx;
    else throw Error("This context has no ExecutionContext");
  }
  get res() {
    return this.#res ||= createResponseInstance(null, { headers: this.#preparedHeaders ??= new Headers() });
  }
  set res(_res) {
    if (this.#res && _res) {
      _res = createResponseInstance(_res.body, _res);
      for (const [k, v] of this.#res.headers.entries()) {
        if (k === "content-type") continue;
        if (k === "set-cookie") {
          const cookies = this.#res.headers.getSetCookie();
          _res.headers.delete("set-cookie");
          for (const cookie of cookies) _res.headers.append("set-cookie", cookie);
        } else _res.headers.set(k, v);
      }
    }
    this.#res = _res;
    this.finalized = true;
  }
  get render() {
    return (...args) => {
      this.#renderer ??= (content) => this.html(content);
      return this.#renderer(...args);
    };
  }
  get setLayout() {
    return (layout) => this.#layout = layout;
  }
  get getLayout() {
    return () => this.#layout;
  }
  get setRenderer() {
    return (renderer) => {
      this.#renderer = renderer;
    };
  }
  get header() {
    return (name, value, options) => {
      if (this.finalized && !this.#res.bodyUsed) this.#res = createResponseInstance(this.#res.body, this.#res);
      const headers = this.#res ? this.#res.headers : this.#preparedHeaders ??= new Headers();
      if (value === void 0) headers.delete(name);
      else if (options?.append) headers.append(name, value);
      else headers.set(name, value);
    };
  }
  get status() {
    return (status) => {
      this.#status = status;
    };
  }
  get set() {
    return (key, value) => {
      this.#var ??= /* @__PURE__ */ new Map();
      this.#var.set(key, value);
    };
  }
  get get() {
    return (key) => {
      return this.#var ? this.#var.get(key) : void 0;
    };
  }
  get var() {
    if (!this.#var) return {};
    return Object.fromEntries(this.#var);
  }
  #newResponse(data, arg, headers) {
    let responseHeaders = this.#res ? new Headers(this.#res.headers) : this.#preparedHeaders;
    if (typeof arg === "object" && arg.headers) {
      responseHeaders ??= new Headers();
      for (const [key, value] of new Headers(arg.headers)) if (key === "set-cookie") responseHeaders.append(key, value);
      else responseHeaders.set(key, value);
    }
    if (headers) {
      if (!responseHeaders) {
        let count = 0;
        for (const k in headers) if (++count > 1 || typeof headers[k] !== "string") {
          responseHeaders = new Headers();
          break;
        }
      }
      if (responseHeaders) for (const k in headers) {
        const v = headers[k];
        if (typeof v === "string") responseHeaders.set(k, v);
        else {
          responseHeaders.delete(k);
          for (const v2 of v) responseHeaders.append(k, v2);
        }
      }
    }
    const status = typeof arg === "number" ? arg : arg?.status ?? this.#status;
    return createResponseInstance(data, {
      status,
      headers: responseHeaders ?? headers
    });
  }
  get newResponse() {
    return (...args) => this.#newResponse(...args);
  }
  get body() {
    return (data, arg, headers) => this.#newResponse(data, arg, headers);
  }
  get text() {
    return (text2, arg, headers) => {
      return !this.#preparedHeaders && !this.#status && !arg && !headers && !this.finalized ? new Response(text2) : this.#newResponse(text2, arg, setDefaultContentType(TEXT_PLAIN, headers));
    };
  }
  get json() {
    return (object, arg, headers) => {
      const body = JSON.stringify(object);
      if (body === void 0) throw new TypeError("Value is not JSON serializable");
      return this.#newResponse(body, arg, setDefaultContentType("application/json", headers));
    };
  }
  get html() {
    return (html, arg, headers) => {
      const res = (html2) => this.#newResponse(html2, arg, setDefaultContentType("text/html; charset=UTF-8", headers));
      return typeof html === "object" ? resolveCallback(html, HtmlEscapedCallbackPhase.Stringify, false, {}).then(res) : res(html);
    };
  }
  get redirect() {
    return (location, status) => {
      const locationString = String(location);
      this.header("Location", !/[^\x00-\xFF]/.test(locationString) ? locationString : encodeURI(locationString));
      return this.newResponse(null, status ?? 302);
    };
  }
  get notFound() {
    return () => {
      this.#notFoundHandler ??= () => createResponseInstance();
      return this.#notFoundHandler(this);
    };
  }
};

// node_modules/hono/dist/router.js
var METHODS = [
  "get",
  "post",
  "put",
  "delete",
  "options",
  "patch",
  "query"
];
var MESSAGE_MATCHER_IS_ALREADY_BUILT = "Can not add a route since the matcher is already built.";
var UnsupportedPathError = class extends Error {
};

// node_modules/hono/dist/utils/constants.js
var COMPOSED_HANDLER = "__COMPOSED_HANDLER";
var HANDLER_PARTS = /* @__PURE__ */ Symbol.for("hono.handlerParts");

// node_modules/hono/dist/hono-base.js
var notFoundHandler = (c) => {
  return c.text("404 Not Found", 404);
};
var errorHandler = (err, c) => {
  if ("getResponse" in err) {
    const res = err.getResponse();
    return c.newResponse(res.body, res);
  }
  console.error(err);
  return c.text("Internal Server Error", 500);
};
var Hono = class Hono2 {
  get;
  post;
  put;
  delete;
  options;
  patch;
  query;
  all;
  on;
  use;
  router;
  getPath;
  _basePath = "/";
  #path = "/";
  routes = [];
  constructor(options = {}) {
    [...METHODS, "all"].forEach((method) => {
      this[method] = (args1, ...args) => {
        const methodName = method.toUpperCase();
        if (typeof args1 === "string") this.#path = args1;
        else this.#addRoute(methodName, this.#path, args1);
        args.forEach((handler) => {
          this.#addRoute(methodName, this.#path, handler);
        });
        return this;
      };
    });
    this.on = (method, path, ...handlers) => {
      for (const p of [path].flat()) {
        this.#path = p;
        for (const m of [method].flat()) {
          const methodName = m.toUpperCase();
          for (const handler of handlers) this.#addRoute(methodName, this.#path, handler);
        }
      }
      return this;
    };
    this.use = (arg1, ...handlers) => {
      if (typeof arg1 === "string") this.#path = arg1;
      else {
        this.#path = "*";
        handlers.unshift(arg1);
      }
      handlers.forEach((handler) => {
        this.#addRoute("ALL", this.#path, handler);
      });
      return this;
    };
    const { strict, ...optionsWithoutStrict } = options;
    Object.assign(this, optionsWithoutStrict);
    this.getPath = strict ?? true ? options.getPath ?? getPath : getPathNoStrict;
  }
  #clone() {
    const clone = new Hono2({
      router: this.router,
      getPath: this.getPath
    });
    clone.errorHandler = this.errorHandler;
    clone.#notFoundHandler = this.#notFoundHandler;
    clone.routes = this.routes;
    return clone;
  }
  #notFoundHandler = notFoundHandler;
  errorHandler = errorHandler;
  route(path, app) {
    const subApp = this.basePath(path);
    app.routes.map((r) => {
      let handler;
      if (app.errorHandler === errorHandler) handler = r.handler;
      else {
        handler = async (c, next) => {
          const writable = c;
          const outer = c.errorHandler;
          writable.errorHandler = app.errorHandler;
          try {
            return (await compose([], app.errorHandler)(c, () => r.handler(c, next))).res;
          } finally {
            writable.errorHandler = outer;
          }
        };
        handler[COMPOSED_HANDLER] = r.handler;
      }
      subApp.#addRoute(r.method, r.path, handler, r.basePath);
    });
    return this;
  }
  basePath(path) {
    const subApp = this.#clone();
    subApp._basePath = mergePath(this._basePath, path);
    return subApp;
  }
  onError = (handler) => {
    this.errorHandler = handler;
    return this;
  };
  notFound = (handler) => {
    this.#notFoundHandler = handler;
    return this;
  };
  #addRoute(method, path, handler, baseRoutePath) {
    const parts = handler[HANDLER_PARTS];
    if (parts) {
      parts.forEach((part) => this.#addRoute(method, path, part, baseRoutePath));
      return;
    }
    path = mergePath(this._basePath, path);
    const r = {
      basePath: baseRoutePath !== void 0 ? mergePath(this._basePath, baseRoutePath) : this._basePath,
      path,
      method,
      handler
    };
    this.router.add(method, path, [handler, r]);
    this.routes.push(r);
  }
  #handleError(err, c) {
    const error = toError(err);
    c.error = error;
    return this.errorHandler(error, c);
  }
  #dispatch(request, executionCtx, env, method) {
    if (method === "HEAD") return (async () => {
      const res = await this.#dispatch(request, executionCtx, env, "GET");
      const headRes = new Response(null, res);
      res.body?.cancel().catch(() => {
      });
      return headRes;
    })();
    const path = this.getPath(request, { env });
    const matchResult = this.router.match(method, path);
    const c = new Context(request, {
      path,
      matchResult,
      env,
      executionCtx,
      notFoundHandler: this.#notFoundHandler,
      errorHandler: this.errorHandler
    });
    if (matchResult[0].length === 1) {
      let res;
      try {
        res = matchResult[0][0][0][0](c, async () => {
          c.res = await this.#notFoundHandler(c);
        });
      } catch (err) {
        return this.#handleError(err, c);
      }
      return res instanceof Promise ? res.then((resolved) => resolved || (c.finalized ? c.res : this.#notFoundHandler(c))).catch((err) => this.#handleError(err, c)) : res ?? this.#notFoundHandler(c);
    }
    const composed = compose(matchResult[0], this.errorHandler, this.#notFoundHandler);
    return (async () => {
      try {
        const context = await composed(c);
        if (!context.finalized) throw new Error("Context is not finalized. Did you forget to return a Response object or `await next()`?");
        return context.res;
      } catch (err) {
        return this.#handleError(err, c);
      }
    })();
  }
  fetch = (request, ...rest) => {
    return this.#dispatch(request, rest[1], rest[0], request.method);
  };
  request = (input, requestInit, Env, executionCtx) => {
    if (input instanceof Request) return this.fetch(requestInit ? new Request(input, requestInit) : input, Env, executionCtx);
    input = input.toString();
    return this.fetch(new Request(/^https?:\/\//.test(input) ? input : `http://localhost${mergePath("/", input)}`, requestInit), Env, executionCtx);
  };
};

// node_modules/hono/dist/router/utils.js
var createNullObject = () => /* @__PURE__ */ Object.create(null);
var hasProtoParam = (path) => /\/:__proto__(?!\w)/.test(path);
var checkOptionalParameter = (path) => {
  if (path.charCodeAt(path.length - 1) !== 63 || !path.includes(":")) return null;
  const segments = path.split("/");
  const results = [];
  let basePath = "";
  segments.forEach((segment) => {
    if (segment !== "" && !/\:/.test(segment)) basePath += "/" + segment;
    else if (/\:/.test(segment)) {
      if (segment.charCodeAt(segment.length - 1) === 63) {
        if (basePath.endsWith("*")) throw new UnsupportedPathError(path);
        if (results.length === 0 && basePath === "") results.push("/");
        else results.push(basePath);
        const optionalSegment = segment.slice(0, -1);
        basePath += "/" + optionalSegment;
        results.push(basePath);
      } else basePath += "/" + segment;
    }
  });
  return results.filter((v, i, a) => a.indexOf(v) === i);
};

// node_modules/hono/dist/router/reg-exp-router/matcher.js
var emptyParam = [];
function match(method, path) {
  const matchers = this.buildAllMatchers();
  const match2 = ((method2, path2) => {
    const matcher = matchers[method2] || matchers["ALL"];
    const staticMatch = matcher[2][path2];
    if (staticMatch) return staticMatch;
    const match3 = path2.match(matcher[0]);
    if (!match3) return [[], emptyParam];
    const index2 = match3.indexOf("", 1);
    return [matcher[1][index2], match3];
  });
  this.match = match2;
  return match2(method, path);
}

// node_modules/hono/dist/router/reg-exp-router/node.js
var LABEL_REG_EXP_STR = "[^/]+";
var ONLY_WILDCARD_REG_EXP_STR = "[^]*";
var PREFIXED_WILDCARD_REG_EXP_STR = "[^/]*";
var TAIL_WILDCARD_REG_EXP_STR = "(?:|/[^]*)";
var PATH_ERROR = /* @__PURE__ */ Symbol();
var regExpMetaChars = /* @__PURE__ */ new Set(".\\+*[^]$()");
function compareKey(a, b) {
  if (a.length === 1) return b.length === 1 ? a < b ? -1 : 1 : -1;
  if (b.length === 1) return 1;
  if (a === "[^]*" || a === "(?:|/[^]*)") return b === "[^]*" ? -1 : 1;
  else if (b === "[^]*" || b === "(?:|/[^]*)") return -1;
  if (a === "[^/]+") return 1;
  else if (b === "[^/]+") return -1;
  return a.length === b.length ? a < b ? -1 : 1 : b.length - a.length;
}
var Node = class Node2 {
  #index;
  #varIndex;
  #children = createNullObject();
  insert(tokens, index2, paramMap, context, keys) {
    let node = this;
    for (let i = 0, len = tokens.length; i < len; i++) {
      const token = tokens[i];
      const pattern = token.length === 1 ? token === "*" ? i === len - 1 ? [
        "",
        "",
        ONLY_WILDCARD_REG_EXP_STR
      ] : tokens[i + 1][0] !== "/" ? null : tokens[i - 1] === "/" ? [
        "",
        "",
        LABEL_REG_EXP_STR
      ] : [
        "",
        "",
        PREFIXED_WILDCARD_REG_EXP_STR
      ] : null : token === "/*" ? [
        "",
        "",
        TAIL_WILDCARD_REG_EXP_STR
      ] : token.match(/^\:([^\{\}]+)(?:\{(.+)\})?$/);
      let nextNode;
      if (pattern) {
        const name = pattern[1];
        let regexpStr = pattern[2] || "[^/]+";
        if (name && pattern[2]) {
          if (regexpStr.startsWith("^")) throw PATH_ERROR;
          if (new RegExp(regexpStr).test("")) throw PATH_ERROR;
          regexpStr = regexpStr.replace(/^\((?!\?)(?=[^)]+\)$)/, "(?:");
          if (/\((?!\?:)/.test(regexpStr)) throw PATH_ERROR;
          if (regexpStr.length === 1 && regExpMetaChars.has(regexpStr)) throw PATH_ERROR;
        }
        keys.push(regexpStr);
        nextNode = node.#children[regexpStr];
        if (!nextNode) {
          if (regexpStr !== "[^]*" && (regexpStr !== "(?:|/[^]*)" || node.#children["[^/]*"])) {
            for (const k in node.#children) if ((regexpStr.length > 1 || k.length > 1) && k !== "[^]*" && (k !== "(?:|/[^]*)" || regexpStr === "[^/]*")) throw PATH_ERROR;
          }
          nextNode = node.#children[regexpStr] = new Node2();
        }
        if (name !== "") {
          nextNode.#varIndex ??= context.varIndex++;
          paramMap.push([name, nextNode.#varIndex]);
        }
      } else {
        keys.push(token);
        nextNode = node.#children[token];
        if (!nextNode) {
          for (const k in node.#children) if (k.length > 1 && k !== "[^]*" && k !== "(?:|/[^]*)") throw PATH_ERROR;
          nextNode = node.#children[token] = new Node2();
        }
      }
      node = nextNode;
    }
    if (node.#index !== void 0) throw PATH_ERROR;
    node.#index = index2;
  }
  buildRegExpStr() {
    const strList = Object.keys(this.#children).sort(compareKey).map((k) => {
      const c = this.#children[k];
      const childStr = c.buildRegExpStr();
      return childStr === "" ? "" : (typeof c.#varIndex === "number" ? `(${k})@${c.#varIndex}` : regExpMetaChars.has(k) ? `\\${k}` : k) + childStr;
    }).filter(Boolean);
    if (typeof this.#index === "number" && this.#index !== -1) strList.unshift(`#${this.#index}`);
    if (strList.length === 0) return "";
    if (strList.length === 1) return strList[0];
    return "(?:" + strList.join("|") + ")";
  }
};

// node_modules/hono/dist/router/reg-exp-router/trie.js
var Trie = class {
  #context = { varIndex: 0 };
  #root = new Node();
  #index = 0;
  paths = createNullObject();
  insert(path, isStatic) {
    const keys = [];
    if (isStatic) {
      this.#root.insert(path.split(""), -1, [], this.#context, keys);
      this.paths[path] = [
        -1,
        [],
        keys
      ];
      return;
    }
    const paramAssoc = [];
    const groups = [];
    let markedPath = path;
    for (let i = 0; ; ) {
      let replaced = false;
      markedPath = markedPath.replace(/\{(?:\{[\d,]+\}|[^}])+\}/g, (m) => {
        const mark = `@\\${i}`;
        groups[i] = [mark, m];
        i++;
        replaced = true;
        return mark;
      });
      if (!replaced) break;
    }
    const tokens = markedPath.match(/(?::[^\/]+)|(?:\/\*$)|./gs) || [];
    for (let i = groups.length - 1; i >= 0; i--) {
      const [mark] = groups[i];
      for (let j = tokens.length - 1; j >= 0; j--) if (tokens[j].indexOf(mark) !== -1) {
        tokens[j] = tokens[j].replace(mark, groups[i][1]);
        break;
      }
    }
    this.#root.insert(tokens, this.#index, paramAssoc, this.#context, keys);
    this.paths[path] = [
      this.#index++,
      paramAssoc,
      keys
    ];
  }
  buildRegExp() {
    let regexp = this.#root.buildRegExpStr();
    if (regexp === "") return [
      /^$/,
      [],
      []
    ];
    let captureIndex = 0;
    const indexReplacementMap = [];
    const paramReplacementMap = [];
    regexp = regexp.replace(/#(\d+)|@(\d+)|\.\*\$/g, (_, handlerIndex, paramIndex) => {
      if (handlerIndex !== void 0) {
        indexReplacementMap[++captureIndex] = Number(handlerIndex);
        return "$()";
      }
      if (paramIndex !== void 0) {
        paramReplacementMap[Number(paramIndex)] = ++captureIndex;
        return "";
      }
      return "";
    });
    return [
      new RegExp(`^${regexp}`),
      indexReplacementMap,
      paramReplacementMap
    ];
  }
};

// node_modules/hono/dist/router/reg-exp-router/router.js
function endsWithWildcard(keys) {
  const tail = keys[keys.length - 1];
  return tail === "[^]*" || tail === "(?:|/[^]*)";
}
function covers(wildcard, target) {
  const last = wildcard.length - 1;
  for (let i = 0; i < last; i++) if (wildcard[i] !== target[i]) return i === last - 1 && wildcard[i] === "[^/]*" && target.length === i;
  return wildcard[last] === "[^]*" || target.length === last || target[last] === "/";
}
var RegExpRouter = class {
  name = "RegExpRouter";
  #handlers;
  #tries;
  constructor() {
    this.#handlers = { ["ALL"]: [] };
    this.#tries = { ["ALL"]: new Trie() };
  }
  #insertPath(method, path) {
    try {
      this.#tries[method].insert(path, !/\*|\/:/.test(path));
    } catch (e) {
      throw e === PATH_ERROR ? new UnsupportedPathError(path) : e;
    }
  }
  add(method, path, handler) {
    const handlers = this.#handlers;
    if (!handlers) throw new Error(MESSAGE_MATCHER_IS_ALREADY_BUILT);
    if (hasProtoParam(path)) throw new UnsupportedPathError(path);
    const tries = this.#tries;
    if (!handlers[method]) {
      tries[method] = new Trie();
      handlers[method] = [...handlers["ALL"]];
      for (const p in tries["ALL"].paths) this.#insertPath(method, p);
    }
    if (path === "/*") path = "*";
    const methods = method === "ALL" ? Object.keys(handlers) : [method];
    const paths = checkOptionalParameter(path) || [path];
    for (const path2 of paths) for (const m of methods) {
      if (!tries[m].paths[path2]) this.#insertPath(m, path2);
      handlers[m].push([handler, path2]);
    }
  }
  match = match;
  buildAllMatchers() {
    const matchers = createNullObject();
    for (const method of Object.keys(this.#handlers)) matchers[method] = this.#buildMatcher(method);
    this.#handlers = this.#tries = void 0;
    return matchers;
  }
  #buildMatcher(method) {
    const handlers = this.#handlers[method];
    const trie = this.#tries[method];
    const staticMap = createNullObject();
    const handlerData = [];
    const [regexp, indexReplacementMap, paramReplacementMap] = trie.buildRegExp();
    const own = createNullObject();
    const entries = handlers.map(([h, p], i) => {
      (own[p] ??= []).push(i);
      return [h, trie.paths[p][1].reduceRight((map, [key, varIndex]) => {
        map[key] = paramReplacementMap[varIndex];
        return map;
      }, createNullObject())];
    });
    const wildcards = Object.keys(own).filter((p) => endsWithWildcard(trie.paths[p][2]));
    for (const path in trie.paths) {
      const [index2, , keys] = trie.paths[path];
      const indexes = [...own[path]];
      for (const p of wildcards) if (p !== path && covers(trie.paths[p][2], keys)) indexes.push(...own[p]);
      const data = indexes.sort((a, b) => a - b).map((i) => entries[i]);
      if (index2 === -1) {
        const last = Math.max(-1, ...data.flatMap(([, map]) => Object.values(map)));
        staticMap[path] = [data, last === -1 ? emptyParam : path.match(regexp).slice(0, last + 1)];
      } else handlerData[index2] = data;
    }
    return [
      regexp,
      indexReplacementMap.map((i) => handlerData[i]),
      staticMap
    ];
  }
};

// node_modules/hono/dist/router/smart-router/router.js
var SmartRouter = class {
  name = "SmartRouter";
  #routers = [];
  #routes = [];
  constructor(init) {
    this.#routers = init.routers;
  }
  add(method, path, handler) {
    if (!this.#routes) throw new Error(MESSAGE_MATCHER_IS_ALREADY_BUILT);
    this.#routes.push([
      method,
      path,
      handler
    ]);
  }
  match(method, path) {
    if (!this.#routes) throw new Error("Fatal error");
    const routers = this.#routers;
    const routes = this.#routes;
    const len = routers.length;
    let i = 0;
    let res;
    for (; i < len; i++) {
      const router = routers[i];
      try {
        for (let i2 = 0, len2 = routes.length; i2 < len2; i2++) router.add(...routes[i2]);
        res = router.match(method, path);
      } catch (e) {
        if (e instanceof UnsupportedPathError) continue;
        throw e;
      }
      this.match = router.match.bind(router);
      this.#routers = [router];
      this.#routes = void 0;
      break;
    }
    if (i === len) throw new Error("Fatal error");
    this.name = `SmartRouter + ${this.activeRouter.name}`;
    return res;
  }
  get activeRouter() {
    if (this.#routes || this.#routers.length !== 1) throw new Error("No active router has been determined yet.");
    return this.#routers[0];
  }
};

// node_modules/hono/dist/router/trie-router/node.js
var emptyParams = createNullObject();
var order = 0;
var Node3 = class Node4 {
  #methods = [];
  #children = createNullObject();
  #patterns = [];
  #pattern;
  #params = emptyParams;
  insert(method, path, handler) {
    let curNode = this;
    const parts = splitRoutingPath(path);
    const possibleKeys = /* @__PURE__ */ new Set();
    let i = 0;
    for (const p of parts) {
      const nextP = parts[++i];
      const pattern = getPattern(p, nextP) || (p && p.indexOf("*") === p.length - 1 ? p : null);
      const isParam = Array.isArray(pattern);
      const key = isParam ? pattern[0] : pattern || p;
      const child = curNode.#children[key] ||= new Node4();
      if (pattern && !child.#pattern) {
        child.#pattern = pattern;
        curNode.#patterns.push(child);
      }
      curNode = child;
      if (isParam) possibleKeys.add(pattern[1]);
    }
    const methodMap = createNullObject();
    methodMap[method] = {
      handler,
      possibleKeys: [...possibleKeys],
      score: ++order
    };
    curNode.#methods.push(methodMap);
  }
  #pushHandlerSets(handlerSets, node, method, nodeParams, params) {
    for (let i = 0, len = node.#methods.length; i < len; i++) {
      const m = node.#methods[i];
      const handlerSet = m[method] || m["ALL"];
      if (handlerSet) {
        handlerSet.params = createNullObject();
        handlerSets.push(handlerSet);
        for (let i2 = 0, len2 = handlerSet.possibleKeys.length; i2 < len2; i2++) {
          const key = handlerSet.possibleKeys[i2];
          handlerSet.params[key] = params?.[key] && !i2 ? params[key] : nodeParams[key] ?? params?.[key];
        }
      }
    }
  }
  search(method, path) {
    const handlerSets = [];
    this.#params = emptyParams;
    let curNodes = [this];
    const parts = splitPath(path);
    const curNodesQueue = [];
    const len = parts.length;
    let partOffsets = null;
    for (let i = 0; i < len; i++) {
      const part = parts[i];
      const isLast = i === len - 1;
      const tempNodes = [];
      for (let j = 0, len2 = curNodes.length; j < len2; j++) {
        const node = curNodes[j];
        const nextNode = node.#children[part];
        if (nextNode && nextNode.#pattern === void 0) {
          nextNode.#params = node.#params;
          if (isLast) {
            if (nextNode.#children["*"]) this.#pushHandlerSets(handlerSets, nextNode.#children["*"], method, node.#params);
            this.#pushHandlerSets(handlerSets, nextNode, method, node.#params);
          } else tempNodes.push(nextNode);
        }
        for (const child of node.#patterns) {
          const pattern = child.#pattern;
          const params = node.#params === emptyParams ? {} : { ...node.#params };
          if (typeof pattern === "string") {
            if (pattern === "*" || part.startsWith(pattern.slice(0, -1))) {
              this.#pushHandlerSets(handlerSets, child, method, node.#params);
              if (pattern !== "*" || part !== "") {
                if (isLast && child.#children["*"]) this.#pushHandlerSets(handlerSets, child.#children["*"], method, node.#params);
                child.#params = params;
                tempNodes.push(child);
              }
            }
            continue;
          }
          const [, name, matcher] = pattern;
          if (!part && matcher === true) continue;
          if (matcher !== true) {
            if (!partOffsets) {
              partOffsets = [];
              let offset = path[0] === "/" ? 1 : 0;
              for (let p = 0; p < len; p++) {
                partOffsets[p] = offset;
                offset += parts[p].length + 1;
              }
            }
            const restPathString = path.slice(partOffsets[i]);
            const m = matcher.exec(restPathString);
            if (m) {
              if (!Object.hasOwn(params, name)) params[name] = m[0];
              this.#pushHandlerSets(handlerSets, child, method, node.#params, params);
              if (m[0].length === restPathString.length && child.#children["*"]) this.#pushHandlerSets(handlerSets, child.#children["*"], method, node.#params, params);
              for (const _ in child.#children) {
                child.#params = params;
                const componentCount = m[0].match(/\//g)?.length ?? 0;
                (curNodesQueue[componentCount] ||= []).push(child);
                break;
              }
              continue;
            }
          }
          if (matcher === true || matcher.test(part)) {
            if (!Object.hasOwn(params, name)) params[name] = part;
            if (isLast) {
              this.#pushHandlerSets(handlerSets, child, method, params, node.#params);
              if (child.#children["*"]) this.#pushHandlerSets(handlerSets, child.#children["*"], method, params, node.#params);
            } else {
              child.#params = params;
              tempNodes.push(child);
            }
          }
        }
      }
      const shifted = curNodesQueue.shift();
      curNodes = shifted ? tempNodes.concat(shifted) : tempNodes;
    }
    if (handlerSets[1]) handlerSets.sort((a, b) => {
      return a.score - b.score;
    });
    return [handlerSets.map(({ handler, params }) => [handler, params])];
  }
};

// node_modules/hono/dist/router/trie-router/router.js
var TrieRouter = class {
  name = "TrieRouter";
  #node = new Node3();
  add(method, path, handler) {
    if (hasProtoParam(path)) throw new UnsupportedPathError(path);
    for (const result of checkOptionalParameter(path) || [path]) this.#node.insert(method, result, handler);
  }
  match(method, path) {
    return this.#node.search(method, path);
  }
};

// node_modules/hono/dist/hono.js
var Hono3 = class extends Hono {
  constructor(options = {}) {
    super(options);
    this.router = options.router ?? new SmartRouter({ routers: [new RegExpRouter(), new TrieRouter()] });
  }
};

// node_modules/drizzle-orm/entity.js
var entityKind = /* @__PURE__ */ Symbol.for("drizzle:entityKind");
var kindsByConstructor = /* @__PURE__ */ new WeakMap();
function collectKinds(ctor) {
  const kinds = /* @__PURE__ */ new Set();
  for (let cls = ctor; cls; cls = Object.getPrototypeOf(cls)) if (entityKind in cls) kinds.add(cls[entityKind]);
  kindsByConstructor.set(ctor, kinds);
  return kinds;
}
var nativeHasInstance = Function.prototype[Symbol.hasInstance];
function is(value, type) {
  if (nativeHasInstance.call(type, value)) return true;
  if (value === null || typeof value !== "object") return false;
  const ctor = Object.getPrototypeOf(value)?.constructor;
  if (typeof ctor !== "function") return false;
  return (kindsByConstructor.get(ctor) ?? collectKinds(ctor)).has(type[entityKind]);
}
function entityKindsOf(value) {
  if (value === null || typeof value !== "object") return void 0;
  const ctor = Object.getPrototypeOf(value)?.constructor;
  if (typeof ctor !== "function") return void 0;
  return kindsByConstructor.get(ctor) ?? collectKinds(ctor);
}

// node_modules/drizzle-orm/column-common.js
var OriginalColumn = /* @__PURE__ */ Symbol.for("drizzle:OriginalColumn");

// node_modules/drizzle-orm/column.js
var noop = (v) => v;
noop.isNoop = true;
var Column = class {
  static [entityKind] = "Column";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  /** @internal */
  codec;
  name;
  keyAsName;
  primary;
  notNull;
  default;
  defaultFn;
  onUpdateFn;
  hasDefault;
  isUnique;
  uniqueName;
  uniqueType;
  dataType;
  columnType;
  enumValues = void 0;
  generated = void 0;
  generatedIdentity = void 0;
  length;
  isLengthExact;
  isAlias;
  /** @internal */
  config;
  /** @internal */
  table;
  /** @internal */
  onInit() {
  }
  constructor(table, config) {
    this.config = config;
    this.onInit();
    this.table = table;
    this.name = config.name;
    this.isAlias = false;
    this.keyAsName = config.keyAsName;
    this.notNull = config.notNull;
    this.default = config.default;
    this.defaultFn = config.defaultFn;
    this.onUpdateFn = config.onUpdateFn;
    this.hasDefault = config.hasDefault;
    this.primary = config.primaryKey;
    this.isUnique = config.isUnique;
    this.uniqueName = config.uniqueName;
    this.uniqueType = config.uniqueType;
    this.dataType = config.dataType;
    this.columnType = config.columnType;
    this.generated = config.generated;
    this.generatedIdentity = config.generatedIdentity;
    this.length = config["length"];
    this.isLengthExact = config["isLengthExact"];
  }
  mapFromDriverValue = noop;
  mapToDriverValue = noop;
  /** @internal */
  postBuild() {
    return this;
  }
  /** @internal */
  shouldDisableInsert() {
    return this.config.generated !== void 0 && this.config.generated.type !== "byDefault";
  }
  /** @internal */
  [OriginalColumn]() {
    return this;
  }
};

// node_modules/drizzle-orm/sql/common-chunks.js
var StringChunk = class {
  value;
  static [entityKind] = "StringChunk";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  constructor(value) {
    this.value = value;
  }
};
var commonStringChunks = {
  ", ": new StringChunk(", "),
  " ": new StringChunk(" "),
  "(": new StringChunk("("),
  ")": new StringChunk(")"),
  "((": new StringChunk("(("),
  "))": new StringChunk("))"),
  "), (": new StringChunk("), ("),
  ".": new StringChunk("."),
  default: new StringChunk("default"),
  null: new StringChunk("null"),
  "1 = 0": new StringChunk("1 = 0"),
  "1 = 1": new StringChunk("1 = 1"),
  " = ": new StringChunk(" = "),
  " <> ": new StringChunk(" <> "),
  " > ": new StringChunk(" > "),
  " >= ": new StringChunk(" >= "),
  " < ": new StringChunk(" < "),
  " <= ": new StringChunk(" <= "),
  " in ": new StringChunk(" in "),
  " not in ": new StringChunk(" not in "),
  ") and (": new StringChunk(") and ("),
  ") or (": new StringChunk(") or ("),
  "not (": new StringChunk("not ("),
  "with ": new StringChunk("with "),
  "select ": new StringChunk("select "),
  "(select ": new StringChunk("(select "),
  "values ": new StringChunk("values "),
  " from ": new StringChunk(" from "),
  ".* from ": new StringChunk(".* from "),
  " as ": new StringChunk(" as "),
  ") as ": new StringChunk(") as "),
  " inner join ": new StringChunk(" inner join "),
  " cross join ": new StringChunk(" cross join "),
  " on ": new StringChunk(" on "),
  " where ": new StringChunk(" where "),
  " order by ": new StringChunk(" order by "),
  " asc": new StringChunk(" asc"),
  " desc": new StringChunk(" desc"),
  " limit ": new StringChunk(" limit "),
  " limit 1": new StringChunk(" limit 1"),
  " offset ": new StringChunk(" offset "),
  "top(1) ": new StringChunk("top(1) "),
  "exists (select * from ": new StringChunk("exists (select * from "),
  "not exists (select * from ": new StringChunk("not exists (select * from "),
  "select count(*) as ": new StringChunk("select count(*) as "),
  "(select count(*) from ": new StringChunk("(select count(*) from "),
  "min(": new StringChunk("min("),
  "max(": new StringChunk("max("),
  "count(": new StringChunk("count("),
  "avg(": new StringChunk("avg("),
  "first(": new StringChunk("first(")
};

// node_modules/drizzle-orm/errors.js
var DrizzleError = class extends Error {
  static [entityKind] = "DrizzleError";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  constructor({ message, cause }) {
    super(message);
    this.name = "DrizzleError";
    this.cause = cause;
  }
};
var DrizzleQueryError = class DrizzleQueryError2 extends Error {
  query;
  params;
  cause;
  static [entityKind] = "DrizzleQueryError";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  constructor(query, params, cause) {
    super(params ? `Failed query: ${query}
params: ${params}` : `Failed query: ${query}`);
    this.query = query;
    this.params = params;
    this.cause = cause;
    this.name = "DrizzleQueryError";
    Error.captureStackTrace(this, DrizzleQueryError2);
    if (cause) this.cause = cause;
  }
};
var TransactionRollbackError = class extends DrizzleError {
  static [entityKind] = "TransactionRollbackError";
  constructor() {
    super({ message: "Rollback" });
    this.name = "TransactionRollbackError";
  }
};

// node_modules/drizzle-orm/table.utils.js
var TableName = /* @__PURE__ */ Symbol.for("drizzle:Name");
var TableSchema = /* @__PURE__ */ Symbol.for("drizzle:Schema");
var TableColumns = /* @__PURE__ */ Symbol.for("drizzle:Columns");
var ExtraConfigColumns = /* @__PURE__ */ Symbol.for("drizzle:ExtraConfigColumns");
var OriginalName = /* @__PURE__ */ Symbol.for("drizzle:OriginalName");
var BaseName = /* @__PURE__ */ Symbol.for("drizzle:BaseName");
var IsAlias = /* @__PURE__ */ Symbol.for("drizzle:IsAlias");
var Qualifier = /* @__PURE__ */ Symbol.for("drizzle:Qualifier");
var ExtraConfigBuilder = /* @__PURE__ */ Symbol.for("drizzle:ExtraConfigBuilder");

// node_modules/drizzle-orm/table.js
var IsDrizzleTable = /* @__PURE__ */ Symbol.for("drizzle:IsDrizzleTable");
var Table = class {
  static [entityKind] = "Table";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  /** @internal */
  static Symbol = {
    Name: TableName,
    Schema: TableSchema,
    OriginalName,
    Columns: TableColumns,
    ExtraConfigColumns,
    BaseName,
    IsAlias,
    ExtraConfigBuilder
  };
  /**
  * @internal
  * Can be changed if the table is aliased.
  */
  [TableName];
  /**
  * @internal
  * Used to store the original name of the table, before any aliasing.
  */
  [OriginalName];
  /** @internal */
  [TableSchema];
  /** @internal */
  [TableColumns];
  /** @internal */
  [ExtraConfigColumns];
  /**
  *  @internal
  * Used to store the table name before the transformation via the `tableCreator` functions.
  */
  [BaseName];
  /** @internal */
  [IsAlias] = false;
  /** @internal */
  [IsDrizzleTable] = true;
  /** @internal */
  [ExtraConfigBuilder] = void 0;
  constructor(name, schema, baseName) {
    this[TableName] = this[OriginalName] = name;
    this[TableSchema] = schema;
    this[BaseName] = baseName;
  }
};
function getTableName(table) {
  return table[TableName];
}

// node_modules/drizzle-orm/subquery.js
var Subquery = class {
  static [entityKind] = "Subquery";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  /** @internal */
  get [TableName]() {
    return this._.alias;
  }
  /** @internal */
  get [TableSchema]() {
  }
  /** @internal */
  get [OriginalName]() {
    return this._.alias;
  }
  /** @internal */
  get [IsAlias]() {
    return false;
  }
  /** @internal */
  get [TableColumns]() {
    return this._.selectedFields;
  }
  constructor(sql2, fields, alias, isWith = false) {
    this._ = {
      brand: "Subquery",
      sql: sql2,
      selectedFields: fields,
      alias,
      isWith
    };
  }
};
var WithSubquery = class extends Subquery {
  static [entityKind] = "WithSubquery";
};

// node_modules/drizzle-orm/tracing.js
var hasTelemetry = false;
var tracer = { startActiveSpan(name, fn) {
  return fn();
} };

// node_modules/drizzle-orm/view-common.js
var ViewBaseConfig = /* @__PURE__ */ Symbol.for("drizzle:ViewBaseConfig");

// node_modules/drizzle-orm/view.js
var IsDrizzleView = /* @__PURE__ */ Symbol.for("drizzle:IsDrizzleView");
var View = class {
  static [entityKind] = "View";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  /** @internal */
  [ViewBaseConfig];
  /** @internal */
  [IsDrizzleView] = true;
  /** @internal */
  get [TableName]() {
    return this[ViewBaseConfig].name;
  }
  /** @internal */
  get [TableSchema]() {
    return this[ViewBaseConfig].schema;
  }
  /** @internal */
  get [IsAlias]() {
    return this[ViewBaseConfig].isAlias;
  }
  /** @internal */
  get [OriginalName]() {
    return this[ViewBaseConfig].originalName;
  }
  /** @internal */
  get [TableColumns]() {
    return this[ViewBaseConfig].selectedFields;
  }
  constructor({ name, schema, selectedFields, query }) {
    this[ViewBaseConfig] = {
      name,
      originalName: name,
      schema,
      selectedFields,
      query,
      isExisting: !query,
      isAlias: false
    };
  }
};

// node_modules/drizzle-orm/sql/sql.js
var FakePrimitiveParam = class {
  static [entityKind] = "FakePrimitiveParam";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
};
function isSQLWrapper(value) {
  return value !== null && value !== void 0 && typeof value.getSQL === "function";
}
var SQL = class SQL2 {
  queryChunks;
  static [entityKind] = "SQL";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  /** @internal */
  decoder = noopDecoder;
  /** @internal */
  shouldInlineParams = false;
  constructor(queryChunks) {
    this.queryChunks = queryChunks;
  }
  append(query) {
    this.queryChunks.push(...query.queryChunks);
    return this;
  }
  toQuery(config) {
    if (!hasTelemetry) return this.buildQueryFromSourceParams(this.queryChunks, config);
    return tracer.startActiveSpan("drizzle.buildSQL", (span) => {
      const query = this.buildQueryFromSourceParams(this.queryChunks, config);
      span?.setAttributes({
        "drizzle.query.text": query.sql,
        "drizzle.query.params": JSON.stringify(query.params)
      });
      return query;
    });
  }
  buildQueryFromSourceParams(chunks, _config) {
    const out = { sql: "" };
    const params = [];
    const bounds = _config.tagged ? [] : void 0;
    this.collectSQL(chunks, _config, _config.paramStartIndex || { value: 0 }, _config.inlineParams || this.shouldInlineParams, out, params, bounds);
    const query = out.sql;
    if (bounds === void 0) return {
      sql: query,
      params
    };
    const segments = new Array(bounds.length);
    for (let i = 0; i < bounds.length; ++i) segments[i] = query.slice(bounds[i], i + 1 < bounds.length ? bounds[i + 1] : query.length);
    return {
      sql: query,
      params,
      _sql: Object.assign(segments, { raw: segments })
    };
  }
  collectSQL(chunks, config, paramStartIndex, inlineParams, out, params, bounds) {
    const { escapeName, escapeParam, codecs, invokeSource } = config;
    for (let i = 0; i < chunks.length; ++i) {
      if (bounds !== void 0) bounds.push(out.sql.length);
      const chunk = chunks[i];
      const kind = chunkKindOf(chunk);
      if (isChunk(chunk, kind, chunkKinds.string)) {
        out.sql += chunk.value ?? "";
        continue;
      }
      if (isChunk(chunk, kind, chunkKinds.sql)) {
        this.collectSQL(chunk.queryChunks, config, paramStartIndex, inlineParams || chunk.shouldInlineParams, out, params, void 0);
        continue;
      }
      if (isChunk(chunk, kind, chunkKinds.name)) {
        out.sql += escapeName(chunk.value);
        continue;
      }
      if (chunk === void 0) continue;
      if (isChunk(chunk, kind, chunkKinds.column)) {
        const columnName = chunk.name;
        if (invokeSource === "indexes") {
          out.sql += escapeName(columnName);
          continue;
        }
        const schemaName = invokeSource === "mssql-check" ? void 0 : chunk.table[Table.Symbol.Schema];
        out.sql += chunk.isAlias ? escapeName(chunk.name) : chunk.table[IsAlias] || schemaName === void 0 ? escapeName(chunk.table[Table.Symbol.Name]) + "." + escapeName(columnName) : escapeName(schemaName) + "." + escapeName(chunk.table[Table.Symbol.Name]) + "." + escapeName(columnName);
        continue;
      }
      if (isChunk(chunk, kind, chunkKinds.param)) {
        const paramValue = chunk.value;
        const valueKind = chunkKindOf(paramValue);
        if (isChunk(paramValue, valueKind, chunkKinds.sql)) {
          const nested = paramValue;
          this.collectSQL(nested.queryChunks, config, paramStartIndex, inlineParams || nested.shouldInlineParams, out, params, void 0);
          continue;
        }
        const encoder = chunk.encoder;
        const paramCodecs = codecs && chunkKindOf(encoder) === chunkKinds.column ? codecs.codecsOf(encoder) : void 0;
        if (valueKind === chunkKinds.placeholder) {
          const escaped = escapeParam(paramStartIndex.value++, chunk);
          const normalize = paramCodecs?.normalizeParam;
          const cast = paramCodecs?.castParam;
          chunk.codec = normalize ? (value) => normalize(value, encoder.dimensions) : void 0;
          out.sql += cast ? cast(escaped, encoder, encoder.dimensions) : escaped;
          params.push(chunk);
          continue;
        }
        this.collectBoundValue(paramValue, encoder, paramCodecs, config, paramStartIndex, inlineParams, out, params);
        continue;
      }
      if (isChunk(chunk, kind, chunkKinds.placeholder)) {
        out.sql += escapeParam(paramStartIndex.value++, chunk);
        params.push(chunk);
        continue;
      }
      if (isChunk(chunk, kind, chunkKinds.table)) {
        const schemaName = chunk[Table.Symbol.Schema];
        const tableName = chunk[Table.Symbol.Name];
        if (invokeSource === "mssql-view-with-schemabinding") {
          out.sql += (schemaName === void 0 ? escapeName("dbo") : escapeName(schemaName)) + "." + escapeName(tableName);
          continue;
        }
        out.sql += schemaName === void 0 || chunk[IsAlias] ? escapeName(tableName) : escapeName(schemaName) + "." + escapeName(tableName);
        continue;
      }
      if (isChunk(chunk, kind, chunkKinds.view)) {
        const schemaName = chunk[ViewBaseConfig].schema;
        const viewName = chunk[ViewBaseConfig].name;
        out.sql += schemaName === void 0 || chunk[ViewBaseConfig].isAlias ? escapeName(viewName) : escapeName(schemaName) + "." + escapeName(viewName);
        continue;
      }
      if (isChunk(chunk, kind, chunkKinds.aliased) && chunk.fieldAlias !== void 0) {
        out.sql += (chunk.origin !== void 0 ? escapeName(chunk.origin) + "." : "") + escapeName(chunk.fieldAlias);
        continue;
      }
      if (isChunk(chunk, kind, chunkKinds.valueRows)) {
        const { cells, encoders } = chunk;
        const width = encoders.length;
        const paramCodecs = new Array(width);
        for (let j = 0; j < width; ++j) {
          const encoder = encoders[j];
          paramCodecs[j] = codecs && chunkKindOf(encoder) === chunkKinds.column ? codecs.codecsOf(encoder) : void 0;
        }
        out.sql += "(";
        for (let j = 0, column = 0; j < cells.length; ++j, ++column) {
          if (column === width) {
            column = 0;
            out.sql += "), (";
          } else if (column > 0) out.sql += ", ";
          const cell = cells[j];
          const cellKind = chunkKindOf(cell);
          if (cellKind === chunkKinds.other) {
            this.collectBoundValue(cell, encoders[column], paramCodecs[column], config, paramStartIndex, inlineParams, out, params);
            continue;
          }
          if (isChunk(cell, cellKind, chunkKinds.string)) {
            out.sql += cell.value ?? "";
            continue;
          }
          this.collectSQL([cellKind === chunkKinds.sql ? cell : new Param(cell, encoders[column])], config, paramStartIndex, inlineParams, out, params, void 0);
        }
        out.sql += ")";
        continue;
      }
      if (isChunk(chunk, kind, chunkKinds.subquery)) {
        if (chunk._.isWith) {
          out.sql += escapeName(chunk._.alias);
          continue;
        }
        const nested = chunk._.sql;
        out.sql += "(";
        this.collectSQL(nested.queryChunks, config, paramStartIndex, inlineParams || nested.shouldInlineParams, out, params, void 0);
        out.sql += ") " + escapeName(chunk._.alias);
        continue;
      }
      if (typeof chunk === "function" && "enumName" in chunk) {
        if ("schema" in chunk && chunk.schema) {
          out.sql += escapeName(chunk.schema) + "." + escapeName(chunk.enumName);
          continue;
        }
        out.sql += escapeName(chunk.enumName);
        continue;
      }
      if (isSQLWrapper(chunk)) {
        const nested = chunk.getSQL();
        const nestedInlineParams = inlineParams || nested.shouldInlineParams;
        if (chunk.shouldOmitSQLParens?.()) {
          this.collectSQL(nested.queryChunks, config, paramStartIndex, nestedInlineParams, out, params, void 0);
          continue;
        }
        out.sql += "(";
        this.collectSQL(nested.queryChunks, config, paramStartIndex, nestedInlineParams, out, params, void 0);
        out.sql += ")";
        continue;
      }
      if (Array.isArray(chunk)) {
        out.sql += "(";
        const element = [void 0];
        for (let j = 0; j < chunk.length; ++j) {
          if (j > 0) out.sql += ", ";
          element[0] = chunk[j];
          this.collectSQL(element, config, paramStartIndex, inlineParams, out, params, void 0);
        }
        out.sql += ")";
        continue;
      }
      if (inlineParams) {
        out.sql += this.mapInlineParam(chunk, config);
        continue;
      }
      out.sql += escapeParam(paramStartIndex.value++, chunk);
      params.push(chunk);
    }
  }
  collectBoundValue(value, encoder, paramCodecs, config, paramStartIndex, inlineParams, out, params) {
    let mappedValue = value;
    if (value !== null) {
      if (!encoder.mapToDriverValue.isNoop) mappedValue = encoder.mapToDriverValue(value);
      if (chunkKindOf(mappedValue) === chunkKinds.sql) {
        const nested = mappedValue;
        this.collectSQL(nested.queryChunks, config, paramStartIndex, inlineParams || nested.shouldInlineParams, out, params, void 0);
        return;
      }
      const normalize = paramCodecs?.normalizeParam;
      if (!inlineParams && normalize) mappedValue = normalize(mappedValue, encoder.dimensions);
    }
    if (inlineParams) {
      out.sql += this.mapInlineParam(mappedValue, config);
      return;
    }
    const { escapeParam } = config;
    const escaped = escapeParam(paramStartIndex.value++, mappedValue);
    const cast = paramCodecs?.castParam;
    out.sql += cast ? cast(escaped, encoder, encoder.dimensions) : escaped;
    params.push(mappedValue);
  }
  mapInlineParam(chunk, { escapeString }) {
    if (chunk === null) return "null";
    if (typeof chunk === "number" || typeof chunk === "boolean" || typeof chunk === "bigint") return chunk.toString();
    if (typeof chunk === "string") return escapeString(chunk);
    if (typeof chunk === "object") {
      const mappedValueAsString = chunk.toString();
      if (mappedValueAsString === "[object Object]") return escapeString(JSON.stringify(chunk));
      return escapeString(mappedValueAsString);
    }
    throw new Error("Unexpected param value: " + chunk);
  }
  getSQL() {
    return this;
  }
  as(alias) {
    if (alias === void 0) return this;
    return new SQL2.Aliased(this, alias);
  }
  mapWith(decoder) {
    this.decoder = typeof decoder === "function" ? { mapFromDriverValue: decoder } : decoder;
    return this;
  }
  nullable() {
    return this;
  }
  inlineParams() {
    this.shouldInlineParams = true;
    return this;
  }
  /**
  * This method is used to conditionally include a part of the query.
  *
  * @param condition - Condition to check
  * @returns itself if the condition is `true`, otherwise `undefined`
  */
  if(condition) {
    return condition ? this : void 0;
  }
};
var chunkKinds = {
  other: 0,
  string: 1,
  sql: 2,
  name: 3,
  column: 4,
  param: 5,
  placeholder: 6,
  table: 7,
  view: 8,
  aliased: 9,
  subquery: 10,
  valueRows: 11
};
var chunkKindByConstructor = /* @__PURE__ */ new WeakMap();
var chunkKindKey = /* @__PURE__ */ Symbol("drizzle:chunkKind");
function resolveChunkKind(ctor, kinds) {
  const kind = kinds.has(StringChunk[entityKind]) ? chunkKinds.string : kinds.has(SQL[entityKind]) ? chunkKinds.sql : kinds.has(Name[entityKind]) ? chunkKinds.name : kinds.has(Column[entityKind]) ? chunkKinds.column : kinds.has(Param[entityKind]) ? chunkKinds.param : kinds.has(Placeholder[entityKind]) ? chunkKinds.placeholder : kinds.has(Table[entityKind]) ? chunkKinds.table : kinds.has(View[entityKind]) ? chunkKinds.view : kinds.has(SQL.Aliased[entityKind]) ? chunkKinds.aliased : kinds.has(Subquery[entityKind]) ? chunkKinds.subquery : kinds.has(ValueRows[entityKind]) ? chunkKinds.valueRows : chunkKinds.other;
  chunkKindByConstructor.set(ctor, kind);
  if (kind !== chunkKinds.other) Object.defineProperty(ctor.prototype, chunkKindKey, { value: kind });
  return kind;
}
function chunkKindOf(chunk) {
  if (chunk === null || typeof chunk !== "object") return chunkKinds.other;
  const cached = chunk[chunkKindKey];
  if (cached !== void 0) return cached;
  const ctor = Object.getPrototypeOf(chunk)?.constructor;
  if (typeof ctor !== "function") return chunkKinds.other;
  return chunkKindByConstructor.get(ctor) ?? resolveChunkKind(ctor, entityKindsOf(chunk));
}
function isChunk(_chunk, kind, expected) {
  return kind === expected;
}
var Name = class {
  value;
  static [entityKind] = "Name";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  brand;
  constructor(value) {
    this.value = value;
  }
  getSQL() {
    return new SQL([this]);
  }
};
function isDriverValueEncoder(value) {
  return typeof value === "object" && value !== null && "mapToDriverValue" in value && typeof value.mapToDriverValue === "function";
}
var noopDecoder = { mapFromDriverValue: (value) => value };
noopDecoder.mapFromDriverValue.isNoop = true;
var noopEncoder = { mapToDriverValue: (value) => value };
noopEncoder.mapToDriverValue.isNoop = true;
var noopMapper = {
  ...noopDecoder,
  ...noopEncoder
};
var Param = class {
  value;
  encoder;
  codec;
  static [entityKind] = "Param";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  brand;
  /**
  * @param value - Parameter value
  * @param encoder - Encoder to convert the value to a driver parameter
  */
  constructor(value, encoder = noopEncoder, codec) {
    this.value = value;
    this.encoder = encoder;
    this.codec = codec;
  }
  getSQL() {
    return new SQL([this]);
  }
};
var ValueRows = class {
  cells;
  encoders;
  static [entityKind] = "ValueRows";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  constructor(cells, encoders) {
    this.cells = cells;
    this.encoders = encoders;
  }
  getSQL() {
    const { cells, encoders } = this;
    const width = encoders.length;
    const chunks = [];
    for (let i = 0; i < cells.length; ++i) {
      const column = i % width;
      chunks.push(column === 0 ? i === 0 ? commonStringChunks["("] : commonStringChunks["), ("] : commonStringChunks[", "]);
      const cell = cells[i];
      const kind = chunkKindOf(cell);
      chunks.push(kind === chunkKinds.sql || kind === chunkKinds.string ? cell : new Param(cell, encoders[column]));
    }
    chunks.push(commonStringChunks[")"]);
    return new SQL(chunks);
  }
  shouldOmitSQLParens() {
    return true;
  }
};
function sql(strings, ...params) {
  const queryChunks = [];
  if (strings[0]) queryChunks.push(new StringChunk(strings[0]));
  for (let paramIdx = 0; paramIdx < params.length; ++paramIdx) {
    const param = params[paramIdx];
    if (param !== void 0) queryChunks.push(param);
    const string = strings[paramIdx + 1];
    if (string) queryChunks.push(new StringChunk(string));
  }
  return new SQL(queryChunks);
}
(function(_sql) {
  function empty() {
    return new SQL([]);
  }
  _sql.empty = empty;
  function fromList(list) {
    return new SQL(list);
  }
  _sql.fromList = fromList;
  function raw2(str) {
    return new SQL([new StringChunk(str)]);
  }
  _sql.raw = raw2;
  function join6(chunks, separator) {
    const { length } = chunks;
    if (separator === void 0 || length === 0) return new SQL(chunks.slice());
    const result = new Array(length * 2 - 1);
    for (let i = 0, writeIdx = 0; i < length; ++i) {
      result[writeIdx++] = chunks[i];
      if (i < length - 1) result[writeIdx++] = separator;
    }
    return new SQL(result);
  }
  _sql.join = join6;
  function identifier(value) {
    return new Name(value);
  }
  _sql.identifier = identifier;
  function placeholder(name) {
    return new Placeholder(name);
  }
  _sql.placeholder = placeholder;
  function param(value, encoder) {
    return new Param(value, encoder);
  }
  _sql.param = param;
  function comment(input) {
    const encoded = sqlCommenter(input);
    if (!encoded.length) return void 0;
    return sql.raw(encoded);
  }
  _sql.comment = comment;
})(sql || (sql = {}));
function sqlCommenter(input) {
  const encoded = sqlCommenter.encodeInput(input);
  if (!encoded.length) return "";
  return `/*${encoded}*/`;
}
(function(_sqlCommenter) {
  function merge(input1, input2) {
    let encoded;
    if (typeof input1 === "object" && typeof input2 === "object") encoded = encodeInput({
      ...input1,
      ...input2
    });
    else if (input1 && input2) encoded = [encodeInput(input1), encodeInput(input2)].filter((i) => i.length).join(",");
    else if (input2) encoded = encodeInput(input2);
    else if (input1) encoded = encodeInput(input1);
    else return "";
    if (!encoded.length) return "";
    return `/*${encoded}*/`;
  }
  _sqlCommenter.merge = merge;
  function encodeInput(input) {
    if (typeof input === "string") {
      if (!input.length) return input;
      return sanitizeStringInput(input);
    }
    const parts = [];
    for (const [key, value] of Object.entries(input)) {
      if (value === null || value === void 0 || value === "") continue;
      const encodedKey = sanitizeObjectElement(key);
      const encodedValue = sanitizeObjectElement(String(value));
      parts.push(`${encodedKey}='${encodedValue}'`);
    }
    if (!parts.length) return "";
    return parts.sort().join(",");
  }
  _sqlCommenter.encodeInput = encodeInput;
  function sanitizeObjectElement(key) {
    return encodeURIComponent(key).replace(/'/g, `\\'`);
  }
  _sqlCommenter.sanitizeObjectElement = sanitizeObjectElement;
  function sanitizeStringInput(input) {
    return input.replace(/\/\*/g, "/ *").replace(/\*\//g, "* /");
  }
  _sqlCommenter.sanitizeStringInput = sanitizeStringInput;
})(sqlCommenter || (sqlCommenter = {}));
(function(_SQL) {
  class Aliased {
    sql;
    fieldAlias;
    static [entityKind] = "SQL.Aliased";
    static [Symbol.hasInstance](value) {
      return is(value, this);
    }
    /** @internal */
    isSelectionField = false;
    /** @internal */
    origin;
    constructor(sql2, fieldAlias) {
      this.sql = sql2;
      this.fieldAlias = fieldAlias;
    }
    getSQL() {
      return this.sql;
    }
    /** @internal */
    clone() {
      return new Aliased(this.sql, this.fieldAlias);
    }
  }
  _SQL.Aliased = Aliased;
})(SQL || (SQL = {}));
var Placeholder = class {
  name;
  static [entityKind] = "Placeholder";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  constructor(name) {
    this.name = name;
  }
  /**
  * @deprecated Field hidden to prevent bleeding into autocomplete
  */
  getSQL() {
    return new SQL([this]);
  }
};
function unqualifyColumns(query) {
  const source = query.queryChunks;
  let chunks;
  for (let i = 0; i < source.length; ++i) {
    const chunk = source[i];
    if (is(chunk, Column)) (chunks ??= [...source])[i] = sql.identifier(chunk.name);
  }
  if (!chunks) return query;
  const copy = new SQL(chunks);
  copy.decoder = query.decoder;
  copy.shouldInlineParams = query.shouldInlineParams;
  return copy;
}
function fillPlaceholders(params, values) {
  const filled = new Array(params.length);
  for (let i = 0; i < params.length; ++i) {
    const p = params[i];
    if (is(p, Placeholder)) {
      const { name } = p;
      if (!(name in values)) throw new Error(`No value for placeholder "${name}" was provided`);
      filled[i] = values[name];
      continue;
    }
    if (is(p, Param) && is(p.value, Placeholder)) {
      const { name } = p.value;
      if (!(name in values)) throw new Error(`No value for placeholder "${name}" was provided`);
      const value = values[name];
      if (value === null) {
        filled[i] = value;
        continue;
      }
      const mapped = p.encoder.mapToDriverValue.isNoop ? value : p.encoder.mapToDriverValue(value);
      filled[i] = p.codec ? p.codec(mapped) : mapped;
      continue;
    }
    filled[i] = p;
  }
  return filled;
}
Column.prototype.getSQL = function() {
  return new SQL([this]);
};
StringChunk.prototype.getSQL = function() {
  return new SQL([this]);
};
Subquery.prototype.getSQL = function() {
  return new SQL([this]);
};
function defineQualifier(prototype, build) {
  Object.defineProperty(prototype, Qualifier, {
    get() {
      const value = build(this);
      Object.defineProperty(this, Qualifier, {
        value,
        enumerable: false,
        configurable: true,
        writable: true
      });
      return value;
    },
    configurable: true
  });
}
function qualifiedName(schema, name) {
  return new SQL(schema === void 0 ? [new Name(name)] : [
    new Name(schema),
    commonStringChunks["."],
    new Name(name)
  ]);
}
defineQualifier(Table.prototype, (table) => qualifiedName(table[TableSchema], table[TableName]));
defineQualifier(View.prototype, (view) => qualifiedName(view[ViewBaseConfig].schema, view[ViewBaseConfig].name));
defineQualifier(Subquery.prototype, (subquery) => new Name(subquery._.alias));

// node_modules/drizzle-orm/sql/expressions/conditions.js
function bindIfParam(value, column) {
  if (isDriverValueEncoder(column) && !isSQLWrapper(value)) {
    const kind = chunkKindOf(value);
    if (kind !== chunkKinds.param && kind !== chunkKinds.placeholder && kind !== chunkKinds.column && kind !== chunkKinds.table && kind !== chunkKinds.view) return new Param(value, column);
  }
  return value;
}
var checkColumnWithValue = (column, op, value) => new SQL([
  column,
  op,
  bindIfParam(value, column)
]);
var eq = (left, right) => checkColumnWithValue(left, commonStringChunks[" = "], right);
var ne = (left, right) => checkColumnWithValue(left, commonStringChunks[" <> "], right);
var joinConditions = (conditions, separatorWithParenChunk) => {
  const chunks = new Array(conditions.length * 2 + 1), lastIdx = conditions.length - 1;
  chunks[0] = commonStringChunks["(("];
  for (let i = 0; i < lastIdx; i++) {
    chunks[i * 2 + 1] = conditions[i];
    chunks[i * 2 + 2] = separatorWithParenChunk;
  }
  chunks[lastIdx * 2 + 1] = conditions[lastIdx];
  chunks[lastIdx * 2 + 2] = commonStringChunks["))"];
  return new SQL(chunks);
};
function and(...unfilteredConditions) {
  const conditions = unfilteredConditions.filter((c) => c !== void 0);
  if (conditions.length === 0) return;
  if (conditions.length === 1) return new SQL(conditions);
  return joinConditions(conditions, commonStringChunks[") and ("]);
}
function or(...unfilteredConditions) {
  const conditions = unfilteredConditions.filter((c) => c !== void 0);
  if (conditions.length === 0) return;
  if (conditions.length === 1) return new SQL(conditions);
  return joinConditions(conditions, commonStringChunks[") or ("]);
}
function not(condition) {
  if (!condition) return void 0;
  return is(condition, SQL) ? sql`not (${condition})` : sql`not ${condition}`;
}
var gt = (left, right) => checkColumnWithValue(left, commonStringChunks[" > "], right);
var gte = (left, right) => checkColumnWithValue(left, commonStringChunks[" >= "], right);
var lt = (left, right) => checkColumnWithValue(left, commonStringChunks[" < "], right);
var lte = (left, right) => checkColumnWithValue(left, commonStringChunks[" <= "], right);
function inArray(column, values) {
  if (Array.isArray(values)) {
    if (values.length === 0) return new SQL([commonStringChunks["1 = 0"]]);
    return new SQL([
      column,
      commonStringChunks[" in "],
      values.map((v) => bindIfParam(v, column))
    ]);
  }
  return checkColumnWithValue(column, commonStringChunks[" in "], values);
}
function notInArray(column, values) {
  if (Array.isArray(values)) {
    if (values.length === 0) return new SQL([commonStringChunks["1 = 1"]]);
    return new SQL([
      column,
      commonStringChunks[" not in "],
      values.map((v) => bindIfParam(v, column))
    ]);
  }
  return checkColumnWithValue(column, commonStringChunks[" not in "], values);
}
function isNull(value) {
  return sql`(${value} is null)`;
}
function isNotNull(value) {
  return sql`(${value} is not null)`;
}
function exists(subquery) {
  return sql`exists ${subquery}`;
}
function notExists(subquery) {
  return sql`not exists ${subquery}`;
}
function between(column, min, max) {
  return sql`${column} between ${bindIfParam(min, column)} and ${bindIfParam(max, column)}`;
}
function notBetween(column, min, max) {
  return sql`${column} not between ${bindIfParam(min, column)} and ${bindIfParam(max, column)}`;
}
function like(column, value) {
  return sql`${column} like ${value}`;
}
function notLike(column, value) {
  return sql`${column} not like ${value}`;
}
function ilike(column, value) {
  return sql`${column} ilike ${value}`;
}
function notIlike(column, value) {
  return sql`${column} not ilike ${value}`;
}
function arrayContains(column, values) {
  if (Array.isArray(values)) {
    if (values.length === 0) throw new Error("arrayContains requires at least one value");
    const par = bindIfParam(values, column);
    const array = sql`${Array.isArray(par) ? new Param(par) : par}`;
    return sql`${column} @> ${array}`;
  }
  return sql`${column} @> ${bindIfParam(values, column)}`;
}
function arrayContained(column, values) {
  if (Array.isArray(values)) {
    if (values.length === 0) throw new Error("arrayContained requires at least one value");
    const par = bindIfParam(values, column);
    const array = sql`${Array.isArray(par) ? new Param(par) : par}`;
    return sql`${column} <@ ${array}`;
  }
  return sql`${column} <@ ${bindIfParam(values, column)}`;
}
function arrayOverlaps(column, values) {
  if (Array.isArray(values)) {
    if (values.length === 0) throw new Error("arrayOverlaps requires at least one value");
    const par = bindIfParam(values, column);
    const array = sql`${Array.isArray(par) ? new Param(par) : par}`;
    return sql`${column} && ${array}`;
  }
  return sql`${column} && ${bindIfParam(values, column)}`;
}

// node_modules/drizzle-orm/sql/expressions/select.js
function asc(column) {
  return sql`${column} asc`;
}
function desc(column) {
  return sql`${column} desc`;
}

// node_modules/drizzle-orm/column-builder.js
var ColumnBuilder = class {
  static [entityKind] = "ColumnBuilder";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  /** @internal */
  config;
  constructor(name, dataType, columnType) {
    this.config = {
      name,
      keyAsName: name === "",
      notNull: false,
      default: void 0,
      hasDefault: false,
      primaryKey: false,
      isUnique: false,
      uniqueName: void 0,
      uniqueType: void 0,
      dataType,
      columnType,
      generated: void 0
    };
  }
  /**
  * Changes the data type of the column. Commonly used with `json` columns. Also, useful for branded types.
  *
  * @example
  * ```ts
  * const users = pgTable('users', {
  * 	id: integer('id').$type<UserId>().primaryKey(),
  * 	details: json('details').$type<UserDetails>().notNull(),
  * });
  * ```
  */
  $type() {
    return this;
  }
  /**
  * Adds a `not null` clause to the column definition.
  *
  * Affects the `select` model of the table - columns *without* `not null` will be nullable on select.
  */
  notNull() {
    this.config.notNull = true;
    return this;
  }
  /**
  * Adds a `default <value>` clause to the column definition.
  *
  * Affects the `insert` model of the table - columns *with* `default` are optional on insert.
  *
  * If you need to set a dynamic default value, use {@link $defaultFn} instead.
  */
  default(value) {
    this.config.default = value;
    this.config.hasDefault = true;
    return this;
  }
  /**
  * Adds a dynamic default value to the column.
  * The function will be called when the row is inserted, and the returned value will be used as the column value.
  *
  * **Note:** This value does not affect the `drizzle-kit` behavior, it is only used at runtime in `drizzle-orm`.
  */
  $defaultFn(fn) {
    this.config.defaultFn = fn;
    this.config.hasDefault = true;
    return this;
  }
  /**
  * Alias for {@link $defaultFn}.
  */
  $default(fn) {
    return this.$defaultFn(fn);
  }
  /**
  * Adds a dynamic update value to the column.
  * The function will be called when the row is updated, and the returned value will be used as the column value if none is provided.
  * If no `default` (or `$defaultFn`) value is provided, the function will be called when the row is inserted as well, and the returned value will be used as the column value.
  *
  * **Note:** This value does not affect the `drizzle-kit` behavior, it is only used at runtime in `drizzle-orm`.
  */
  $onUpdateFn(fn) {
    this.config.onUpdateFn = fn;
    this.config.hasDefault = true;
    return this;
  }
  /**
  * Alias for {@link $onUpdateFn}.
  */
  $onUpdate(fn) {
    return this.$onUpdateFn(fn);
  }
  /**
  * Adds a `primary key` clause to the column definition. This implicitly makes the column `not null`.
  *
  * In SQLite, `integer primary key` implicitly makes the column auto-incrementing.
  */
  primaryKey() {
    this.config.primaryKey = true;
    this.config.notNull = true;
    return this;
  }
  /** @internal Sets the name of the column to the key within the table definition if a name was not given. */
  setName(name, casingFn) {
    if (this.config.name !== "") return;
    this.config.name = casingFn(name);
  }
};

// node_modules/drizzle-orm/logger.js
var ConsoleLogWriter = class {
  static [entityKind] = "ConsoleLogWriter";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  write(message) {
    console.log(message);
  }
};
var DefaultLogger = class {
  static [entityKind] = "DefaultLogger";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  writer;
  constructor(config) {
    this.writer = config?.writer ?? new ConsoleLogWriter();
  }
  logQuery(query, params) {
    const stringifiedParams = params.map((p) => {
      try {
        return JSON.stringify(p);
      } catch {
        return String(p);
      }
    });
    const paramsStr = stringifiedParams.length ? ` -- params: [${stringifiedParams.join(", ")}]` : "";
    this.writer.write(`Query: ${query}${paramsStr}`);
  }
};
var NoopLogger = class {
  static [entityKind] = "NoopLogger";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  logQuery() {
  }
};

// node_modules/drizzle-orm/alias.js
var ColumnTableAliasProxyHandler = class {
  table;
  ignoreColumnAlias;
  static [entityKind] = "ColumnTableAliasProxyHandler";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  constructor(table, ignoreColumnAlias) {
    this.table = table;
    this.ignoreColumnAlias = ignoreColumnAlias;
  }
  get(columnObj, prop) {
    if (prop === "table") return this.table;
    if (prop === "isAlias" && this.ignoreColumnAlias) return false;
    if (prop === OriginalColumn && !this.ignoreColumnAlias) return () => columnObj;
    return columnObj[prop];
  }
};
var ViewSelectionAliasProxyHandler = class {
  view;
  selection;
  ignoreColumnAlias;
  static [entityKind] = "ViewSelectionAliasProxyHandler";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  constructor(view, selection, ignoreColumnAlias) {
    this.view = view;
    this.selection = selection;
    this.ignoreColumnAlias = ignoreColumnAlias;
  }
  memo;
  columnHandler;
  get(selection, prop) {
    const value = selection[prop];
    if (typeof value !== "object" || value === null) return value;
    const memo = this.memo ??= /* @__PURE__ */ new WeakMap();
    let result = memo.get(value);
    if (result !== void 0) return result;
    if (isChunk(value, chunkKindOf(value), chunkKinds.column)) result = new Proxy(value, this.columnHandler ??= new ColumnTableAliasProxyHandler(this.view, this.ignoreColumnAlias));
    else if (isSQLWrapper(value)) result = value;
    else result = new Proxy(value, this);
    memo.set(value, result);
    return result;
  }
};
var TableAliasProxyHandler = class {
  alias;
  replaceOriginalName;
  ignoreColumnAlias;
  static [entityKind] = "TableAliasProxyHandler";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  constructor(alias, replaceOriginalName, ignoreColumnAlias) {
    this.alias = alias;
    this.replaceOriginalName = replaceOriginalName;
    this.ignoreColumnAlias = ignoreColumnAlias;
  }
  /** Alias as identifier, replaces `[Qualifier]` of tables */
  qualifier;
  /** Aliased columns by name, fast path for table columns */
  proxiedColumns;
  /** For other props, columns & qualifier are hot paths and defined in their own variables due to performance benefits */
  memo;
  columnHandler;
  get(target, prop, receiver) {
    if (prop === Qualifier) return this.qualifier ??= sql.identifier(this.alias);
    if (prop === Table.Symbol.IsAlias) return true;
    if (prop === Table.Symbol.Name) return this.alias;
    if (this.replaceOriginalName && prop === Table.Symbol.OriginalName) return this.alias;
    if (prop === Table.Symbol.Columns) {
      const columns2 = target[Table.Symbol.Columns];
      if (!columns2) return columns2;
      return isChunk(target, chunkKindOf(target), chunkKinds.view) ? this.aliasSelection(columns2, receiver) : this.getProxiedColumns(columns2, receiver);
    }
    if (prop === ViewBaseConfig) {
      const config = target[ViewBaseConfig];
      const memo = this.memo ??= /* @__PURE__ */ new WeakMap();
      let result = memo.get(config);
      if (result === void 0) memo.set(config, result = {
        ...config,
        name: this.alias,
        isAlias: true,
        selectedFields: this.aliasSelection(config.selectedFields, receiver)
      });
      return result;
    }
    const value = target[prop];
    if (isChunk(value, chunkKindOf(value), chunkKinds.column)) {
      const columns2 = target[Table.Symbol.Columns];
      if (typeof prop === "string" && columns2?.[prop] === value) return this.getProxiedColumns(columns2, receiver)[prop];
      const memo = this.memo ??= /* @__PURE__ */ new WeakMap();
      let result = memo.get(value);
      if (result === void 0) memo.set(value, result = this.aliasColumn(value, receiver));
      return result;
    }
    return value;
  }
  aliasColumn(column, receiver) {
    return new Proxy(column, this.columnHandler ??= new ColumnTableAliasProxyHandler(receiver, this.ignoreColumnAlias));
  }
  aliasSelection(selection, receiver) {
    const memo = this.memo ??= /* @__PURE__ */ new WeakMap();
    let result = memo.get(selection);
    if (result === void 0) memo.set(selection, result = new Proxy(selection, new ViewSelectionAliasProxyHandler(receiver, selection, this.ignoreColumnAlias)));
    return result;
  }
  getProxiedColumns(columns2, receiver) {
    if (this.proxiedColumns) return this.proxiedColumns;
    const proxiedColumns = {};
    for (const key of Object.keys(columns2)) proxiedColumns[key] = this.aliasColumn(columns2[key], receiver);
    return this.proxiedColumns = proxiedColumns;
  }
};
var SubquerySelectionAliasProxyHandler = class {
  subquery;
  alias;
  static [entityKind] = "SubquerySelectionAliasProxyHandler";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  constructor(subquery, alias) {
    this.subquery = subquery;
    this.alias = alias;
  }
  memo;
  columnHandler;
  get(selection, prop) {
    const value = selection[prop];
    if (typeof value !== "object" || value === null) return value;
    const memo = this.memo ??= /* @__PURE__ */ new WeakMap();
    let result = memo.get(value);
    if (result !== void 0) return result;
    const kind = chunkKindOf(value);
    if (isChunk(value, kind, chunkKinds.column)) result = new Proxy(value, this.columnHandler ??= new ColumnTableAliasProxyHandler(this.subquery, true));
    else if (isChunk(value, kind, chunkKinds.aliased)) {
      result = value.clone();
      result.isSelectionField = true;
      result.origin = this.alias;
    } else result = value;
    memo.set(value, result);
    return result;
  }
};
var SubqueryAliasProxyHandler = class {
  alias;
  static [entityKind] = "SubqueryAliasProxyHandler";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  constructor(alias) {
    this.alias = alias;
  }
  /** Alias as identifier, replaces `[Qualifier]` of subqueries */
  qualifier;
  config;
  selection;
  get(target, prop, receiver) {
    if (prop === Qualifier) return this.qualifier ??= sql.identifier(this.alias);
    if (prop === Table.Symbol.IsAlias) return true;
    if (prop === Table.Symbol.Name) return this.alias;
    if (prop === Table.Symbol.OriginalName) return target._.alias;
    if (prop === Table.Symbol.Schema) return;
    if (prop === "_") return this.config ??= {
      ...target._,
      alias: this.alias,
      isWith: true,
      selectedFields: this.aliasSelection(target, receiver)
    };
    if (prop === Table.Symbol.Columns) return this.aliasSelection(target, receiver);
    return target[prop];
  }
  aliasSelection(target, receiver) {
    return this.selection ??= new Proxy(target._.selectedFields, new SubquerySelectionAliasProxyHandler(receiver, this.alias));
  }
};
var ColumnAliasProxyHandler = class {
  alias;
  static [entityKind] = "ColumnAliasProxyHandler";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  constructor(alias) {
    this.alias = alias;
  }
  get(target, prop) {
    if (prop === "isAlias") return true;
    if (prop === "name") return this.alias;
    if (prop === "keyAsName") return false;
    if (prop === OriginalColumn) return () => target;
    return target[prop];
  }
};
var RelationTableAliasProxyHandler = class {
  alias;
  static [entityKind] = "RelationTableAliasProxyHandler";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  constructor(alias) {
    this.alias = alias;
  }
  get(target, prop) {
    if (prop === "sourceTable") return aliasedTable(target.sourceTable, this.alias);
    return target[prop];
  }
};
function aliasedTable(table, tableAlias) {
  return isChunk(table, chunkKindOf(table), chunkKinds.subquery) ? new Proxy(table, new SubqueryAliasProxyHandler(tableAlias)) : new Proxy(table, new TableAliasProxyHandler(tableAlias, false, false));
}
function aliasedTableSQL(table) {
  const schema = table[Table.Symbol.Schema];
  const name = sql.identifier(table[Table.Symbol.OriginalName]);
  return schema ? sql`${sql.identifier(schema)}.${name} ${table}` : sql`${name} ${table}`;
}
function aliasedColumn(column, alias) {
  return new Proxy(column, new ColumnAliasProxyHandler(alias));
}
Column.prototype.as = function(alias) {
  return aliasedColumn(this, alias);
};
function getOriginalColumnFromAlias(column) {
  return column[OriginalColumn]();
}

// node_modules/drizzle-orm/utils.js
function resolveNullableObjectPaths(columns2, joinsNotNullableMap) {
  if (!joinsNotNullableMap) return void 0;
  const tableOf = /* @__PURE__ */ new Map();
  const order2 = [];
  const seen = /* @__PURE__ */ new Set();
  for (const { path, field, fieldType } of columns2) {
    if (path.length < 2) continue;
    const key = path[0];
    if (!seen.has(key)) {
      seen.add(key);
      order2.push(key);
    }
    if (fieldType !== "Column") continue;
    const tableName = getTableName(field.table);
    const current = tableOf.get(key);
    if (current === void 0) tableOf.set(key, tableName);
    else if (current !== false && current !== tableName) tableOf.set(key, false);
  }
  const result = [];
  for (const key of order2) {
    const table = tableOf.get(key);
    if (typeof table === "string" && !joinsNotNullableMap[table]) result.push(key);
  }
  return result;
}
function nullablePathTargets(columns2, nullableObjectPaths) {
  const targets = new Array(nullableObjectPaths.length);
  for (let i = 0; i < nullableObjectPaths.length; ++i) {
    const key = nullableObjectPaths[i];
    const leaves = [];
    for (let j = 0; j < columns2.length; ++j) {
      const cp = columns2[j].path;
      if (cp.length > 1 && cp[0] === key) leaves.push(j);
    }
    targets[i] = {
      key,
      leaves
    };
  }
  return targets;
}
var FnConstructor = Object.getPrototypeOf(() => null).constructor;
function makeJitQueryMapperInner(columns2, nullableObjectPaths) {
  const preFn = [];
  const fn = [];
  fn.push(`const [ ${columns2.map((_, i) => `c${i}`).join(", ")} ] = rows[i];`);
  const descendantIds = {};
  const nullableKeys = new Set(nullableObjectPaths ?? []);
  const decodes = new Array(columns2.length);
  for (let idx = 0; idx < columns2.length; ++idx) {
    const { field, fieldType, path, codec, arrayDimensions } = columns2[idx];
    let decoder;
    let decoderStr;
    let decoderFieldDestructure;
    switch (fieldType) {
      case "Column":
        decoder = field;
        decoderFieldDestructure = `field: decoder${idx}`;
        break;
      case "SQL":
        decoder = field.decoder;
        decoderFieldDestructure = `field: { decoder: decoder${idx} }`;
        break;
      case "Subquery":
        decoder = field._.sql.decoder;
        decoderFieldDestructure = `field: { _: { sql: { decoder: decoder${idx} } } }`;
        break;
      default:
        decoder = field.sql.decoder;
        decoderFieldDestructure = `field: { sql: { decoder: decoder${idx} } }`;
    }
    decoderStr = `decoder${idx}.mapFromDriverValue`;
    if (decoder.mapFromDriverValue.isNoop) decoderStr = "";
    if (decoderStr) preFn.push(`const { ${decoderFieldDestructure}${codec ? `, codec: codec${idx}` : ""} } = columns[${idx}];`);
    else if (codec) preFn.push(`const { codec: codec${idx} } = columns[${idx}];`);
    const colStr = `c${idx}`;
    let decodedValue = colStr;
    if (codec) decodedValue = `codec${idx}(${decodedValue}, ${arrayDimensions})`;
    if (decoderStr) decodedValue = `${decoderStr}(${decodedValue})`;
    decodes[idx] = colStr === decodedValue ? `${colStr}` : `${colStr} === null ? ${colStr} : ${decodedValue}`;
    if (path.length > 1) (descendantIds[path[0]] ??= []).push(colStr);
  }
  fn.push(`mapped[i] = {`);
  let currentObjectPath = [];
  for (let idx = 0; idx < columns2.length; ++idx) {
    const { path } = columns2[idx];
    const jsonPath = path.map((e) => JSON.stringify(e));
    const decodedValue = decodes[idx];
    const objectPath = path.slice(0, -1);
    let commonLen = 0;
    while (commonLen < currentObjectPath.length && commonLen < objectPath.length && currentObjectPath[commonLen] === objectPath[commonLen]) commonLen++;
    for (let d = currentObjectPath.length - 1; d >= commonLen; --d) fn.push(`${"	".repeat(d + 1)}},`);
    for (let d = commonLen; d < objectPath.length; ++d) {
      const nullable = d === 0 && nullableKeys.has(path[0]);
      fn.push(`${"	".repeat(d + 1)}${jsonPath[d]}: ${nullable ? `${descendantIds[path[0]].map((c) => `${c} === null`).join(" && ")} ? null : {` : "{"}`);
    }
    currentObjectPath = objectPath;
    fn.push(`${"	".repeat(path.length)}${jsonPath[path.length - 1]}: ${decodedValue},`);
  }
  for (let d = currentObjectPath.length - 1; d >= 0; --d) fn.push(`${"	".repeat(d + 1)}},`);
  fn.push(`};`);
  return `${preFn.length ? `${preFn.join("\n	")}
	` : ""}for (let i = 0; i < length; ++i) {
		${fn.join("\n		")}
	}`;
}
function makeJitQueryMapper(columns2, nullableObjectPaths) {
  const internals = `	"use strict";
	const { columns } = this;
	const { length } = rows;
	const mapped = new Array(length);
	${makeJitQueryMapperInner(columns2, nullableObjectPaths)}
	return mapped;
	//# sourceURL=drizzle:jit-query-mapper`;
  return Object.assign(new FnConstructor("rows", internals).bind({ columns: columns2 }), { body: `function jitQueryMapper (rows) {
${internals}
}` });
}
function jitCompatCheck(isEnabled) {
  if (!isEnabled) return false;
  try {
    const res = new FnConstructor("input", '"use strict"; return input;')(true);
    if (res !== true) {
      console.warn("Unable to use jit mappers due to incompatibility: corrupted jit function output.\nFalling back to premade mappers.\nError details:");
      console.error(`Expected to receive \`true\`, got: ${res}`);
    }
    return true;
  } catch (e) {
    console.warn("Unable to use jit mappers due to incompatibility.\nFalling back to premade mappers.\nError details:");
    console.error(e);
    return false;
  }
}
function makeDefaultQueryMapper(columns2, nullableObjectPaths) {
  const interpretedData = new Array(columns2.length);
  for (let i = 0; i < columns2.length; ++i) {
    const { field, fieldType, codec, arrayDimensions } = columns2[i];
    let decoderSrc;
    switch (fieldType) {
      case "Column":
        decoderSrc = field;
        break;
      case "SQL":
        decoderSrc = field.decoder;
        break;
      case "Subquery":
        decoderSrc = field._.sql.decoder;
        break;
      default:
        decoderSrc = field.sql.decoder;
    }
    let decoder;
    if (decoderSrc.mapFromDriverValue.isNoop) decoder = codec ? (v) => codec(v, arrayDimensions) : void 0;
    else decoder = codec ? (v) => decoderSrc.mapFromDriverValue(codec(v, arrayDimensions)) : (v) => decoderSrc.mapFromDriverValue(v);
    interpretedData[i] = decoder;
  }
  const targets = nullableObjectPaths?.length ? nullablePathTargets(columns2, nullableObjectPaths) : void 0;
  return ((rows) => {
    const { length: rowLength } = rows;
    const output = new Array(rowLength);
    for (let j = 0; j < rowLength; ++j) {
      const row = rows[j];
      const result = {};
      for (let i = 0; i < columns2.length; ++i) {
        const { path } = columns2[i];
        let node = result;
        for (let p = 0; p < path.length; ++p) {
          const pathChunk = path[p];
          if (p < path.length - 1) {
            if (!(pathChunk in node)) node[pathChunk] = {};
            node = node[pathChunk];
          } else {
            const decoder = interpretedData[i];
            const rawValue = row[i];
            node[pathChunk] = rawValue === null ? null : decoder ? decoder(rawValue) : rawValue;
          }
        }
      }
      if (targets) for (let i = 0; i < targets.length; ++i) {
        const { key, leaves } = targets[i];
        let allNull = true;
        for (let j2 = 0; j2 < leaves.length; ++j2) if (row[leaves[j2]] !== null) {
          allNull = false;
          break;
        }
        if (allNull) result[key] = null;
      }
      output[j] = result;
    }
    return output;
  });
}
function orderSelectedFields(fields, pathPrefix, codecs, result = []) {
  const entries = Object.entries(fields);
  for (let i = 0; i < entries.length; ++i) {
    const [name, field] = entries[i];
    if (typeof name !== "string") return result;
    const newPath = pathPrefix ? [...pathPrefix, name] : [name];
    if (is(field, Column)) result.push({
      path: newPath,
      field,
      fieldType: "Column",
      codec: codecs?.get(field, "normalize"),
      arrayDimensions: field.dimensions,
      column: field
    });
    else if (is(field, SQL)) {
      const col = getColumnFromDecoder(field);
      result.push(col ? {
        path: newPath,
        field,
        fieldType: "SQL",
        codec: codecs?.get(col, "normalize"),
        arrayDimensions: col.dimensions,
        column: col
      } : {
        path: newPath,
        field,
        fieldType: "SQL"
      });
    } else if (is(field, SQL.Aliased)) {
      const col = getColumnFromDecoder(field);
      result.push(col ? {
        path: newPath,
        field,
        fieldType: "SQL.Aliased",
        codec: codecs?.get(col, "normalize"),
        arrayDimensions: col.dimensions,
        column: col
      } : {
        path: newPath,
        field,
        fieldType: "SQL.Aliased"
      });
    } else if (is(field, Subquery)) {
      let column;
      const entry = Object.values(field._.selectedFields)[0];
      let fieldDecoder;
      if (is(entry, Column)) {
        column = entry;
        fieldDecoder = entry;
      } else if (is(entry, SQL)) {
        column = getColumnFromDecoder(entry);
        fieldDecoder = entry.decoder;
      } else {
        column = getColumnFromDecoder(entry);
        fieldDecoder = entry.sql.decoder;
      }
      if (fieldDecoder) field._.sql.decoder = fieldDecoder;
      result.push(column ? {
        path: newPath,
        field,
        fieldType: "Subquery",
        codec: codecs?.get(column, "normalize"),
        arrayDimensions: column.dimensions,
        column
      } : {
        path: newPath,
        field,
        fieldType: "Subquery"
      });
    } else if (is(field, Table)) orderSelectedFields(field[Table.Symbol.Columns], newPath, codecs, result);
    else orderSelectedFields(field, newPath, codecs, result);
  }
  return result;
}
function getColumnFromDecoder(source) {
  const { decoder } = source.getSQL();
  return isChunk(decoder, chunkKindOf(decoder), chunkKinds.column) ? decoder : void 0;
}
function haveSameKeys(left, right) {
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  if (leftKeys.length !== rightKeys.length) return false;
  for (const [index2, key] of leftKeys.entries()) if (key !== rightKeys[index2]) return false;
  return true;
}
function mapUpdateSet(table, values) {
  const entries = Object.entries(values).filter(([, value]) => value !== void 0);
  if (entries.length === 0) throw new Error("No values to set");
  const mapped = new Array(entries.length);
  for (let i = 0; i < entries.length; ++i) {
    const [key, value] = entries[i];
    const kind = chunkKindOf(value);
    if (isChunk(value, kind, chunkKinds.sql) || isChunk(value, kind, chunkKinds.column)) mapped[i] = [key, value];
    else mapped[i] = [key, new Param(value, table[Table.Symbol.Columns][key])];
  }
  return Object.fromEntries(mapped);
}
function applyMixins(baseClass, extendedClasses) {
  for (const extendedClass of extendedClasses) for (const name of Object.getOwnPropertyNames(extendedClass.prototype)) {
    if (name === "constructor") continue;
    Object.defineProperty(baseClass.prototype, name, Object.getOwnPropertyDescriptor(extendedClass.prototype, name) || /* @__PURE__ */ Object.create(null));
  }
}
function getTableColumns(table) {
  return table[Table.Symbol.Columns];
}
function getTableLikeName(table) {
  const kind = chunkKindOf(table);
  return isChunk(table, kind, chunkKinds.subquery) ? table._.alias : isChunk(table, kind, chunkKinds.view) ? table[ViewBaseConfig].name : isChunk(table, kind, chunkKinds.sql) ? void 0 : table[Table.Symbol.IsAlias] ? table[Table.Symbol.Name] : table[Table.Symbol.BaseName];
}
function getColumnNameAndConfig(a, b) {
  return {
    name: typeof a === "string" && a.length > 0 ? a : "",
    config: typeof a === "object" ? a : b
  };
}
var textEncoder;
var getTextEncoder = () => {
  if (textEncoder !== void 0) return textEncoder;
  return textEncoder = typeof TextEncoder === "function" ? new TextEncoder() : null;
};
function encodeUtf8IntoJs(value, dest, offset) {
  let pos = offset;
  for (let i = 0; i < value.length; ++i) {
    let code = value.charCodeAt(i);
    if (code < 128) {
      dest[pos++] = code;
      continue;
    }
    if (code < 2048) {
      dest[pos++] = 192 | code >> 6;
      dest[pos++] = 128 | code & 63;
      continue;
    }
    if (code >= 55296 && code <= 57343) {
      const next = i + 1 < value.length ? value.charCodeAt(i + 1) : 0;
      if (code <= 56319 && next >= 56320 && next <= 57343) {
        code = 65536 + (code - 55296 << 10) + (next - 56320);
        ++i;
        dest[pos++] = 240 | code >> 18;
        dest[pos++] = 128 | code >> 12 & 63;
        dest[pos++] = 128 | code >> 6 & 63;
        dest[pos++] = 128 | code & 63;
        continue;
      }
      code = 65533;
    }
    dest[pos++] = 224 | code >> 12;
    dest[pos++] = 128 | code >> 6 & 63;
    dest[pos++] = 128 | code & 63;
  }
  return pos - offset;
}
function encodeUtf8(value) {
  const encoder = getTextEncoder();
  if (encoder) return encoder.encode(value);
  const dest = new Uint8Array(value.length * 3);
  return dest.subarray(0, encodeUtf8IntoJs(value, dest, 0));
}
var textDecoder2 = typeof TextDecoder === "function" ? new TextDecoder() : null;
function decodeUtf8(bytes) {
  if (textDecoder2) return textDecoder2.decode(bytes);
  let out = "";
  let units = [];
  const emit = (code) => {
    if (code > 65535) {
      code -= 65536;
      units.push(55296 + (code >> 10), 56320 + (code & 1023));
    } else units.push(code);
    if (units.length >= 8192) {
      out += String.fromCharCode.apply(null, units);
      units = [];
    }
  };
  let codePoint = 0;
  let needed = 0;
  let seen = 0;
  let lower = 128;
  let upper = 191;
  for (let i = 0; i < bytes.length; ++i) {
    const byte = bytes[i];
    if (needed === 0) {
      if (byte <= 127) emit(byte);
      else if (byte >= 194 && byte <= 223) {
        needed = 1;
        codePoint = byte & 31;
      } else if (byte >= 224 && byte <= 239) {
        if (byte === 224) lower = 160;
        if (byte === 237) upper = 159;
        needed = 2;
        codePoint = byte & 15;
      } else if (byte >= 240 && byte <= 244) {
        if (byte === 240) lower = 144;
        if (byte === 244) upper = 143;
        needed = 3;
        codePoint = byte & 7;
      } else emit(65533);
      continue;
    }
    if (byte < lower || byte > upper) {
      codePoint = needed = seen = 0;
      lower = 128;
      upper = 191;
      emit(65533);
      --i;
      continue;
    }
    lower = 128;
    upper = 191;
    codePoint = codePoint << 6 | byte & 63;
    if (++seen === needed) {
      emit(codePoint);
      codePoint = needed = seen = 0;
    }
  }
  if (needed !== 0) emit(65533);
  return out + String.fromCharCode.apply(null, units);
}
function memoizeEscape(escape, limit = 4096) {
  const cache = /* @__PURE__ */ new Map();
  return (name) => {
    let escaped = cache.get(name);
    if (escaped === void 0) {
      if (cache.size >= limit) cache.clear();
      escaped = escape(name);
      cache.set(name, escaped);
    }
    return escaped;
  };
}

// node_modules/drizzle-orm/relations.js
var Relation = class {
  targetTableName;
  static [entityKind] = "RelationV2";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  fieldName;
  sourceColumns;
  targetColumns;
  alias;
  where;
  sourceTable;
  targetTable;
  through;
  throughTable;
  isFilterReversed;
  constructor(targetTable, targetTableName) {
    this.targetTableName = targetTableName;
    this.targetTable = targetTable;
  }
};
var One = class extends Relation {
  static [entityKind] = "OneV2";
  relationType = "one";
  optional;
  constructor(tables, targetTable, targetTableName, config) {
    super(targetTable, targetTableName);
    this.alias = config?.alias;
    if (config && "where" in config) {
      if (config.where === void 0) throw new Error(`Unexpected 'undefined' in filter value. Use 'EmptyFilter' if you want the filter field to be skipped.`);
      this.where = config.where;
    } else this.where = EmptyFilter;
    const from = config?.from ? Array.isArray(config.from) ? config.from : [config.from] : void 0;
    const to = config?.to ? Array.isArray(config.to) ? config.to : [config.to] : void 0;
    if (from) {
      for (const { _: { through } } of from) if (through) this.throughTable ??= tables[through._.tableName];
      this.sourceColumns = from;
    }
    if (to) {
      for (const { _: { through } } of to) if (through) this.throughTable ??= tables[through._.tableName];
      this.targetColumns = to;
    }
    if (this.throughTable) this.through = {
      source: from?.flatMap((c) => c._.through ?? []) ?? [],
      target: to?.flatMap((c) => c._.through ?? []) ?? []
    };
    this.optional = config?.optional ?? true;
  }
};
var Many = class extends Relation {
  config;
  static [entityKind] = "ManyV2";
  relationType = "many";
  constructor(tables, targetTable, targetTableName, config) {
    super(targetTable, targetTableName);
    this.config = config;
    this.alias = config?.alias;
    if (config && "where" in config) {
      if (config.where === void 0) throw new Error(`Unexpected 'undefined' in filter value. Use 'EmptyFilter' if you want the filter field to be skipped.`);
      this.where = config.where;
    } else this.where = EmptyFilter;
    const from = config?.from ? Array.isArray(config.from) ? config.from : [config.from] : void 0;
    const to = config?.to ? Array.isArray(config.to) ? config.to : [config.to] : void 0;
    if (from) {
      for (const { _: { through } } of from) if (through) this.throughTable ??= tables[through._.tableName];
      this.sourceColumns = from;
    }
    if (to) {
      for (const { _: { through } } of to) if (through) this.throughTable ??= tables[through._.tableName];
      this.targetColumns = to;
    }
    if (this.throughTable) this.through = {
      source: from?.flatMap((c) => c._.through ?? []) ?? [],
      target: to?.flatMap((c) => c._.through ?? []) ?? []
    };
  }
};
var AggregatedField = class {
  static [entityKind] = "AggregatedField";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  table;
  onTable(table) {
    this.table = table;
    return this;
  }
};
var Count = class extends AggregatedField {
  static [entityKind] = "AggregatedFieldCount";
  query;
  getSQL() {
    if (!this.query) {
      if (!this.table) throw new Error("Table must be set before building aggregate field");
      this.query = new SQL(getTableAsAliasSQL(this.table, [
        commonStringChunks["select count(*) as "],
        sql.identifier("r"),
        commonStringChunks[" from "]
      ])).mapWith(Number);
    }
    return this.query;
  }
};
var operators = {
  and,
  between,
  eq,
  exists,
  gt,
  gte,
  ilike,
  inArray,
  arrayContains,
  arrayContained,
  arrayOverlaps,
  isNull,
  isNotNull,
  like,
  lt,
  lte,
  ne,
  not,
  notBetween,
  notExists,
  notLike,
  notIlike,
  notInArray,
  or,
  sql
};
var orderByOperators = {
  sql,
  asc,
  desc
};
function mapRelationalRow(rows, isOne, buildQueryResultSelection, parseJson = false, parseJsonIfString = false, useJsonMappers = true) {
  const maxIdx = isOne ? 1 : rows.length;
  const decoders = buildQueryResultSelection.map(({ field, fieldType, codec, arrayDimensions, subqueryDecoder }) => {
    let decoder;
    switch (fieldType) {
      case "Column":
        decoder = field;
        break;
      case "SQL":
        decoder = field.decoder;
        break;
      case "SQL.Aliased":
        decoder = field.sql.decoder;
        break;
      case "Subquery":
        decoder = subqueryDecoder ?? noopDecoder;
        break;
      case "Nested":
        decoder = noopDecoder;
        break;
      default:
        decoder = field.getSQL().decoder;
    }
    if (useJsonMappers && field.mapFromJsonValue) return (v) => field.mapFromJsonValue(v);
    return decoder.mapFromDriverValue.isNoop ? codec ? (value) => codec(value, arrayDimensions) : void 0 : codec ? (value) => decoder.mapFromDriverValue(codec(value, arrayDimensions)) : (value) => decoder.mapFromDriverValue(value);
  });
  for (let i = 0; i < maxIdx; ++i) {
    const row = isOne ? rows : rows[i];
    for (let selectionItemIdx = 0; selectionItemIdx < buildQueryResultSelection.length; ++selectionItemIdx) {
      const selectionItem = buildQueryResultSelection[selectionItemIdx];
      if (selectionItem.selection) {
        if (row[selectionItem.key] === null) continue;
        if (parseJson) {
          row[selectionItem.key] = JSON.parse(row[selectionItem.key]);
          if (row[selectionItem.key] === null) continue;
        } else if (parseJsonIfString && typeof row[selectionItem.key] === "string") row[selectionItem.key] = JSON.parse(row[selectionItem.key]);
        if (selectionItem.isArray) {
          mapRelationalRow(row[selectionItem.key], false, selectionItem.selection, false, parseJsonIfString);
          continue;
        }
        mapRelationalRow(row[selectionItem.key], true, selectionItem.selection, false, parseJsonIfString);
        continue;
      }
      if (row[selectionItem.key] === null) continue;
      const decoder = decoders[selectionItemIdx];
      if (!decoder) continue;
      row[selectionItem.key] = decoder(row[selectionItem.key]);
    }
  }
  return rows;
}
function mapRelationalRowFromArrays(rows, isOne, buildQueryResultSelection, parseJson = false, parseJsonIfString = false) {
  const maxIdx = isOne ? 1 : rows.length;
  const decoders = buildQueryResultSelection.map(({ field, fieldType, codec, arrayDimensions, subqueryDecoder }) => {
    let decoder;
    switch (fieldType) {
      case "Column":
        decoder = field;
        break;
      case "SQL":
        decoder = field.decoder;
        break;
      case "SQL.Aliased":
        decoder = field.sql.decoder;
        break;
      case "Subquery":
        decoder = subqueryDecoder ?? noopDecoder;
        break;
      case "Nested":
        decoder = noopDecoder;
        break;
      default:
        decoder = field.getSQL().decoder;
    }
    return decoder.mapFromDriverValue.isNoop ? codec ? (value) => codec(value, arrayDimensions) : void 0 : codec ? (value) => decoder.mapFromDriverValue(codec(value, arrayDimensions)) : (value) => decoder.mapFromDriverValue(value);
  });
  const results = new Array(maxIdx);
  for (let i = 0; i < maxIdx; ++i) {
    const row = isOne ? rows : rows[i];
    const result = {};
    for (let selectionItemIdx = 0; selectionItemIdx < buildQueryResultSelection.length; ++selectionItemIdx) {
      const selectionItem = buildQueryResultSelection[selectionItemIdx];
      let value = row[selectionItemIdx];
      if (selectionItem.selection) {
        if (value === null) {
          result[selectionItem.key] = null;
          continue;
        }
        if (parseJson) {
          value = JSON.parse(value);
          if (value === null) {
            result[selectionItem.key] = null;
            continue;
          }
        } else if (parseJsonIfString && typeof value === "string") value = JSON.parse(value);
        if (selectionItem.isArray) mapRelationalRow(value, false, selectionItem.selection, false, parseJsonIfString);
        else mapRelationalRow(value, true, selectionItem.selection, false, parseJsonIfString);
        result[selectionItem.key] = value;
        continue;
      }
      if (value === null) {
        result[selectionItem.key] = null;
        continue;
      }
      const decoder = decoders[selectionItemIdx];
      result[selectionItem.key] = decoder ? decoder(value) : value;
    }
    results[i] = result;
  }
  return isOne ? results[0] : results;
}
function makeDefaultRqbMapper({ selection, isFirst, parseJson, parseJsonIfString, rootJsonMappers, arrayModeRoot }) {
  return ((rows) => {
    if (isFirst && !rows[0]) return rows[0];
    return arrayModeRoot ? mapRelationalRowFromArrays(isFirst ? rows[0] : rows, isFirst, selection, parseJson, parseJsonIfString) : mapRelationalRow(isFirst ? rows[0] : rows, isFirst, selection, parseJson, parseJsonIfString, rootJsonMappers);
  });
}
function makeJitRqbMapperInner(selection, rowExpr, selectionVar, parseJson, parseJsonIfString, useJsonMappers, preFn, counter, accessByIdx) {
  const bodyStmts = [];
  const literalEntries = [];
  let hasWork = false;
  const fieldVars = selection.map(() => `c${counter.n++}`);
  const destructurePieces = selection.map((item2, idx) => accessByIdx ? fieldVars[idx] : `${JSON.stringify(item2.key)}: ${fieldVars[idx]}`);
  bodyStmts.push(accessByIdx ? `let [ ${destructurePieces.join(", ")} ] = ${rowExpr};` : `let { ${destructurePieces.join(", ")} } = ${rowExpr};`);
  for (const [idx, { field, fieldType, key, codec, isArray, selection: innerSelection, arrayDimensions, subqueryDecoder }] of selection.entries()) {
    const sel = `${selectionVar}[${idx}]`;
    const keyStr = JSON.stringify(key);
    const slot = fieldVars[idx];
    if (innerSelection) {
      if (parseJson) {
        bodyStmts.push(`if (${slot} !== null) ${slot} = JSON.parse(${slot});`);
        hasWork = true;
      } else if (parseJsonIfString) {
        bodyStmts.push(`if (typeof ${slot} === 'string') ${slot} = JSON.parse(${slot});`);
        hasWork = true;
      }
      const nestedSelVar = `s${counter.n++}`;
      const savedPreFnLen = preFn.length;
      preFn.push(`const { selection: ${nestedSelVar} } = ${sel};`);
      if (isArray) {
        const j = `j${counter.n++}`;
        const inner = makeJitRqbMapperInner(innerSelection, `${slot}[${j}]`, nestedSelVar, false, parseJsonIfString, true, preFn, counter, false);
        if (inner.hasWork) {
          hasWork = true;
          bodyStmts.push(`if (${slot} !== null) {`);
          bodyStmts.push(`	for (let ${j} = 0; ${j} < ${slot}.length; ++${j}) {`);
          for (const s of inner.bodyStmts) bodyStmts.push(`		${s}`);
          bodyStmts.push(`		${slot}[${j}] = ${inner.literal};`);
          bodyStmts.push(`	}`);
          bodyStmts.push(`}`);
        } else preFn.splice(savedPreFnLen, 1);
      } else {
        const inner = makeJitRqbMapperInner(innerSelection, slot, nestedSelVar, false, parseJsonIfString, true, preFn, counter, false);
        if (inner.hasWork) {
          hasWork = true;
          bodyStmts.push(`if (${slot} !== null) {`);
          for (const s of inner.bodyStmts) bodyStmts.push(`	${s}`);
          bodyStmts.push(`	${slot} = ${inner.literal};`);
          bodyStmts.push(`}`);
        } else preFn.splice(savedPreFnLen, 1);
      }
      literalEntries.push(`${keyStr}: ${slot}`);
      continue;
    }
    let decoderExpr = "";
    let destructure = "";
    let bypassCodecs = false;
    switch (fieldType) {
      case "Column":
        if (useJsonMappers && field.mapFromJsonValue) {
          bypassCodecs = true;
          const id = counter.n++;
          destructure = `field: dec${id}`;
          decoderExpr = `dec${id}.mapFromJsonValue`;
        } else if (!field.mapFromDriverValue.isNoop) {
          const id = counter.n++;
          destructure = `field: dec${id}`;
          decoderExpr = `dec${id}.mapFromDriverValue`;
        }
        break;
      case "SQL":
        if (useJsonMappers && field.decoder.mapFromJsonValue) {
          bypassCodecs = true;
          const id = counter.n++;
          destructure = `field: { decoder: dec${id} }`;
          decoderExpr = `dec${id}.mapFromJsonValue`;
        } else if (!field.decoder.mapFromDriverValue.isNoop) {
          const id = counter.n++;
          destructure = `field: { decoder: dec${id} }`;
          decoderExpr = `dec${id}.mapFromDriverValue`;
        }
        break;
      case "SQL.Aliased":
        if (useJsonMappers && field.sql.decoder.mapFromJsonValue) {
          bypassCodecs = true;
          const id = counter.n++;
          destructure = `field: { sql: { decoder: dec${id} } }`;
          decoderExpr = `dec${id}.mapFromJsonValue`;
        } else if (!field.sql.decoder.mapFromDriverValue.isNoop) {
          const id = counter.n++;
          destructure = `field: { sql: { decoder: dec${id} } }`;
          decoderExpr = `dec${id}.mapFromDriverValue`;
        }
        break;
      case "Subquery":
        if (useJsonMappers && subqueryDecoder?.mapFromJsonValue) {
          bypassCodecs = true;
          const id = counter.n++;
          destructure = `subqueryDecoder: dec${id}`;
          decoderExpr = `dec${id}.mapFromJsonValue`;
        } else if (subqueryDecoder && !subqueryDecoder.mapFromDriverValue.isNoop) {
          const id = counter.n++;
          destructure = `subqueryDecoder: dec${id}`;
          decoderExpr = `dec${id}.mapFromDriverValue`;
        }
        break;
      case "Nested":
        break;
      default: {
        const sqlExpr = field.getSQL();
        if (useJsonMappers && sqlExpr.decoder.mapFromJsonValue) {
          bypassCodecs = true;
          const id = counter.n++;
          preFn.push(`const dec${id} = ${sel}.field.getSQL().decoder;`);
          decoderExpr = `dec${id}.mapFromJsonValue`;
        } else if (!sqlExpr.decoder.mapFromDriverValue.isNoop) {
          const id = counter.n++;
          preFn.push(`const dec${id} = ${sel}.field.getSQL().decoder;`);
          decoderExpr = `dec${id}.mapFromDriverValue`;
        }
      }
    }
    let codecVar = "";
    if (!bypassCodecs && codec) codecVar = `codec${counter.n++}`;
    if (destructure || codecVar) {
      const parts = [];
      if (destructure) parts.push(destructure);
      if (codecVar) parts.push(`codec: ${codecVar}`);
      preFn.push(`const { ${parts.join(", ")} } = ${sel};`);
    }
    if (decoderExpr || codecVar) {
      hasWork = true;
      let decoded = slot;
      if (codecVar) decoded = `${codecVar}(${decoded}, ${arrayDimensions})`;
      if (decoderExpr) decoded = `${decoderExpr}(${decoded})`;
      literalEntries.push(`${keyStr}: ${slot} === null ? null : ${decoded}`);
    } else literalEntries.push(`${keyStr}: ${slot}`);
  }
  return {
    bodyStmts,
    literal: `{ ${literalEntries.join(", ")} }`,
    hasWork
  };
}
function makeJitRqbMapper({ selection, isFirst, parseJson, parseJsonIfString, rootJsonMappers, arrayModeRoot }) {
  const preFn = [];
  const inner = makeJitRqbMapperInner(selection, "row", "selection", parseJson, parseJsonIfString, arrayModeRoot ? false : rootJsonMappers, preFn, { n: 0 }, !!arrayModeRoot);
  const lines = [];
  lines.push(`	"use strict";
	const { selection } = this;`);
  for (const p of preFn) lines.push(`	${p}`);
  if (arrayModeRoot) {
    if (isFirst) {
      lines.push(`	const row = rows[0];`);
      lines.push(`	if (!row) return undefined;`);
      for (const s of inner.bodyStmts) lines.push(`	${s}`);
      lines.push(`	return ${inner.literal};`);
    } else {
      lines.push(`	const { length } = rows;`);
      lines.push(`	const mapped = new Array(length);`);
      lines.push(`	for (let i = 0; i < length; ++i) {`);
      lines.push(`		const row = rows[i];`);
      for (const s of inner.bodyStmts) lines.push(`		${s}`);
      lines.push(`		mapped[i] = ${inner.literal};`);
      lines.push(`	}`);
      lines.push(`	return mapped;`);
    }
  } else if (!inner.hasWork) lines.push(isFirst ? `	return rows[0];` : `	return rows;`);
  else if (isFirst) {
    lines.push(`	const row = rows[0];`);
    lines.push(`	if (!row) return undefined;`);
    for (const s of inner.bodyStmts) lines.push(`	${s}`);
    lines.push(`	rows[0] = ${inner.literal};`);
    lines.push(`	return rows[0];`);
  } else {
    lines.push(`	for (let i = 0; i < rows.length; ++i) {`);
    lines.push(`		const row = rows[i];`);
    for (const s of inner.bodyStmts) lines.push(`		${s}`);
    lines.push(`		rows[i] = ${inner.literal};`);
    lines.push(`	}`);
    lines.push(`	return rows;`);
  }
  lines.push("	//# sourceURL=drizzle:jit-relational-query-mapper");
  const compiled = lines.join("\n");
  return Object.assign(new FnConstructor("rows", compiled).bind({ selection }), { body: `function jitRqbMapper (rows) {
${compiled}
}` });
}
var RelationsBuilderTable = class {
  static [entityKind] = "RelationsBuilderTable";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  _;
  constructor(table, name) {
    this._ = {
      name,
      table
    };
  }
};
var RelationsBuilderColumn = class {
  static [entityKind] = "RelationsBuilderColumn";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  _;
  constructor(column, tableName, key) {
    this._ = {
      tableName,
      column,
      key
    };
  }
  through(column) {
    return new RelationsBuilderJunctionColumn(this._.column, this._.tableName, this._.key, column);
  }
};
var RelationsBuilderJunctionColumn = class {
  static [entityKind] = "RelationsBuilderColumn";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  _;
  constructor(column, tableName, key, through) {
    this._ = {
      tableName,
      column,
      through,
      key
    };
  }
};
var RelationsHelperStatic = class {
  static [entityKind] = "RelationsHelperStatic";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  constructor(tables) {
    const one = {};
    const many = {};
    for (const [tableName, table] of Object.entries(tables)) {
      one[tableName] = (config) => {
        return new One(tables, table, tableName, config);
      };
      many[tableName] = (config) => {
        return new Many(tables, table, tableName, config);
      };
    }
    this.one = one;
    this.many = many;
  }
  one;
  many;
  /** @internal - to be reworked */
  aggs = { count() {
    return new Count();
  } };
};
function fieldSelectionToSQL(table, target) {
  const field = table[TableColumns][target];
  const kind = chunkKindOf(field);
  if (isChunk(field, kind, chunkKinds.column)) return field;
  return new SQL([
    table,
    commonStringChunks["."],
    sql.identifier(isChunk(field, kind, chunkKinds.aliased) ? field.fieldAlias : target)
  ]);
}
var ConditionsCollector = class {
  chunks;
  separator;
  static [entityKind] = "ConditionsCollector";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  start;
  count = 0;
  mark = 0;
  conditionStart = 0;
  constructor(chunks, separator) {
    this.chunks = chunks;
    this.separator = separator;
    this.start = chunks.length;
    chunks.push(void 0);
  }
  /** Must be called before pushing a condition's chunks */
  open() {
    this.mark = this.chunks.length;
    if (this.count) this.chunks.push(this.separator);
    this.conditionStart = this.chunks.length;
  }
  /** Must be called after pushing a condition's chunks, drops the condition if nothing was pushed */
  close() {
    if (this.chunks.length === this.conditionStart) {
      this.chunks.length = this.mark;
      return;
    }
    ++this.count;
  }
  push(condition) {
    if (condition === void 0) return;
    if (this.count) this.chunks.push(this.separator);
    this.chunks.push(condition);
    ++this.count;
  }
  pushChunks(condition) {
    if (!condition?.length) return;
    if (this.count) this.chunks.push(this.separator);
    for (let i = 0; i < condition.length; ++i) this.chunks.push(condition[i]);
    ++this.count;
  }
  /** Returns whether any condition was collected, removes reserved chunk otherwise */
  finish() {
    if (!this.count) {
      this.chunks.length = this.start;
      return false;
    }
    if (this.count > 1) {
      this.chunks[this.start] = commonStringChunks["(("];
      this.chunks.push(commonStringChunks["))"]);
    }
    return true;
  }
};
function relationsFieldFilterToSQL(column, filter, collectTo = []) {
  if (filter === EmptyFilter) return void 0;
  if (filter === void 0) throw new Error(`Unexpected 'undefined' in filter value. Use 'EmptyFilter' if you want the filter field to be skipped.`);
  if (typeof filter !== "object" || is(filter, Placeholder)) {
    collectTo.push(eq(column, filter));
    return collectTo;
  }
  const entries = Object.entries(filter);
  if (!entries.length) return void 0;
  const conditions = new ConditionsCollector(collectTo, commonStringChunks[") and ("]);
  for (const [target, value] of entries) {
    if (value === EmptyFilter) continue;
    if (value === void 0) throw new Error(`Unexpected 'undefined' in filter value. Use 'EmptyFilter' if you want the filter field to be skipped.`);
    switch (target) {
      case "NOT": {
        conditions.open();
        const notStart = collectTo.length;
        collectTo.push(commonStringChunks["not ("]);
        relationsFieldFilterToSQL(column, value, collectTo);
        if (collectTo.length === notStart + 1) collectTo.length = notStart;
        else collectTo.push(commonStringChunks[")"]);
        conditions.close();
        continue;
      }
      case "OR":
      case "AND": {
        const subFilters = value;
        if (!subFilters.length) throw new Error(`Unexpected empty array in filters' '${target}' section. Omit field or use 'EmptyFilter' if you want filter to be skipped.`);
        conditions.open();
        const subConditions = new ConditionsCollector(collectTo, target === "OR" ? commonStringChunks[") or ("] : commonStringChunks[") and ("]);
        for (const subFilter of subFilters) {
          subConditions.open();
          relationsFieldFilterToSQL(column, subFilter, collectTo);
          subConditions.close();
        }
        subConditions.finish();
        conditions.close();
        continue;
      }
      case "isNotNull":
      case "isNull":
        if (!value) continue;
        conditions.push(operators[target](column));
        continue;
      case "in":
        conditions.push(operators.inArray(column, value));
        continue;
      case "notIn":
        conditions.push(operators.notInArray(column, value));
        continue;
      default:
        conditions.push(operators[target](column, value));
        continue;
    }
  }
  return conditions.finish() ? collectTo : void 0;
}
function relationsFilterToSQL(table, filter, tableRelations = {}, tablesRelations = {}, withSubqueries, depth = 0, collectTo = []) {
  if (filter === EmptyFilter) return {
    sql: void 0,
    hasRelationFilters: false
  };
  if (filter === void 0) throw new Error(`Unexpected 'undefined' in filter value. Use 'EmptyFilter' if you want the filter field to be skipped.`);
  const entries = Object.entries(filter);
  if (!entries.length) return {
    sql: void 0,
    hasRelationFilters: false
  };
  const conditions = new ConditionsCollector(collectTo, commonStringChunks[") and ("]);
  let hasRelationFilters = false;
  const buildNested = (subFilter) => {
    if (relationsFilterToSQL(table, subFilter, tableRelations, tablesRelations, withSubqueries, depth, collectTo).hasRelationFilters) hasRelationFilters = true;
  };
  for (const [target, value] of entries) {
    if (value === EmptyFilter) continue;
    if (value === void 0) throw new Error(`Unexpected 'undefined' in filter value. Use 'EmptyFilter' if you want the filter field to be skipped.`);
    switch (target) {
      case "RAW": {
        const processed = typeof value === "function" ? value(table, operators) : value.getSQL();
        if (processed === EmptyFilter) continue;
        conditions.push(processed);
        hasRelationFilters = true;
        continue;
      }
      case "OR":
      case "AND": {
        const subFilters = value;
        if (!subFilters.length) throw new Error(`Unexpected empty array in filters' '${target}' section. Omit field or use 'EmptyFilter' if you want filter to be skipped.`);
        conditions.open();
        const subConditions = new ConditionsCollector(collectTo, target === "OR" ? commonStringChunks[") or ("] : commonStringChunks[") and ("]);
        for (const subFilter of subFilters) {
          subConditions.open();
          buildNested(subFilter);
          subConditions.close();
        }
        subConditions.finish();
        conditions.close();
        continue;
      }
      case "NOT": {
        conditions.open();
        const notStart = collectTo.length;
        collectTo.push(commonStringChunks["not ("]);
        buildNested(value);
        if (collectTo.length === notStart + 1) collectTo.length = notStart;
        else collectTo.push(commonStringChunks[")"]);
        conditions.close();
        continue;
      }
      default: {
        if (Object.prototype.hasOwnProperty.call(table[TableColumns], target) && table[TableColumns][target]) {
          conditions.open();
          relationsFieldFilterToSQL(fieldSelectionToSQL(table, target), value, collectTo);
          conditions.close();
          continue;
        }
        const relation = Object.prototype.hasOwnProperty.call(tableRelations, target) ? tableRelations[target] : void 0;
        if (!relation) throw new DrizzleError({ message: `Unknown relational filter field: "${target}"` });
        if (withSubqueries) {
          collectSubquery(withSubqueries, relation.targetTable);
          collectSubquery(withSubqueries, relation.throughTable);
        }
        const targetTable = aliasedTable(relation.targetTable, `f${depth}`);
        const throughTable = relation.throughTable ? aliasedTable(relation.throughTable, `ft${depth}`) : void 0;
        const targetConfig = tablesRelations[relation.targetTableName];
        const isExistsOnly = typeof value === "boolean";
        conditions.open();
        const conditionStart = collectTo.length;
        collectTo.push(value ? commonStringChunks["exists (select * from "] : commonStringChunks["not exists (select * from "]);
        getTableAsAliasSQL(targetTable, collectTo);
        if (throughTable) {
          collectTo.push(commonStringChunks[" inner join "]);
          getTableAsAliasSQL(throughTable, collectTo);
          collectTo.push(commonStringChunks[" on "]);
        }
        const { filter: relationFilter } = relationToSQL(relation, table, targetTable, throughTable, [], collectTo);
        collectTo.push(commonStringChunks[" where "]);
        const where = new ConditionsCollector(collectTo, commonStringChunks[") and ("]);
        where.pushChunks(relationFilter);
        if (!isExistsOnly) {
          where.open();
          const subfilter = relationsFilterToSQL(targetTable, value, targetConfig.relations, tablesRelations, withSubqueries, depth + 1, collectTo);
          where.close();
          if (!subfilter.sql) {
            collectTo.length = conditionStart;
            conditions.close();
            continue;
          }
        }
        where.finish();
        collectTo.push(commonStringChunks[")"]);
        conditions.close();
        hasRelationFilters = true;
      }
    }
  }
  return {
    sql: conditions.finish() ? collectTo : void 0,
    hasRelationFilters
  };
}
var relationsOrderAggregates = /* @__PURE__ */ new Set([
  "min",
  "max",
  "count",
  "avg",
  "first"
]);
function parseRelationsOrderValue(value, path) {
  if (typeof value !== "string") throw new DrizzleError({ message: `Invalid order "${path}": expected a string, got ${value === null ? "null" : typeof value}` });
  const parts = value.split("(");
  const direction = parts[0];
  if (direction !== "asc" && direction !== "desc") throw new DrizzleError({ message: `Invalid order "${path}": unknown direction "${direction}" in "${value}", expected "asc" or "desc"` });
  if (parts.length === 1) return { direction };
  if (parts.length > 2 || !parts[1].endsWith(")")) throw new DrizzleError({ message: `Invalid order "${path}": malformed value "${value}", expected "${direction}" or "${direction}(<aggregate>)"` });
  const aggregate = parts[1].slice(0, -1);
  if (!relationsOrderAggregates.has(aggregate)) throw new DrizzleError({ message: `Invalid order "${path}": unknown aggregate "${aggregate}" in "${value}", expected one of: ${[...relationsOrderAggregates].join(", ")}` });
  return {
    direction,
    aggregate
  };
}
function relationsOrderEntriesToSQL(table, orders, tableRelations, tablesRelations, withSubqueries, singleRowLimit, source, collectTo, start = collectTo.length) {
  for (const [target, value] of Object.entries(orders)) {
    if (!value) continue;
    const path = source ? `${source.path}.${target}` : target;
    if (Object.prototype.hasOwnProperty.call(table[TableColumns], target) && table[TableColumns][target]) {
      const { direction, aggregate } = parseRelationsOrderValue(value, path);
      if (!!aggregate !== !!source?.isAggregated) throw new DrizzleError({ message: `Invalid order "${path}": expected ${source?.isAggregated ? '"asc(<aggregate>)" or "desc(<aggregate>)", with aggregate being one of: min, max, count, avg, first' : '"asc" or "desc"'}, got "${value}"` });
      const column = fieldSelectionToSQL(table, target);
      if (collectTo.length > start) collectTo.push(commonStringChunks[", "]);
      if (!source) {
        collectTo.push(column, direction === "asc" ? commonStringChunks[" asc"] : commonStringChunks[" desc"]);
        continue;
      }
      const isSingleRowLimited = !aggregate || aggregate === "first";
      collectTo.push(commonStringChunks["(select "]);
      if (isSingleRowLimited) {
        if (singleRowLimit === "top") collectTo.push(commonStringChunks["top(1) "]);
        collectTo.push(column);
      } else collectTo.push(commonStringChunks[`${aggregate}(`], column, commonStringChunks[")"]);
      collectTo.push(commonStringChunks[" from "]);
      for (let i = 0; i < source.from.length; ++i) collectTo.push(source.from[i]);
      const whereStart = collectTo.length;
      collectTo.push(commonStringChunks[" where "]);
      const where = new ConditionsCollector(collectTo, commonStringChunks[") and ("]);
      for (let i = 0; i < source.filters.length; ++i) where.pushChunks(source.filters[i]);
      if (!where.finish()) collectTo.length = whereStart;
      if (isSingleRowLimited && singleRowLimit === "limit") collectTo.push(commonStringChunks[" limit 1"]);
      collectTo.push(commonStringChunks[")"], direction === "asc" ? commonStringChunks[" asc"] : commonStringChunks[" desc"]);
      continue;
    }
    const relation = Object.prototype.hasOwnProperty.call(tableRelations, target) ? tableRelations[target] : void 0;
    if (!relation) throw new DrizzleError({ message: `Unknown relational order field: "${path}"` });
    const count = relation.relationType === "many" && typeof value === "string" ? parseRelationsOrderValue(value, path) : void 0;
    const countDirection = count?.aggregate === "count" ? count.direction : void 0;
    if (typeof value !== "object" && !countDirection) throw new DrizzleError({ message: `Invalid order "${path}": expected an object with fields of relation to order by${relation.relationType === "many" ? ', "asc(count)" or "desc(count)"' : ""}, got "${value}"` });
    if (withSubqueries) {
      collectSubquery(withSubqueries, relation.targetTable);
      collectSubquery(withSubqueries, relation.throughTable);
    }
    const depth = source?.depth ?? 0;
    const targetTable = aliasedTable(relation.targetTable, `o${depth}`);
    const throughTable = relation.throughTable ? aliasedTable(relation.throughTable, `ot${depth}`) : void 0;
    const from = source ? [...source.from, commonStringChunks[" cross join "]] : [];
    getTableAsAliasSQL(targetTable, from);
    if (throughTable) {
      from.push(commonStringChunks[" inner join "]);
      getTableAsAliasSQL(throughTable, from);
      from.push(commonStringChunks[" on "]);
    }
    const { filter } = relationToSQL(relation, table, targetTable, throughTable, [], from);
    const filters = source ? [...source.filters, filter] : [filter];
    if (typeof value !== "object") {
      if (collectTo.length > start) collectTo.push(commonStringChunks[", "]);
      collectTo.push(commonStringChunks["(select count(*) from "]);
      for (let i = 0; i < from.length; ++i) collectTo.push(from[i]);
      const whereStart = collectTo.length;
      collectTo.push(commonStringChunks[" where "]);
      const where = new ConditionsCollector(collectTo, commonStringChunks[") and ("]);
      for (let i = 0; i < filters.length; ++i) where.pushChunks(filters[i]);
      if (!where.finish()) collectTo.length = whereStart;
      collectTo.push(commonStringChunks[")"], countDirection === "asc" ? commonStringChunks[" asc"] : commonStringChunks[" desc"]);
      continue;
    }
    relationsOrderEntriesToSQL(targetTable, value, tablesRelations[relation.targetTableName]?.relations ?? {}, tablesRelations, withSubqueries, singleRowLimit, {
      from,
      filters,
      isAggregated: !!source?.isAggregated || relation.relationType === "many",
      depth: depth + 1,
      path
    }, collectTo, start);
  }
  return collectTo;
}
function relationsOrderToSQL(table, orders, tableRelations = {}, tablesRelations = {}, withSubqueries, singleRowLimit = "limit", collectTo = []) {
  const start = collectTo.length;
  if (typeof orders === "function") {
    const data = orders(table, orderByOperators);
    if (!data) return void 0;
    const kind = chunkKindOf(data);
    if (isChunk(data, kind, chunkKinds.sql)) collectTo.push(data);
    else if (Array.isArray(data)) for (let i = 0; i < data.length; ++i) {
      if (i) collectTo.push(commonStringChunks[", "]);
      const item2 = data[i];
      collectTo.push(item2);
      if (chunkKindOf(item2) !== chunkKinds.sql) collectTo.push(commonStringChunks[" asc"]);
    }
    else if (isChunk(data, kind, chunkKinds.column)) collectTo.push(data, commonStringChunks[" asc"]);
    return collectTo.length > start ? collectTo : void 0;
  }
  relationsOrderEntriesToSQL(table, orders, tableRelations, tablesRelations, withSubqueries, singleRowLimit, void 0, collectTo, start);
  return collectTo.length > start ? collectTo : void 0;
}
function relationExtrasToSQL(table, extras, codecs, inJson, collectTo = []) {
  const start = collectTo.length;
  const selection = [];
  for (const [key, field] of Object.entries(extras)) {
    const extra = typeof field === "function" ? field(table, { sql: operators.sql }) : field;
    if (!extra) continue;
    const subq = extra.getSQL();
    const column = codecs ? getColumnFromDecoder(subq) : void 0;
    const query = column && inJson && !column.jsonSelectIdentifier ? new SQL([
      codecs.apply(column, "castInJson", new SQL([
        commonStringChunks["("],
        subq,
        commonStringChunks[")"]
      ])),
      commonStringChunks[" as "],
      sql.identifier(key)
    ]) : new SQL([
      commonStringChunks["("],
      subq,
      commonStringChunks[") as "],
      sql.identifier(key)
    ]);
    query.decoder = subq.decoder;
    if (collectTo.length > start) collectTo.push(commonStringChunks[", "]);
    collectTo.push(query);
    selection.push(column && (!inJson || !column.mapFromJsonValue) ? {
      key,
      field: query,
      fieldType: "SQL",
      codec: codecs.get(column, inJson ? "normalizeInJson" : "normalize"),
      arrayDimensions: column.dimensions
    } : {
      key,
      field: query,
      fieldType: "SQL"
    });
  }
  return {
    sql: collectTo.length > start ? collectTo : void 0,
    selection
  };
}
function relationFieldIdentifier({ _: { column, key } }) {
  const kind = chunkKindOf(column);
  return sql.identifier(isChunk(column, kind, chunkKinds.column) ? column.name : isChunk(column, kind, chunkKinds.aliased) ? column.fieldAlias : key);
}
function collectRelationFieldsEquality(conditions, collectTo, leftTable, leftField, rightTable, rightField) {
  conditions.open();
  collectTo.push(leftTable, commonStringChunks["."], relationFieldIdentifier(leftField), commonStringChunks[" = "], rightTable, commonStringChunks["."], relationFieldIdentifier(rightField));
  conditions.close();
}
function relationToSQL(relation, sourceTable, targetTable, throughTable, filterTo = [], joinConditionTo = []) {
  const whereTable = relation.isFilterReversed ? sourceTable : targetTable;
  const sourceRef = sourceTable[Qualifier];
  const targetRef = targetTable[Qualifier];
  const throughRef = throughTable?.[Qualifier];
  const filter = new ConditionsCollector(filterTo, commonStringChunks[") and ("]);
  if (relation.through) {
    const { sourceColumns: sourceColumns2, targetColumns: targetColumns2, through: { source, target } } = relation;
    filter.open();
    relationsFilterToSQL(whereTable, relation.where, {}, {}, void 0, 0, filterTo);
    filter.close();
    for (let i = 0; i < sourceColumns2.length; ++i) collectRelationFieldsEquality(filter, filterTo, sourceRef, sourceColumns2[i], throughRef, source[i]);
    filter.finish();
    const joinCondition = new ConditionsCollector(joinConditionTo, commonStringChunks[") and ("]);
    for (let i = 0; i < targetColumns2.length; ++i) collectRelationFieldsEquality(joinCondition, joinConditionTo, throughRef, target[i], targetRef, targetColumns2[i]);
    joinCondition.finish();
    return {
      filter: filterTo,
      joinCondition: joinConditionTo
    };
  }
  const { sourceColumns, targetColumns } = relation;
  for (let i = 0; i < sourceColumns.length; ++i) collectRelationFieldsEquality(filter, filterTo, sourceRef, sourceColumns[i], targetRef, targetColumns[i]);
  filter.open();
  relationsFilterToSQL(whereTable, relation.where, {}, {}, void 0, 0, filterTo);
  filter.close();
  filter.finish();
  return { filter: filterTo };
}
function relationalQueryWhereToSQL(table, params, tableRelations, tablesRelations, withSubqueries, relationWhere, collectTo = []) {
  const conditions = new ConditionsCollector(collectTo, commonStringChunks[") and ("]);
  let hasRelationFilters = false;
  if (params && "where" in params) {
    conditions.open();
    hasRelationFilters = relationsFilterToSQL(table, params.where, tableRelations, tablesRelations, withSubqueries, 0, collectTo).hasRelationFilters;
    conditions.close();
  }
  conditions.pushChunks(relationWhere);
  return {
    sql: conditions.finish() ? collectTo : void 0,
    hasRelationFilters
  };
}
function collectRqbFieldSelection(collectTo, tableRef, name, key, codecs, decoderColumn, inJson) {
  if (decoderColumn && inJson) collectTo.push(codecs.apply(decoderColumn, "castInJson", new SQL([
    tableRef,
    commonStringChunks["."],
    sql.identifier(name)
  ])));
  else collectTo.push(tableRef, commonStringChunks["."], sql.identifier(name));
  collectTo.push(commonStringChunks[" as "], sql.identifier(key));
}
function buildRqbColumn(tableRef, field, key, inJson, selection, tableTsName, codecs, collectTo) {
  let decoderColumn;
  let subqueryDecoder;
  let fieldType;
  const kind = chunkKindOf(field);
  if (isChunk(field, kind, chunkKinds.column)) {
    decoderColumn = field;
    fieldType = "Column";
    const { jsonSelectIdentifier, dimensions } = field;
    const cast = inJson && jsonSelectIdentifier ? void 0 : inJson ? codecs.codecsOf(field).castInJson : void 0;
    if (cast || inJson && jsonSelectIdentifier) {
      const name = new SQL([
        tableRef,
        commonStringChunks["."],
        sql.identifier(field.name)
      ]);
      const casted = cast ? cast(name, dimensions) : jsonSelectIdentifier.call(field, name, sql, dimensions);
      collectTo.push(casted, commonStringChunks[" as "], sql.identifier(key));
    } else collectTo.push(tableRef, commonStringChunks["."], sql.identifier(field.name), commonStringChunks[" as "], sql.identifier(key));
  } else if (isChunk(field, kind, chunkKinds.sql)) {
    decoderColumn = getColumnFromDecoder(field);
    fieldType = "SQL";
    collectRqbFieldSelection(collectTo, tableRef, key, key, codecs, decoderColumn, inJson);
  } else if (isChunk(field, kind, chunkKinds.aliased)) {
    decoderColumn = getColumnFromDecoder(field);
    fieldType = "SQL.Aliased";
    collectRqbFieldSelection(collectTo, tableRef, field.fieldAlias, key, codecs, decoderColumn, inJson);
  } else if (isChunk(field, kind, chunkKinds.subquery)) {
    const innerField = Object.values(field._.selectedFields)[0];
    const innerKind = chunkKindOf(innerField);
    if (isChunk(innerField, innerKind, chunkKinds.column)) {
      decoderColumn = innerField;
      subqueryDecoder = innerField;
    } else if (isChunk(innerField, innerKind, chunkKinds.aliased)) {
      decoderColumn = getColumnFromDecoder(innerField);
      subqueryDecoder = innerField.sql.decoder;
    } else if (isChunk(innerField, innerKind, chunkKinds.sql)) {
      decoderColumn = getColumnFromDecoder(innerField);
      subqueryDecoder = innerField.decoder;
    }
    fieldType = "Subquery";
    collectRqbFieldSelection(collectTo, tableRef, field._.alias, key, codecs, decoderColumn, inJson);
  } else if (isSQLWrapper(field)) {
    decoderColumn = getColumnFromDecoder(field);
    fieldType = "SQLWrapper";
    collectRqbFieldSelection(collectTo, tableRef, key, key, codecs, decoderColumn, inJson);
  } else throw new DrizzleError({ message: field === void 0 ? `Unknown column: "${tableTsName}"."${key}"` : `Views and subqueries with nested selections are not supported by the relational query builder` });
  selection.push(decoderColumn ? {
    key,
    field,
    fieldType,
    subqueryDecoder,
    codec: !inJson || !decoderColumn.mapFromJsonValue ? codecs.get(decoderColumn, inJson ? "normalizeInJson" : "normalize") : void 0,
    arrayDimensions: decoderColumn.dimensions
  } : {
    key,
    field,
    fieldType,
    subqueryDecoder
  });
}
function buildRqbColumns(tableRef, columns2, selection, inJson, tableTsName, codecs, collectTo, columnsConfig) {
  const start = collectTo.length;
  if (!columnsConfig) {
    for (const k of Object.keys(columns2)) {
      if (collectTo.length > start) collectTo.push(commonStringChunks[", "]);
      buildRqbColumn(tableRef, columns2[k], k, inJson, selection, tableTsName, codecs, collectTo);
    }
    return true;
  }
  let colSelectionMode;
  for (const k of Object.keys(columnsConfig)) {
    const v = columnsConfig[k];
    if (v === void 0) continue;
    colSelectionMode = colSelectionMode || v;
    if (v) {
      if (collectTo.length > start) collectTo.push(commonStringChunks[", "]);
      buildRqbColumn(tableRef, columns2[k], k, inJson, selection, tableTsName, codecs, collectTo);
    }
  }
  if (colSelectionMode === false) for (const k of Object.keys(columns2)) {
    if (columnsConfig[k] === false) continue;
    if (collectTo.length > start) collectTo.push(commonStringChunks[", "]);
    buildRqbColumn(tableRef, columns2[k], k, inJson, selection, tableTsName, codecs, collectTo);
  }
  return collectTo.length > start;
}
function collectSubquery(collector, entity) {
  if (!isChunk(entity, chunkKindOf(entity), chunkKinds.subquery)) return;
  const name = entity._.alias;
  const existing = collector.subqueries.get(name);
  if (existing && existing._.sql !== entity._.sql) throw new DrizzleError({ message: `Different subqueries with the same alias "${name}" are used in a single relational query - make sure every subquery in schema has a unique alias` });
  collector.subqueries.set(name, entity);
}
function getTableAsAliasSQL(table, collectTo = []) {
  if (!table[IsAlias]) {
    collectTo.push(table);
    return collectTo;
  }
  const schema = table[TableSchema];
  if (schema) collectTo.push(sql.identifier(schema), commonStringChunks["."]);
  collectTo.push(sql.identifier(table[OriginalName]), commonStringChunks[" as "], table[Qualifier]);
  return collectTo;
}
var EmptyFilter = /* @__PURE__ */ Symbol.for("drizzle:EmptyFilter");

// node_modules/drizzle-orm/query-promise.js
var QueryPromise = class {
  static [entityKind] = "QueryPromise";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  [Symbol.toStringTag] = "QueryPromise";
  catch(onRejected) {
    return this.then(void 0, onRejected);
  }
  finally(onFinally) {
    return this.then((value) => {
      onFinally?.();
      return value;
    }, (reason) => {
      onFinally?.();
      throw reason;
    });
  }
  then(onFulfilled, onRejected) {
    return this.execute().then(onFulfilled, onRejected);
  }
};

// node_modules/drizzle-orm/sqlite-core/foreign-keys.js
var ForeignKeyBuilder = class {
  static [entityKind] = "SQLiteForeignKeyBuilder";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  /** @internal */
  reference;
  /** @internal */
  _onUpdate;
  /** @internal */
  _onDelete;
  constructor(config, actions) {
    this.reference = () => {
      const { name, columns: columns2, foreignColumns } = config();
      return {
        name,
        columns: columns2,
        foreignTable: foreignColumns[0].table,
        foreignColumns
      };
    };
    if (actions) {
      this._onUpdate = actions.onUpdate;
      this._onDelete = actions.onDelete;
    }
  }
  onUpdate(action) {
    this._onUpdate = action;
    return this;
  }
  onDelete(action) {
    this._onDelete = action;
    return this;
  }
  /** @internal */
  build(table) {
    return new ForeignKey(table, this);
  }
};
var ForeignKey = class {
  table;
  static [entityKind] = "SQLiteForeignKey";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  reference;
  onUpdate;
  onDelete;
  constructor(table, builder) {
    this.table = table;
    this.reference = builder.reference;
    this.onUpdate = builder._onUpdate;
    this.onDelete = builder._onDelete;
  }
  getName() {
    const { name, columns: columns2, foreignColumns } = this.reference();
    const columnNames = columns2.map((column) => column.name);
    const foreignColumnNames = foreignColumns.map((column) => column.name);
    const chunks = [
      this.table[TableName],
      ...columnNames,
      foreignColumns[0].table[TableName],
      ...foreignColumnNames
    ];
    return name ?? `${chunks.join("_")}_fk`;
  }
  isNameExplicit() {
    return !!this.reference().name;
  }
};

// node_modules/drizzle-orm/sqlite-core/columns/common.js
var SQLiteColumnBuilder = class extends ColumnBuilder {
  static [entityKind] = "SQLiteColumnBuilder";
  foreignKeyConfigs = [];
  references(ref, actions = {}) {
    this.foreignKeyConfigs.push({
      ref,
      actions
    });
    return this;
  }
  unique(name) {
    this.config.isUnique = true;
    this.config.uniqueName = name;
    return this;
  }
  generatedAlwaysAs(as, config) {
    this.config.generated = {
      as,
      type: "always",
      mode: config?.mode ?? "virtual"
    };
    return this;
  }
  /** @internal */
  buildForeignKeys(column, table) {
    return this.foreignKeyConfigs.map(({ ref, actions }) => {
      return ((ref2, actions2) => {
        const builder = new ForeignKeyBuilder(() => {
          const foreignColumn = ref2();
          return {
            columns: [column],
            foreignColumns: [foreignColumn]
          };
        });
        if (actions2.onUpdate) builder.onUpdate(actions2.onUpdate);
        if (actions2.onDelete) builder.onDelete(actions2.onDelete);
        return builder.build(table);
      })(ref, actions);
    });
  }
};
var SQLiteColumn = class extends Column {
  static [entityKind] = "SQLiteColumn";
  /** @internal */
  table;
  constructor(table, config) {
    super(table, config);
    this.table = table;
  }
};

// node_modules/drizzle-orm/codecs.js
var noopCodecs = {};
var noCodecs = {
  castInJson: void 0,
  castParam: void 0,
  normalize: void 0,
  normalizeInJson: void 0,
  normalizeParam: void 0
};
var arrayToItemTypeCodecNameMap = {
  castInJson: "castInJson",
  castArrayInJson: "castInJson",
  castParam: "castParam",
  castArrayParam: "castParam",
  normalize: "normalize",
  normalizeArray: "normalize",
  normalizeInJson: "normalizeInJson",
  normalizeArrayInJson: "normalizeInJson",
  normalizeParam: "normalizeParam",
  normalizeParamArray: "normalizeParam"
};
var CodecsCollection = class {
  resolveTypes;
  codecs;
  static [entityKind] = "CodecsCollection";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  constructor(resolveTypes, codecs = noopCodecs) {
    this.resolveTypes = resolveTypes;
    this.codecs = codecs;
  }
  itemCodecsCache = /* @__PURE__ */ new Map();
  arrayCodecsCache = /* @__PURE__ */ new Map();
  /** @internal */
  codecsOf(column, override) {
    const sqlType = override ?? column.codec;
    if (!sqlType) return noCodecs;
    const isArray = !!column.dimensions;
    const cache = isArray ? this.arrayCodecsCache : this.itemCodecsCache;
    let resolved = cache.get(sqlType);
    if (resolved === void 0) {
      const codec = this.codecs[sqlType];
      resolved = codec ? isArray ? {
        castInJson: codec.castArrayInJson,
        castParam: codec.castArrayParam,
        normalize: codec.normalizeArray,
        normalizeInJson: codec.normalizeArrayInJson,
        normalizeParam: codec.normalizeParamArray
      } : {
        castInJson: codec.castInJson,
        castParam: codec.castParam,
        normalize: codec.normalize,
        normalizeInJson: codec.normalizeInJson,
        normalizeParam: codec.normalizeParam
      } : noCodecs;
      cache.set(sqlType, resolved);
    }
    return resolved;
  }
  get(column, type, override) {
    return this.codecsOf(column, override)[arrayToItemTypeCodecNameMap[type]];
  }
  apply(column, type, value, override) {
    const codecType = arrayToItemTypeCodecNameMap[type];
    const codec = this.codecsOf(column, override)[codecType];
    if (!codec) return value;
    if (codecType === "castParam") return codec(value, column, column.dimensions);
    return codec(value, column.dimensions);
  }
};
function refineCodecs(source, extension = {}) {
  const keys = (/* @__PURE__ */ new Set([...Object.keys(source), ...Object.keys(extension)])).values();
  const result = {};
  for (const k of keys) {
    if (!(k in extension)) {
      result[k] = source[k] ? { ...source[k] } : void 0;
      continue;
    }
    if (!(k in source) || extension[k] === void 0) {
      result[k] = extension[k] ? { ...extension[k] } : void 0;
      continue;
    }
    const innerKeys = (/* @__PURE__ */ new Set([...Object.keys(extension[k]), ...Object.keys(source[k] ?? {})])).values();
    result[k] = {};
    for (const ik of innerKeys) result[k][ik] = ik in extension[k] ? extension[k][ik] : source[k]?.[ik];
  }
  return result;
}

// node_modules/drizzle-orm/sqlite-core/codecs.js
var SQLITE_ALIAS_TO_TYPE_MAP = {
  int: "integer",
  int2: "integer",
  int8: "integer",
  tinyint: "integer",
  smallint: "integer",
  mediumint: "integer",
  bool: "integer:boolean",
  boolean: "integer:boolean",
  float: "real",
  double: "real",
  "double precision": "real",
  decimal: "numeric",
  character: "text",
  varchar: "text",
  "varying character": "text",
  nchar: "text",
  "native character": "text",
  nvarchar: "text",
  clob: "text",
  json: "text:json"
};
function resolveSQLiteTypeAlias(type) {
  return SQLITE_ALIAS_TO_TYPE_MAP[type] ?? type;
}
var castToText = (name) => sql`cast(${name} as text)`;
var castToHex = (name) => sql`hex(${name})`;
var uint8ArrayFromHex = (value) => {
  const bytes = new Uint8Array(value.length >> 1);
  for (let i = 0; i < bytes.length; ++i) bytes[i] = Number.parseInt(value.substring(i * 2, i * 2 + 2), 16);
  return bytes;
};
var bufferFromHex = typeof Buffer === "undefined" ? uint8ArrayFromHex : (value) => Buffer.from(value, "hex");
var bufferFromBytes = (value) => Buffer.from(value.buffer, value.byteOffset, value.byteLength);
var bytesFromUtf8 = typeof Buffer === "undefined" ? (value) => encodeUtf8(value) : (value) => Buffer.from(value);
var integerText = /^-?\d+$/;
var isStoredText = (value) => typeof value === "string" && !integerText.test(value);
var dateFromStoredSeconds = (value) => isStoredText(value) ? new Date(value.replaceAll('"', "")) : /* @__PURE__ */ new Date(Number(value) * 1e3);
var dateFromStoredMilliseconds = (value) => isStoredText(value) ? new Date(value.replaceAll('"', "")) : new Date(Number(value));
var booleanFromInteger = (value) => Number(value) === 1;
var textFromBlob = (value) => typeof value === "string" ? value : value instanceof ArrayBuffer ? decodeUtf8(new Uint8Array(value)) : ArrayBuffer.isView(value) ? decodeUtf8(new Uint8Array(value.buffer, value.byteOffset, value.byteLength)) : decodeUtf8(Uint8Array.from(value));
var jsonFromBlob = (value) => JSON.parse(textFromBlob(value));
var bigintFromBlob = (value) => BigInt(textFromBlob(value));
var genericSQLiteCodecs = {
  integer: { normalizeInJson: Number },
  "integer:boolean": { normalizeInJson: booleanFromInteger },
  "integer:timestamp": { normalizeInJson: dateFromStoredSeconds },
  "integer:timestamp_ms": { normalizeInJson: dateFromStoredMilliseconds },
  "text:json": { normalizeInJson: JSON.parse },
  blob: {
    castInJson: castToHex,
    normalizeInJson: bufferFromHex
  },
  "blob:json": {
    castInJson: castToText,
    normalizeInJson: JSON.parse
  },
  "blob:bigint": {
    castInJson: castToText,
    normalizeInJson: BigInt
  },
  numeric: {
    castInJson: castToText,
    normalizeInJson: String
  },
  "numeric:number": {
    castInJson: castToText,
    normalizeInJson: Number
  },
  "numeric:bigint": {
    castInJson: castToText,
    normalizeInJson: BigInt
  }
};
var unionsTypeTable = {
  integer: {
    integer: "integer",
    "integer:boolean": "integer",
    "integer:timestamp": "integer",
    "integer:timestamp_ms": "integer",
    real: "integer",
    text: "integer",
    "text:json": "integer",
    blob: "integer",
    "blob:json": "integer",
    "blob:bigint": "integer",
    numeric: "integer",
    "numeric:number": "integer",
    "numeric:bigint": "integer"
  },
  "integer:boolean": {
    integer: "integer:boolean",
    "integer:boolean": "integer:boolean",
    "integer:timestamp": "integer:boolean",
    "integer:timestamp_ms": "integer:boolean",
    real: "integer:boolean",
    text: "integer:boolean",
    "text:json": "integer:boolean",
    blob: "integer:boolean",
    "blob:json": "integer:boolean",
    "blob:bigint": "integer:boolean",
    numeric: "integer:boolean",
    "numeric:number": "integer:boolean",
    "numeric:bigint": "integer:boolean"
  },
  "integer:timestamp": {
    integer: "integer:timestamp",
    "integer:boolean": "integer:timestamp",
    "integer:timestamp": "integer:timestamp",
    "integer:timestamp_ms": "integer:timestamp",
    real: "integer:timestamp",
    text: "integer:timestamp",
    "text:json": "integer:timestamp",
    blob: "integer:timestamp",
    "blob:json": "integer:timestamp",
    "blob:bigint": "integer:timestamp",
    numeric: "integer:timestamp",
    "numeric:number": "integer:timestamp",
    "numeric:bigint": "integer:timestamp"
  },
  "integer:timestamp_ms": {
    integer: "integer:timestamp_ms",
    "integer:boolean": "integer:timestamp_ms",
    "integer:timestamp": "integer:timestamp_ms",
    "integer:timestamp_ms": "integer:timestamp_ms",
    real: "integer:timestamp_ms",
    text: "integer:timestamp_ms",
    "text:json": "integer:timestamp_ms",
    blob: "integer:timestamp_ms",
    "blob:json": "integer:timestamp_ms",
    "blob:bigint": "integer:timestamp_ms",
    numeric: "integer:timestamp_ms",
    "numeric:number": "integer:timestamp_ms",
    "numeric:bigint": "integer:timestamp_ms"
  },
  real: {
    integer: "real",
    "integer:boolean": "real",
    "integer:timestamp": "real",
    "integer:timestamp_ms": "real",
    real: "real",
    text: "real",
    "text:json": "real",
    blob: "real",
    "blob:json": "real",
    "blob:bigint": "real",
    numeric: "real",
    "numeric:number": "real",
    "numeric:bigint": "real"
  },
  text: {
    integer: "text",
    "integer:boolean": "text",
    "integer:timestamp": "text",
    "integer:timestamp_ms": "text",
    real: "text",
    text: "text",
    "text:json": "text",
    blob: "text",
    "blob:json": "text",
    "blob:bigint": "text",
    numeric: "numeric",
    "numeric:number": "text",
    "numeric:bigint": "text"
  },
  "text:json": {
    integer: "text:json",
    "integer:boolean": "text:json",
    "integer:timestamp": "text:json",
    "integer:timestamp_ms": "text:json",
    real: "text:json",
    text: "text:json",
    "text:json": "text:json",
    blob: "text:json",
    "blob:json": "blob:json",
    "blob:bigint": "text:json",
    numeric: "text:json",
    "numeric:number": "text:json",
    "numeric:bigint": "text:json"
  },
  blob: {
    integer: "blob",
    "integer:boolean": "blob",
    "integer:timestamp": "blob",
    "integer:timestamp_ms": "blob",
    real: "blob",
    text: "blob",
    "text:json": "blob",
    blob: "blob",
    "blob:json": "blob",
    "blob:bigint": "blob",
    numeric: "blob",
    "numeric:number": "blob",
    "numeric:bigint": "blob"
  },
  "blob:json": {
    integer: "blob:json",
    "integer:boolean": "blob:json",
    "integer:timestamp": "blob:json",
    "integer:timestamp_ms": "blob:json",
    real: "blob:json",
    text: "blob:json",
    "text:json": "blob:json",
    blob: "blob:json",
    "blob:json": "blob:json",
    "blob:bigint": "blob:json",
    numeric: "blob:json",
    "numeric:number": "blob:json",
    "numeric:bigint": "blob:json"
  },
  "blob:bigint": {
    integer: "blob:bigint",
    "integer:boolean": "blob:bigint",
    "integer:timestamp": "blob:bigint",
    "integer:timestamp_ms": "blob:bigint",
    real: "blob:bigint",
    text: "blob:bigint",
    "text:json": "blob:bigint",
    blob: "blob:bigint",
    "blob:json": "blob:bigint",
    "blob:bigint": "blob:bigint",
    numeric: "blob:bigint",
    "numeric:number": "blob:bigint",
    "numeric:bigint": "blob:bigint"
  },
  numeric: {
    integer: "numeric",
    "integer:boolean": "numeric",
    "integer:timestamp": "numeric",
    "integer:timestamp_ms": "numeric",
    real: "numeric",
    text: "numeric",
    "text:json": "numeric",
    blob: "numeric",
    "blob:json": "numeric",
    "blob:bigint": "numeric",
    numeric: "numeric",
    "numeric:number": "numeric",
    "numeric:bigint": "numeric"
  },
  "numeric:number": {
    integer: "numeric:number",
    "integer:boolean": "numeric:number",
    "integer:timestamp": "numeric:number",
    "integer:timestamp_ms": "numeric:number",
    real: "numeric:number",
    text: "numeric:number",
    "text:json": "numeric:number",
    blob: "numeric:number",
    "blob:json": "numeric:number",
    "blob:bigint": "numeric:number",
    numeric: "numeric:number",
    "numeric:number": "numeric:number",
    "numeric:bigint": "numeric:number"
  },
  "numeric:bigint": {
    integer: "numeric:bigint",
    "integer:boolean": "numeric:bigint",
    "integer:timestamp": "numeric:bigint",
    "integer:timestamp_ms": "numeric:bigint",
    real: "numeric:bigint",
    text: "numeric:bigint",
    "text:json": "numeric:bigint",
    blob: "numeric:bigint",
    "blob:json": "numeric:bigint",
    "blob:bigint": "numeric:bigint",
    numeric: "numeric:bigint",
    "numeric:number": "numeric:bigint",
    "numeric:bigint": "numeric:bigint"
  }
};
function resolveUnionType(left, right) {
  return unionsTypeTable[left]?.[right];
}
var refineSqliteCodecs = (extension) => refineCodecs(genericSQLiteCodecs, extension);

// node_modules/drizzle-orm/sqlite-core/columns/blob.js
var SQLiteBigIntBuilder = class extends SQLiteColumnBuilder {
  static [entityKind] = "SQLiteBigIntBuilder";
  constructor(name) {
    super(name, "bigint int64", "SQLiteBigInt");
  }
  /** @internal */
  build(table) {
    return new SQLiteBigInt(table, this.config);
  }
};
var SQLiteBigInt = class extends SQLiteColumn {
  static [entityKind] = "SQLiteBigInt";
  /** @internal */
  codec = "blob:bigint";
  getSQLType() {
    return "blob";
  }
  mapToDriverValue = (value) => {
    return bytesFromUtf8(value.toString());
  };
};
var SQLiteBlobJsonBuilder = class extends SQLiteColumnBuilder {
  static [entityKind] = "SQLiteBlobJsonBuilder";
  constructor(name) {
    super(name, "object json", "SQLiteBlobJson");
  }
  /** @internal */
  build(table) {
    return new SQLiteBlobJson(table, this.config);
  }
};
var SQLiteBlobJson = class extends SQLiteColumn {
  static [entityKind] = "SQLiteBlobJson";
  /** @internal */
  codec = "blob:json";
  getSQLType() {
    return "blob";
  }
  mapToDriverValue = (value) => {
    return bytesFromUtf8(JSON.stringify(value));
  };
};
var SQLiteBlobBufferBuilder = class extends SQLiteColumnBuilder {
  static [entityKind] = "SQLiteBlobBufferBuilder";
  constructor(name) {
    super(name, "object buffer", "SQLiteBlobBuffer");
  }
  /** @internal */
  build(table) {
    return new SQLiteBlobBuffer(table, this.config);
  }
};
var SQLiteBlobBuffer = class extends SQLiteColumn {
  static [entityKind] = "SQLiteBlobBuffer";
  /** @internal */
  codec = "blob";
  getSQLType() {
    return "blob";
  }
};
function blob(a, b) {
  const { name, config } = getColumnNameAndConfig(a, b);
  if (config?.mode === "bigint") return new SQLiteBigIntBuilder(name);
  if (config?.mode === "buffer") return new SQLiteBlobBufferBuilder(name);
  return new SQLiteBlobJsonBuilder(name);
}

// node_modules/drizzle-orm/sqlite-core/columns/custom.js
var SQLiteCustomColumnBuilder = class extends SQLiteColumnBuilder {
  static [entityKind] = "SQLiteCustomColumnBuilder";
  constructor(name, fieldConfig, customTypeParams) {
    super(name, "custom", "SQLiteCustomColumn");
    this.config.fieldConfig = fieldConfig;
    this.config.customTypeParams = customTypeParams;
  }
  /** @internal */
  build(table) {
    return new SQLiteCustomColumn(table, this.config);
  }
};
var SQLiteCustomColumn = class extends SQLiteColumn {
  static [entityKind] = "SQLiteCustomColumn";
  /** @internal */
  codec;
  sqlName;
  mapFromJsonValue;
  jsonSelectIdentifier;
  constructor(table, config) {
    super(table, config);
    this.sqlName = config.customTypeParams.dataType(config.fieldConfig);
    this.mapToDriverValue = config.customTypeParams.toDriver ?? this.mapToDriverValue;
    this.mapFromDriverValue = config.customTypeParams.fromDriver ?? this.mapFromDriverValue;
    this.mapFromJsonValue = config.customTypeParams.fromJson;
    this.jsonSelectIdentifier = config.customTypeParams.forJsonSelect;
    const cfgCodec = typeof config.customTypeParams.codec === "string" || typeof config.customTypeParams.codec === "undefined" ? config.customTypeParams.codec : config.customTypeParams.codec(config.fieldConfig);
    this.codec = typeof cfgCodec === "string" ? resolveSQLiteTypeAlias(cfgCodec) : void 0;
  }
  getSQLType() {
    return this.sqlName;
  }
};
function customType(customTypeParams) {
  return (a, b) => {
    const { name, config } = getColumnNameAndConfig(a, b);
    return new SQLiteCustomColumnBuilder(name, config, customTypeParams);
  };
}

// node_modules/drizzle-orm/sqlite-core/columns/integer.js
var SQLiteBaseIntegerBuilder = class extends SQLiteColumnBuilder {
  static [entityKind] = "SQLiteBaseIntegerBuilder";
  constructor(name, dataType, columnType) {
    super(name, dataType, columnType);
    this.config.autoIncrement = false;
  }
  primaryKey(config) {
    if (config?.autoIncrement) this.config.autoIncrement = true;
    this.config.hasDefault = true;
    return super.primaryKey();
  }
};
var SQLiteBaseInteger = class extends SQLiteColumn {
  static [entityKind] = "SQLiteBaseInteger";
  autoIncrement = this.config.autoIncrement;
  getSQLType() {
    return "integer";
  }
};
var SQLiteIntegerBuilder = class extends SQLiteBaseIntegerBuilder {
  static [entityKind] = "SQLiteIntegerBuilder";
  constructor(name) {
    super(name, "number int53", "SQLiteInteger");
  }
  build(table) {
    return new SQLiteInteger(table, this.config);
  }
};
var SQLiteInteger = class extends SQLiteBaseInteger {
  static [entityKind] = "SQLiteInteger";
  /** @internal */
  codec = "integer";
};
var SQLiteTimestampBuilder = class extends SQLiteBaseIntegerBuilder {
  static [entityKind] = "SQLiteTimestampBuilder";
  constructor(name, mode) {
    super(name, "object date", "SQLiteTimestamp");
    this.config.mode = mode;
  }
  /**
  * @deprecated Use `default()` with your own expression instead.
  *
  * Adds `DEFAULT (cast((julianday('now') - 2440587.5)*86400000 as integer))` to the column, which is the current epoch timestamp in milliseconds.
  */
  defaultNow() {
    return this.default(sql`(cast((julianday('now') - 2440587.5)*86400000 as integer))`);
  }
  build(table) {
    return new SQLiteTimestamp(table, this.config);
  }
};
var SQLiteTimestamp = class extends SQLiteBaseInteger {
  static [entityKind] = "SQLiteTimestamp";
  /** @internal */
  codec = `integer:${this.config.mode}`;
  mode = this.config.mode;
  mapToDriverValue = (value) => {
    if (typeof value === "number") return value;
    const unix = value.getTime();
    if (this.config.mode === "timestamp") return Math.floor(unix / 1e3);
    return unix;
  };
};
var SQLiteBooleanBuilder = class extends SQLiteBaseIntegerBuilder {
  static [entityKind] = "SQLiteBooleanBuilder";
  constructor(name, mode) {
    super(name, "boolean", "SQLiteBoolean");
    this.config.mode = mode;
  }
  build(table) {
    return new SQLiteBoolean(table, this.config);
  }
};
var SQLiteBoolean = class extends SQLiteBaseInteger {
  static [entityKind] = "SQLiteBoolean";
  /** @internal */
  codec = "integer:boolean";
  mode = this.config.mode;
  mapToDriverValue = (value) => {
    return value ? 1 : 0;
  };
};
function integer(a, b) {
  const { name, config } = getColumnNameAndConfig(a, b);
  if (config?.mode === "timestamp" || config?.mode === "timestamp_ms") return new SQLiteTimestampBuilder(name, config.mode);
  if (config?.mode === "boolean") return new SQLiteBooleanBuilder(name, config.mode);
  return new SQLiteIntegerBuilder(name);
}

// node_modules/drizzle-orm/sqlite-core/columns/numeric.js
var SQLiteNumericBuilder = class extends SQLiteColumnBuilder {
  static [entityKind] = "SQLiteNumericBuilder";
  constructor(name) {
    super(name, "string numeric", "SQLiteNumeric");
  }
  /** @internal */
  build(table) {
    return new SQLiteNumeric(table, this.config);
  }
};
var SQLiteNumeric = class extends SQLiteColumn {
  static [entityKind] = "SQLiteNumeric";
  /** @internal */
  codec = "numeric";
  getSQLType() {
    return "numeric";
  }
};
var SQLiteNumericNumberBuilder = class extends SQLiteColumnBuilder {
  static [entityKind] = "SQLiteNumericNumberBuilder";
  constructor(name) {
    super(name, "number", "SQLiteNumericNumber");
  }
  /** @internal */
  build(table) {
    return new SQLiteNumericNumber(table, this.config);
  }
};
var SQLiteNumericNumber = class extends SQLiteColumn {
  static [entityKind] = "SQLiteNumericNumber";
  /** @internal */
  codec = "numeric:number";
  mapToDriverValue = String;
  getSQLType() {
    return "numeric";
  }
};
var SQLiteNumericBigIntBuilder = class extends SQLiteColumnBuilder {
  static [entityKind] = "SQLiteNumericBigIntBuilder";
  constructor(name) {
    super(name, "bigint int64", "SQLiteNumericBigInt");
  }
  /** @internal */
  build(table) {
    return new SQLiteNumericBigInt(table, this.config);
  }
};
var SQLiteNumericBigInt = class extends SQLiteColumn {
  static [entityKind] = "SQLiteNumericBigInt";
  /** @internal */
  codec = "numeric:bigint";
  mapToDriverValue = String;
  getSQLType() {
    return "numeric";
  }
};
function numeric(a, b) {
  const { name, config } = getColumnNameAndConfig(a, b);
  const mode = config?.mode;
  return mode === "number" ? new SQLiteNumericNumberBuilder(name) : mode === "bigint" ? new SQLiteNumericBigIntBuilder(name) : new SQLiteNumericBuilder(name);
}

// node_modules/drizzle-orm/sqlite-core/columns/real.js
var SQLiteRealBuilder = class extends SQLiteColumnBuilder {
  static [entityKind] = "SQLiteRealBuilder";
  constructor(name) {
    super(name, "number double", "SQLiteReal");
  }
  /** @internal */
  build(table) {
    return new SQLiteReal(table, this.config);
  }
};
var SQLiteReal = class extends SQLiteColumn {
  static [entityKind] = "SQLiteReal";
  /** @internal */
  codec = "real";
  getSQLType() {
    return "real";
  }
};
function real(name) {
  return new SQLiteRealBuilder(name ?? "");
}

// node_modules/drizzle-orm/sqlite-core/columns/text.js
var SQLiteTextBuilder = class extends SQLiteColumnBuilder {
  static [entityKind] = "SQLiteTextBuilder";
  constructor(name, config) {
    super(name, config.enum?.length ? "string enum" : "string", "SQLiteText");
    this.config.enumValues = config.enum;
    this.config.length = config.length;
  }
  /** @internal */
  build(table) {
    return new SQLiteText(table, this.config);
  }
};
var SQLiteText = class extends SQLiteColumn {
  static [entityKind] = "SQLiteText";
  /** @internal */
  codec = "text";
  enumValues = this.config.enumValues;
  constructor(table, config) {
    super(table, config);
  }
  getSQLType() {
    return `text${this.config.length ? `(${this.config.length})` : ""}`;
  }
};
var SQLiteTextJsonBuilder = class extends SQLiteColumnBuilder {
  static [entityKind] = "SQLiteTextJsonBuilder";
  constructor(name) {
    super(name, "object json", "SQLiteTextJson");
  }
  /** @internal */
  build(table) {
    return new SQLiteTextJson(table, this.config);
  }
};
var SQLiteTextJson = class extends SQLiteColumn {
  static [entityKind] = "SQLiteTextJson";
  /** @internal */
  codec = "text:json";
  getSQLType() {
    return "text";
  }
  mapToDriverValue = (value) => {
    return JSON.stringify(value);
  };
};
function text(a, b = {}) {
  const { name, config } = getColumnNameAndConfig(a, b);
  if (config.mode === "json") return new SQLiteTextJsonBuilder(name);
  return new SQLiteTextBuilder(name, config);
}

// node_modules/drizzle-orm/sqlite-core/columns/all.js
function getSQLiteColumnBuilders() {
  return {
    blob,
    customType,
    integer,
    numeric,
    real,
    text
  };
}

// node_modules/drizzle-orm/casing.js
function toSnakeCase(input) {
  return (input.replace(/['\u2019]/g, "").match(/[\d\p{Ll}\p{Lo}]+|[\p{Lu}]+(?![\p{Ll}\p{Lo}])|[\p{Lu}][\d\p{Ll}\p{Lo}]+/gu) ?? []).map((word) => word.toLowerCase()).join("_");
}
function toCamelCase(input) {
  return (input.replace(/['\u2019]/g, "").match(/[\d\p{Ll}\p{Lo}]+|[\p{Lu}]+(?![\p{Ll}\p{Lo}])|[\p{Lu}][\d\p{Ll}\p{Lo}]+/gu) ?? []).reduce((acc, word, i) => {
    return acc + (i === 0 ? word.toLowerCase() : `${word[0].toUpperCase()}${word.slice(1)}`);
  }, "");
}
function getCasingFn(casing) {
  if (casing === "snake_case") return toSnakeCase;
  if (casing === "camelCase") return toCamelCase;
  return (name) => name;
}

// node_modules/drizzle-orm/sqlite-core/table.js
var InlineForeignKeys = /* @__PURE__ */ Symbol.for("drizzle:SQLiteInlineForeignKeys");
var SQLiteTable = class extends Table {
  static [entityKind] = "SQLiteTable";
  /** @internal */
  static Symbol = Object.assign({}, Table.Symbol, { InlineForeignKeys });
  /** @internal */
  [Table.Symbol.Columns];
  /** @internal */
  [InlineForeignKeys] = [];
  /** @internal */
  [Table.Symbol.ExtraConfigBuilder] = void 0;
};
function sqliteTableBase(name, columns2, extraConfig, schema, casing, baseName = name) {
  const casingFn = getCasingFn(casing);
  const rawTable = new SQLiteTable(name, schema, baseName);
  const parsedColumns = typeof columns2 === "function" ? columns2(getSQLiteColumnBuilders()) : columns2;
  const builtColumns = Object.fromEntries(Object.entries(parsedColumns).map(([name2, colBuilderBase]) => {
    const colBuilder = colBuilderBase;
    colBuilder.setName(name2, casingFn);
    const column = colBuilder.build(rawTable).postBuild();
    rawTable[InlineForeignKeys].push(...colBuilder.buildForeignKeys(column, rawTable));
    return [name2, column];
  }));
  const table = Object.assign(rawTable, builtColumns);
  table[Table.Symbol.Columns] = builtColumns;
  table[Table.Symbol.ExtraConfigColumns] = builtColumns;
  if (extraConfig) table[SQLiteTable.Symbol.ExtraConfigBuilder] = extraConfig;
  return table;
}
function sqliteTableWithCasing(casing) {
  return (name, columns2, extraConfig) => sqliteTableBase(name, columns2, extraConfig, void 0, casing);
}
var sqliteTable = sqliteTableWithCasing(void 0);

// node_modules/drizzle-orm/sqlite-core/indexes.js
var IndexBuilderOn = class {
  name;
  unique;
  static [entityKind] = "SQLiteIndexBuilderOn";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  constructor(name, unique) {
    this.name = name;
    this.unique = unique;
  }
  on(...columns2) {
    return new IndexBuilder(this.name, columns2, this.unique);
  }
};
var IndexBuilder = class {
  static [entityKind] = "SQLiteIndexBuilder";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  /** @internal */
  config;
  constructor(name, columns2, unique) {
    this.config = {
      name,
      columns: columns2,
      unique,
      where: void 0
    };
  }
  /**
  * Condition for partial index.
  */
  where(condition) {
    this.config.where = condition;
    return this;
  }
  /** @internal */
  build(table) {
    return new Index(this.config, table);
  }
};
var Index = class {
  static [entityKind] = "SQLiteIndex";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  config;
  isNameExplicit;
  constructor(config, table) {
    this.config = {
      ...config,
      table
    };
    this.isNameExplicit = !!config.name;
  }
};
function index(name) {
  return new IndexBuilderOn(name, false);
}

// node_modules/drizzle-orm/sqlite-core/view-base.js
var SQLiteViewBase = class extends View {
  static [entityKind] = "SQLiteViewBase";
};

// node_modules/drizzle-orm/selection-proxy.js
var SelectionProxyHandler = class SelectionProxyHandler2 {
  static [entityKind] = "SelectionProxyHandler";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  config;
  constructor(config) {
    this.config = { ...config };
  }
  get(subquery, prop, receiver) {
    if (prop === "_") return {
      ...subquery["_"],
      selectedFields: new Proxy(subquery._.selectedFields, this)
    };
    if (prop === ViewBaseConfig) return {
      ...subquery[ViewBaseConfig],
      selectedFields: new Proxy(subquery[ViewBaseConfig].selectedFields, this)
    };
    if (typeof prop === "symbol") return subquery[prop];
    const sourceKind = chunkKindOf(subquery);
    const value = (isChunk(subquery, sourceKind, chunkKinds.subquery) ? subquery._.selectedFields : isChunk(subquery, sourceKind, chunkKinds.view) ? subquery[ViewBaseConfig].selectedFields : subquery)[prop];
    if (value === void 0 && prop === "getSQL") {
      const target = subquery[prop];
      if (typeof target !== "function") return target;
      return target.bind(receiver ?? subquery);
    }
    const valueKind = chunkKindOf(value);
    if (isChunk(value, valueKind, chunkKinds.aliased)) {
      if (this.config.sqlAliasedBehavior === "sql" && !value.isSelectionField) return value.sql;
      const newValue = value.clone();
      newValue.isSelectionField = true;
      newValue.origin = this.config.alias;
      return newValue;
    }
    if (isChunk(value, valueKind, chunkKinds.sql)) {
      if (this.config.sqlBehavior === "sql") return value;
      throw new Error(`You tried to reference "${prop}" field from a subquery, which is a raw SQL field, but it doesn't have an alias declared. Please add an alias to the field using ".as('alias')" method.`);
    }
    if (isChunk(value, valueKind, chunkKinds.column)) {
      if (this.config.alias) return new Proxy(value, new ColumnTableAliasProxyHandler(new Proxy(value.table, new TableAliasProxyHandler(this.config.alias, this.config.replaceOriginalName ?? false, true)), true));
      return value;
    }
    if (typeof value !== "object" || value === null) return value;
    return new Proxy(value, new SelectionProxyHandler2(this.config));
  }
};

// node_modules/drizzle-orm/query-builders/query-builder.js
var TypedQueryBuilder = class {
  static [entityKind] = "TypedQueryBuilder";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  /** @internal */
  getSelectedFields() {
    return this._.selectedFields;
  }
};

// node_modules/drizzle-orm/sqlite-core/query-builders/select.js
var SQLiteSelectBuilder = class {
  builder;
  static [entityKind] = "SQLiteSelectBuilder";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  fields;
  session;
  dialect;
  withList;
  distinct;
  constructor(config, builder = SQLiteSelectBase) {
    this.builder = builder;
    this.fields = config.fields;
    this.session = config.session;
    this.dialect = config.dialect;
    this.withList = config.withList;
    this.distinct = config.distinct;
  }
  from(source) {
    const isPartialSelect = !!this.fields;
    let fields;
    if (this.fields) fields = this.fields;
    else if (is(source, Subquery)) fields = Object.fromEntries(Object.keys(source._.selectedFields).map((key) => [key, source[key]]));
    else if (is(source, SQLiteViewBase)) fields = source[ViewBaseConfig].selectedFields;
    else if (is(source, SQL)) fields = {};
    else fields = getTableColumns(source);
    return new this.builder({
      table: source,
      fields,
      isPartialSelect,
      session: this.session,
      dialect: this.dialect,
      withList: this.withList ?? [],
      distinct: this.distinct
    });
  }
};
var SQLiteSelectBase = class extends TypedQueryBuilder {
  static [entityKind] = "SQLiteSelectQueryBuilder";
  _;
  /** @internal */
  config;
  joinsNotNullableMap;
  tableName;
  isPartialSelect;
  session;
  dialect;
  constructor({ table, fields, isPartialSelect, session, dialect, withList, distinct }) {
    super();
    this.config = {
      withList,
      table,
      fields: { ...fields },
      distinct,
      setOperators: []
    };
    this.isPartialSelect = isPartialSelect;
    this.session = session;
    this.dialect = dialect;
    this._ = {
      selectedFields: fields,
      config: this.config
    };
    this.tableName = getTableLikeName(table);
    this.joinsNotNullableMap = typeof this.tableName === "string" ? { [this.tableName]: true } : {};
  }
  createJoin(joinType) {
    return (table, on) => {
      const baseTableName = this.tableName;
      const tableName = getTableLikeName(table);
      if (typeof tableName === "string" && this.config.joins?.some((join6) => join6.alias === tableName)) throw new Error(`Alias "${tableName}" is already used in this query`);
      this.config.fieldsFlat = void 0;
      this.config.mapper = void 0;
      if (!this.isPartialSelect) {
        if (Object.keys(this.joinsNotNullableMap).length === 1 && typeof baseTableName === "string") this.config.fields = { [baseTableName]: this.config.fields };
        if (typeof tableName === "string" && !is(table, SQL)) {
          const selection = is(table, Subquery) ? table._.selectedFields : is(table, View) ? table[ViewBaseConfig].selectedFields : table[Table.Symbol.Columns];
          this.config.fields[tableName] = selection;
        }
      }
      if (typeof on === "function") on = on(new Proxy(this.config.fields, new SelectionProxyHandler({
        sqlAliasedBehavior: "sql",
        sqlBehavior: "sql"
      })));
      if (!this.config.joins) this.config.joins = [];
      this.config.joins.push({
        on,
        table,
        joinType,
        alias: tableName
      });
      if (typeof tableName === "string") switch (joinType) {
        case "left":
          this.joinsNotNullableMap[tableName] = false;
          break;
        case "right":
          this.joinsNotNullableMap = Object.fromEntries(Object.entries(this.joinsNotNullableMap).map(([key]) => [key, false]));
          this.joinsNotNullableMap[tableName] = true;
          break;
        case "cross":
        case "inner":
          this.joinsNotNullableMap[tableName] = true;
          break;
        case "full":
          this.joinsNotNullableMap = Object.fromEntries(Object.entries(this.joinsNotNullableMap).map(([key]) => [key, false]));
          this.joinsNotNullableMap[tableName] = false;
      }
      return this;
    };
  }
  /**
  * Executes a `left join` operation by adding another table to the current query.
  *
  * Calling this method associates each row of the table with the corresponding row from the joined table, if a match is found. If no matching row exists, it sets all columns of the joined table to null.
  *
  * See docs: {@link https://orm.drizzle.team/docs/joins#left-join}
  *
  * @param table the table to join.
  * @param on the `on` clause.
  *
  * @example
  *
  * ```ts
  * // Select all users and their pets
  * const usersWithPets: { user: User; pets: Pet | null; }[] = await db.select()
  *   .from(users)
  *   .leftJoin(pets, eq(users.id, pets.ownerId))
  *
  * // Select userId and petId
  * const usersIdsAndPetIds: { userId: number; petId: number | null; }[] = await db.select({
  *   userId: users.id,
  *   petId: pets.id,
  * })
  *   .from(users)
  *   .leftJoin(pets, eq(users.id, pets.ownerId))
  * ```
  */
  leftJoin = this.createJoin("left");
  /**
  * Executes a `right join` operation by adding another table to the current query.
  *
  * Calling this method associates each row of the joined table with the corresponding row from the main table, if a match is found. If no matching row exists, it sets all columns of the main table to null.
  *
  * See docs: {@link https://orm.drizzle.team/docs/joins#right-join}
  *
  * @param table the table to join.
  * @param on the `on` clause.
  *
  * @example
  *
  * ```ts
  * // Select all users and their pets
  * const usersWithPets: { user: User | null; pets: Pet; }[] = await db.select()
  *   .from(users)
  *   .rightJoin(pets, eq(users.id, pets.ownerId))
  *
  * // Select userId and petId
  * const usersIdsAndPetIds: { userId: number | null; petId: number; }[] = await db.select({
  *   userId: users.id,
  *   petId: pets.id,
  * })
  *   .from(users)
  *   .rightJoin(pets, eq(users.id, pets.ownerId))
  * ```
  */
  rightJoin = this.createJoin("right");
  /**
  * Executes an `inner join` operation, creating a new table by combining rows from two tables that have matching values.
  *
  * Calling this method retrieves rows that have corresponding entries in both joined tables. Rows without matching entries in either table are excluded, resulting in a table that includes only matching pairs.
  *
  * See docs: {@link https://orm.drizzle.team/docs/joins#inner-join}
  *
  * @param table the table to join.
  * @param on the `on` clause.
  *
  * @example
  *
  * ```ts
  * // Select all users and their pets
  * const usersWithPets: { user: User; pets: Pet; }[] = await db.select()
  *   .from(users)
  *   .innerJoin(pets, eq(users.id, pets.ownerId))
  *
  * // Select userId and petId
  * const usersIdsAndPetIds: { userId: number; petId: number; }[] = await db.select({
  *   userId: users.id,
  *   petId: pets.id,
  * })
  *   .from(users)
  *   .innerJoin(pets, eq(users.id, pets.ownerId))
  * ```
  */
  innerJoin = this.createJoin("inner");
  /**
  * Executes a `full join` operation by combining rows from two tables into a new table.
  *
  * Calling this method retrieves all rows from both main and joined tables, merging rows with matching values and filling in `null` for non-matching columns.
  *
  * See docs: {@link https://orm.drizzle.team/docs/joins#full-join}
  *
  * @param table the table to join.
  * @param on the `on` clause.
  *
  * @example
  *
  * ```ts
  * // Select all users and their pets
  * const usersWithPets: { user: User | null; pets: Pet | null; }[] = await db.select()
  *   .from(users)
  *   .fullJoin(pets, eq(users.id, pets.ownerId))
  *
  * // Select userId and petId
  * const usersIdsAndPetIds: { userId: number | null; petId: number | null; }[] = await db.select({
  *   userId: users.id,
  *   petId: pets.id,
  * })
  *   .from(users)
  *   .fullJoin(pets, eq(users.id, pets.ownerId))
  * ```
  */
  fullJoin = this.createJoin("full");
  /**
  * Executes a `cross join` operation by combining rows from two tables into a new table.
  *
  * Calling this method retrieves all rows from both main and joined tables, merging all rows from each table.
  *
  * See docs: {@link https://orm.drizzle.team/docs/joins#cross-join}
  *
  * @param table the table to join.
  *
  * @example
  *
  * ```ts
  * // Select all users, each user with every pet
  * const usersWithPets: { user: User; pets: Pet; }[] = await db.select()
  *   .from(users)
  *   .crossJoin(pets)
  *
  * // Select userId and petId
  * const usersIdsAndPetIds: { userId: number; petId: number; }[] = await db.select({
  *   userId: users.id,
  *   petId: pets.id,
  * })
  *   .from(users)
  *   .crossJoin(pets)
  * ```
  */
  crossJoin = this.createJoin("cross");
  createSetOperator(type, isAll) {
    return (rightSelection) => {
      const rightSelect = typeof rightSelection === "function" ? rightSelection(getSQLiteSetOperators()) : rightSelection;
      if (!haveSameKeys(this.getSelectedFields(), rightSelect.getSelectedFields())) throw new Error("Set operator error (union / intersect / except): selected fields are not the same or are in a different order");
      this.config.setOperators.push({
        type,
        isAll,
        rightSelect
      });
      return this;
    };
  }
  /**
  * Adds `union` set operator to the query.
  *
  * Calling this method will combine the result sets of the `select` statements and remove any duplicate rows that appear across them.
  *
  * See docs: {@link https://orm.drizzle.team/docs/set-operations#union}
  *
  * @example
  *
  * ```ts
  * // Select all unique names from customers and users tables
  * await db.select({ name: users.name })
  *   .from(users)
  *   .union(
  *     db.select({ name: customers.name }).from(customers)
  *   );
  * // or
  * import { union } from 'drizzle-orm/sqlite-core'
  *
  * await union(
  *   db.select({ name: users.name }).from(users),
  *   db.select({ name: customers.name }).from(customers)
  * );
  * ```
  */
  union = this.createSetOperator("union", false);
  /**
  * Adds `union all` set operator to the query.
  *
  * Calling this method will combine the result-set of the `select` statements and keep all duplicate rows that appear across them.
  *
  * See docs: {@link https://orm.drizzle.team/docs/set-operations#union-all}
  *
  * @example
  *
  * ```ts
  * // Select all transaction ids from both online and in-store sales
  * await db.select({ transaction: onlineSales.transactionId })
  *   .from(onlineSales)
  *   .unionAll(
  *     db.select({ transaction: inStoreSales.transactionId }).from(inStoreSales)
  *   );
  * // or
  * import { unionAll } from 'drizzle-orm/sqlite-core'
  *
  * await unionAll(
  *   db.select({ transaction: onlineSales.transactionId }).from(onlineSales),
  *   db.select({ transaction: inStoreSales.transactionId }).from(inStoreSales)
  * );
  * ```
  */
  unionAll = this.createSetOperator("union", true);
  /**
  * Adds `intersect` set operator to the query.
  *
  * Calling this method will retain only the rows that are present in both result sets and eliminate duplicates.
  *
  * See docs: {@link https://orm.drizzle.team/docs/set-operations#intersect}
  *
  * @example
  *
  * ```ts
  * // Select course names that are offered in both departments A and B
  * await db.select({ courseName: depA.courseName })
  *   .from(depA)
  *   .intersect(
  *     db.select({ courseName: depB.courseName }).from(depB)
  *   );
  * // or
  * import { intersect } from 'drizzle-orm/sqlite-core'
  *
  * await intersect(
  *   db.select({ courseName: depA.courseName }).from(depA),
  *   db.select({ courseName: depB.courseName }).from(depB)
  * );
  * ```
  */
  intersect = this.createSetOperator("intersect", false);
  /**
  * Adds `except` set operator to the query.
  *
  * Calling this method will retrieve all unique rows from the left query, except for the rows that are present in the result set of the right query.
  *
  * See docs: {@link https://orm.drizzle.team/docs/set-operations#except}
  *
  * @example
  *
  * ```ts
  * // Select all courses offered in department A but not in department B
  * await db.select({ courseName: depA.courseName })
  *   .from(depA)
  *   .except(
  *     db.select({ courseName: depB.courseName }).from(depB)
  *   );
  * // or
  * import { except } from 'drizzle-orm/sqlite-core'
  *
  * await except(
  *   db.select({ courseName: depA.courseName }).from(depA),
  *   db.select({ courseName: depB.courseName }).from(depB)
  * );
  * ```
  */
  except = this.createSetOperator("except", false);
  /** @internal */
  addSetOperators(setOperators) {
    this.config.setOperators.push(...setOperators);
    return this;
  }
  /**
  * Adds a `where` clause to the query.
  *
  * Calling this method will select only those rows that fulfill a specified condition.
  *
  * See docs: {@link https://orm.drizzle.team/docs/select#filtering}
  *
  * @param where the `where` clause.
  *
  * @example
  * You can use conditional operators and `sql function` to filter the rows to be selected.
  *
  * ```ts
  * // Select all cars with green color
  * await db.select().from(cars).where(eq(cars.color, 'green'));
  * // or
  * await db.select().from(cars).where(sql`${cars.color} = 'green'`)
  * ```
  *
  * You can logically combine conditional operators with `and()` and `or()` operators:
  *
  * ```ts
  * // Select all BMW cars with a green color
  * await db.select().from(cars).where(and(eq(cars.color, 'green'), eq(cars.brand, 'BMW')));
  *
  * // Select all cars with the green or blue color
  * await db.select().from(cars).where(or(eq(cars.color, 'green'), eq(cars.color, 'blue')));
  * ```
  */
  where(where) {
    if (typeof where === "function") where = where(new Proxy(this.config.fields, new SelectionProxyHandler({
      sqlAliasedBehavior: "sql",
      sqlBehavior: "sql"
    })));
    this.config.where = where;
    return this;
  }
  /**
  * Adds a `having` clause to the query.
  *
  * Calling this method will select only those rows that fulfill a specified condition. It is typically used with aggregate functions to filter the aggregated data based on a specified condition.
  *
  * See docs: {@link https://orm.drizzle.team/docs/select#aggregations}
  *
  * @param having the `having` clause.
  *
  * @example
  *
  * ```ts
  * // Select all brands with more than one car
  * await db.select({
  * 	brand: cars.brand,
  * 	count: sql<number>`cast(count(${cars.id}) as int)`,
  * })
  *   .from(cars)
  *   .groupBy(cars.brand)
  *   .having(({ count }) => gt(count, 1));
  * ```
  */
  having(having) {
    if (typeof having === "function") having = having(new Proxy(this.config.fields, new SelectionProxyHandler({
      sqlAliasedBehavior: "sql",
      sqlBehavior: "sql"
    })));
    this.config.having = having;
    return this;
  }
  groupBy(...columns2) {
    if (typeof columns2[0] === "function") {
      const groupBy = columns2[0](new Proxy(this.config.fields, new SelectionProxyHandler({
        sqlAliasedBehavior: "alias",
        sqlBehavior: "sql"
      })));
      this.config.groupBy = Array.isArray(groupBy) ? groupBy : [groupBy];
    } else this.config.groupBy = columns2;
    return this;
  }
  orderBy(...columns2) {
    if (typeof columns2[0] === "function") {
      const orderBy = columns2[0](new Proxy(this.config.fields, new SelectionProxyHandler({
        sqlAliasedBehavior: "alias",
        sqlBehavior: "sql"
      })));
      const orderByArray = Array.isArray(orderBy) ? orderBy : [orderBy];
      if (this.config.setOperators.length > 0) this.config.setOperators.at(-1).orderBy = orderByArray;
      else this.config.orderBy = orderByArray;
    } else {
      const orderByArray = columns2;
      if (this.config.setOperators.length > 0) this.config.setOperators.at(-1).orderBy = orderByArray;
      else this.config.orderBy = orderByArray;
    }
    return this;
  }
  /**
  * Adds a `limit` clause to the query.
  *
  * Calling this method will set the maximum number of rows that will be returned by this query.
  *
  * See docs: {@link https://orm.drizzle.team/docs/select#limit--offset}
  *
  * @param limit the `limit` clause.
  *
  * @example
  *
  * ```ts
  * // Get the first 10 people from this query.
  * await db.select().from(people).limit(10);
  * ```
  */
  limit(limit) {
    if (this.config.setOperators.length > 0) this.config.setOperators.at(-1).limit = limit;
    else this.config.limit = limit;
    return this;
  }
  /**
  * Adds an `offset` clause to the query.
  *
  * Calling this method will skip a number of rows when returning results from this query.
  *
  * See docs: {@link https://orm.drizzle.team/docs/select#limit--offset}
  *
  * @param offset the `offset` clause.
  *
  * @example
  *
  * ```ts
  * // Get the 10th-20th people from this query.
  * await db.select().from(people).offset(10).limit(10);
  * ```
  */
  offset(offset) {
    if (this.config.setOperators.length > 0) this.config.setOperators.at(-1).offset = offset;
    else this.config.offset = offset;
    return this;
  }
  getSQL() {
    this.config.fieldsFlat ??= orderSelectedFields(this.config.fields, void 0, this.dialect.codecs);
    return this.dialect.buildSelectQuery(this.config);
  }
  toSQL() {
    return this.dialect.sqlToQuery(this.getSQL());
  }
  as(alias) {
    return new Proxy(new Subquery(this.getSQL(), this.config.fields, alias), new SelectionProxyHandler({
      alias,
      sqlAliasedBehavior: "alias",
      sqlBehavior: "error"
    }));
  }
  /** @internal */
  getSelectedFields() {
    return new Proxy(this.config.fields, new SelectionProxyHandler({
      alias: this.tableName,
      sqlAliasedBehavior: "alias",
      sqlBehavior: "error"
    }));
  }
  $dynamic() {
    return this;
  }
  /**
  * Prepares the query on the session, for every runtime. The runtime's builder narrows the return type.
  *
  * @internal
  */
  _prepare(prepare = false) {
    const query = this.dialect.sqlToQuery(this.getSQL());
    const fieldsList = this.config.fieldsFlat;
    const mapper = this.config.mapper ??= this.dialect.mapperGenerators.rows(fieldsList, resolveNullableObjectPaths(fieldsList, this.joinsNotNullableMap));
    return this.session.prepareQuery(query, "arrays", prepare, "all", mapper);
  }
};
function createSetOperator(type, isAll) {
  return (leftSelect, rightSelect, ...restSelects) => {
    const setOperators = [rightSelect, ...restSelects].map((select) => ({
      type,
      isAll,
      rightSelect: select
    }));
    for (const setOperator of setOperators) if (!haveSameKeys(leftSelect.getSelectedFields(), setOperator.rightSelect.getSelectedFields())) throw new Error("Set operator error (union / intersect / except): selected fields are not the same or are in a different order");
    return leftSelect.addSetOperators(setOperators);
  };
}
var getSQLiteSetOperators = () => ({
  union,
  unionAll,
  intersect,
  except
});
var union = createSetOperator("union", false);
var unionAll = createSetOperator("union", true);
var intersect = createSetOperator("intersect", false);
var except = createSetOperator("except", false);

// node_modules/drizzle-orm/sqlite-core/dialect.js
var escapeSQLiteName = memoizeEscape((name) => `"${name.replace(/"/g, '""')}"`);
var rqbChunks = {
  json: new StringChunk("json"),
  object: new StringChunk("_object("),
  groupArray: new StringChunk("_group_array(json_object("),
  groupArrayClose: new StringChunk("))"),
  relationFrom: new StringChunk(' as "r" from ('),
  relationClose: new StringChunk(') as "t") as ')
};
var SQLiteDialect = class {
  static [entityKind] = "SQLiteDialect";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  codecs;
  mapperGenerators;
  constructor(config) {
    this.codecs = new CodecsCollection(resolveSQLiteTypeAlias, config?.codecs);
    this.mapperGenerators = config?.useJitMappers ? {
      rows: makeJitQueryMapper,
      relationalRows: makeJitRqbMapper
    } : {
      rows: makeDefaultQueryMapper,
      relationalRows: makeDefaultRqbMapper
    };
  }
  escapeName(name) {
    return escapeSQLiteName(name);
  }
  escapeParam(_num) {
    return "?";
  }
  escapeString(str) {
    return `'${str.replace(/'/g, "''")}'`;
  }
  buildWithCTE(queries) {
    if (!queries?.length) return void 0;
    const queriesLen = queries.length;
    const withSqlChunks = new Array(queriesLen + 1);
    let writeIdx = 0;
    withSqlChunks[writeIdx++] = commonStringChunks["with "];
    for (let i = 0; i < queriesLen; ++i) {
      const w = queries[i];
      withSqlChunks[writeIdx++] = i < queriesLen - 1 ? sql`${sql.identifier(w._.alias)} as (${w._.sql}), ` : sql`${sql.identifier(w._.alias)} as (${w._.sql}) `;
    }
    return new SQL(withSqlChunks);
  }
  buildDeleteQuery({ table, where, returning, withList, limit, orderBy }) {
    const withSql = this.buildWithCTE(withList);
    const returningSql = returning ? sql` returning ${this.buildSelection(returning, {
      isSingleTable: true,
      table
    })}` : void 0;
    const whereSql = where ? sql` where ${where}` : void 0;
    const orderBySql = this.buildOrderBy(orderBy);
    const limitSql = this.buildLimit(limit);
    return sql`${withSql}delete from ${table}${whereSql}${returningSql}${orderBySql}${limitSql}`;
  }
  buildUpdateSet(table, set) {
    const tableColumns = table[Table.Symbol.Columns];
    const columnNames = Object.keys(tableColumns).filter((colName) => set[colName] !== void 0 || tableColumns[colName]?.onUpdateFn !== void 0);
    const setLength = columnNames.length;
    const setArr = new Array(setLength);
    for (let i = 0; i < columnNames.length; ++i) {
      const colName = columnNames[i];
      const col = tableColumns[colName];
      let value;
      if (set[colName] !== void 0) value = set[colName];
      else {
        const updateRes = col.onUpdateFn?.();
        value = is(updateRes, SQL) ? updateRes : sql.param(updateRes, col);
      }
      setArr[i] = i < setLength - 1 ? sql`${sql.identifier(col.name)} = ${value}, ` : sql`${sql.identifier(col.name)} = ${value}`;
    }
    return new SQL(setArr);
  }
  buildUpdateQuery({ table, set, where, returning, withList, joins, from, limit, orderBy }) {
    const withSql = this.buildWithCTE(withList);
    const setSql = this.buildUpdateSet(table, set);
    const fromSql = from && new SQL([commonStringChunks[" from "], this.buildFromTable(from)]);
    const joinsSql = this.buildJoins(joins);
    const returningSql = returning ? sql` returning ${this.buildSelection(returning, {
      isSingleTable: true,
      table
    })}` : void 0;
    const whereSql = where ? sql` where ${where}` : void 0;
    const orderBySql = this.buildOrderBy(orderBy);
    const limitSql = this.buildLimit(limit);
    return sql`${withSql}update ${table} set ${setSql}${fromSql}${joinsSql}${whereSql}${returningSql}${orderBySql}${limitSql}`;
  }
  /**
  * Builds selection SQL with provided fields/expressions
  *
  * Examples:
  *
  * `select <selection> from`
  *
  * `insert ... returning <selection>`
  *
  * If `isSingleTable` is true, then columns won't be prefixed with table name
  */
  buildSelection(fields, { isSingleTable = false, table } = {}) {
    const { length: columnsLen } = fields;
    const chunks = [];
    const tableKind = chunkKindOf(table);
    const tableName = table ? isChunk(table, tableKind, chunkKinds.sql) || isChunk(table, tableKind, chunkKinds.subquery) ? void 0 : table[Table.Symbol.IsAlias] || table[Table.Symbol.Schema] === void 0 ? table[Table.Symbol.Name] : `${table[Table.Symbol.Schema]}.${table[Table.Symbol.Name]}` : void 0;
    for (let i = 0; i < columnsLen; ++i) {
      const { field, fieldType } = fields[i];
      switch (fieldType) {
        case "Column": {
          let name;
          if (isSingleTable) name = field.isAlias ? sql.identifier(getOriginalColumnFromAlias(field).name) : sql.identifier(field.name);
          else name = field.isAlias ? getOriginalColumnFromAlias(field) : field;
          chunks.push(field.isAlias ? sql`${name} as ${field}` : name);
          break;
        }
        case "SQL.Aliased":
          if (field.isSelectionField) {
            const query = !isSingleTable && field.origin !== void 0 ? sql`${sql.identifier(field.origin)}.${sql.identifier(field.fieldAlias)}` : sql.identifier(field.fieldAlias);
            chunks.push(query);
          } else {
            if (isSingleTable && tableName !== void 0) {
              const { queryChunks } = field.sql;
              const newChunks = new Array(queryChunks.length);
              let abort = false;
              for (let i2 = 0; i2 < queryChunks.length; ++i2) {
                const c = queryChunks[i2];
                if (is(c, Column)) {
                  const { table: table2 } = c;
                  if ((table2[Table.Symbol.IsAlias] || table2[Table.Symbol.Schema] === void 0 ? table2[Table.Symbol.Name] : `${table2[Table.Symbol.Schema]}.${table2[Table.Symbol.Name]}`) !== tableName) {
                    abort = true;
                    break;
                  }
                  newChunks[i2] = sql.identifier(c.name);
                } else newChunks[i2] = c;
              }
              if (abort) chunks.push(field.sql);
              else {
                const newSql = new SQL(newChunks);
                if (field.sql.shouldInlineParams) newSql.inlineParams();
                chunks.push(newSql);
              }
            } else chunks.push(field.sql);
            chunks.push(sql` as ${sql.identifier(field.fieldAlias)}`);
          }
          break;
        case "SQL":
          if (isSingleTable && tableName !== void 0) {
            const { queryChunks } = field;
            const newChunks = new Array(queryChunks.length);
            let abort = false;
            for (let i2 = 0; i2 < queryChunks.length; ++i2) {
              const c = queryChunks[i2];
              if (is(c, Column)) {
                const { table: table2 } = c;
                if ((table2[Table.Symbol.IsAlias] || table2[Table.Symbol.Schema] === void 0 ? table2[Table.Symbol.Name] : `${table2[Table.Symbol.Schema]}.${table2[Table.Symbol.Name]}`) !== tableName) {
                  abort = true;
                  break;
                }
                newChunks[i2] = sql.identifier(c.name);
              } else newChunks[i2] = c;
            }
            if (abort) chunks.push(field);
            else {
              const newSql = new SQL(newChunks);
              if (field.shouldInlineParams) newSql.inlineParams();
              chunks.push(newSql);
            }
          } else chunks.push(field);
          break;
        case "Subquery":
          if (!field._.isWith) {
            const inner = sql`(${field._.sql})`;
            chunks.push(sql`${inner} ${sql.identifier(field._.alias)}`);
          } else chunks.push(field);
      }
      if (i < columnsLen - 1) chunks.push(commonStringChunks[", "]);
    }
    return new SQL(chunks);
  }
  buildJoins(joins) {
    if (!joins || joins.length === 0) return;
    const joinsArray = [];
    if (joins) for (const [index2, joinMeta] of joins.entries()) {
      if (index2 === 0) joinsArray.push(commonStringChunks[" "]);
      const table = joinMeta.table;
      const onSql = joinMeta.on ? sql` on ${joinMeta.on}` : void 0;
      if (is(table, SQLiteTable)) joinsArray.push(sql`${new StringChunk(joinMeta.joinType)} join ${table[Table.Symbol.IsAlias] ? aliasedTableSQL(table) : table}${onSql}`);
      else joinsArray.push(sql`${new StringChunk(joinMeta.joinType)} join ${table}${onSql}`);
      if (index2 < joins.length - 1) joinsArray.push(commonStringChunks[" "]);
    }
    return new SQL(joinsArray);
  }
  buildLimit(limit) {
    return limit === void 0 ? void 0 : sql` limit ${limit}`;
  }
  buildOrderBy(orderBy) {
    const orderByList = [];
    if (orderBy) for (const [index2, orderByValue] of orderBy.entries()) {
      orderByList.push(orderByValue);
      if (index2 < orderBy.length - 1) orderByList.push(commonStringChunks[", "]);
    }
    return orderByList.length > 0 ? sql` order by ${sql.join(orderByList)}` : void 0;
  }
  buildFromTable(table) {
    if (is(table, Table) && table[Table.Symbol.IsAlias]) return aliasedTableSQL(table);
    if (is(table, View) && table[ViewBaseConfig].isAlias) {
      let fullName = sql`${sql.identifier(table[ViewBaseConfig].originalName)}`;
      if (table[ViewBaseConfig].schema) fullName = sql`${sql.identifier(table[ViewBaseConfig].schema)}.${fullName}`;
      return sql`${fullName} ${sql.identifier(table[ViewBaseConfig].name)}`;
    }
    return table;
  }
  buildSelectQuery({ withList, fields, fieldsFlat, where, having, table, joins, orderBy, groupBy, limit, offset, distinct, setOperators }) {
    const fieldsList = fieldsFlat ?? orderSelectedFields(fields, void 0, this.codecs);
    const tableKind = chunkKindOf(table);
    const ownTableName = isChunk(table, tableKind, chunkKinds.subquery) ? table._.alias : isChunk(table, tableKind, chunkKinds.view) ? table[ViewBaseConfig].name : isChunk(table, tableKind, chunkKinds.sql) ? void 0 : getTableName(table);
    for (const f of fieldsList) if (is(f.field, Column) && getTableName(f.field.table) !== ownTableName && !((table2) => joins?.some(({ alias }) => alias === (table2[Table.Symbol.IsAlias] ? getTableName(table2) : table2[Table.Symbol.BaseName])))(f.field.table)) {
      const tableName = getTableName(f.field.table);
      throw new Error(`Your "${f.path.join("->")}" field references a column "${tableName}"."${f.field.name}", but the table "${tableName}" is not part of the query! Did you forget to join it?`);
    }
    const isSingleTable = !joins || joins.length === 0;
    const withSql = this.buildWithCTE(withList);
    const distinctSql = distinct ? sql` distinct` : void 0;
    const selection = this.buildSelection(fieldsList, {
      isSingleTable,
      table
    });
    const tableSql = this.buildFromTable(table);
    const joinsSql = this.buildJoins(joins);
    const whereSql = where ? sql` where ${where}` : void 0;
    const havingSql = having ? sql` having ${having}` : void 0;
    const groupByList = [];
    if (groupBy) for (const [index2, groupByValue] of groupBy.entries()) {
      groupByList.push(groupByValue);
      if (index2 < groupBy.length - 1) groupByList.push(commonStringChunks[", "]);
    }
    const groupBySql = groupByList.length > 0 ? sql` group by ${sql.join(groupByList)}` : void 0;
    const orderBySql = this.buildOrderBy(orderBy);
    const limitSql = this.buildLimit(limit);
    const offsetSql = offset === void 0 ? void 0 : sql` offset ${offset}`;
    const finalQuery = sql`${withSql}select${distinctSql} ${selection} from ${tableSql}${joinsSql}${whereSql}${groupBySql}${havingSql}${orderBySql}${limitSql}${offsetSql}`;
    if (setOperators.length > 0) return this.buildSetOperations(finalQuery, fieldsList, setOperators);
    return finalQuery;
  }
  buildSetOperations(leftSelect, outputSelection, setOperators) {
    const operandTypes = [];
    for (let i = 0; i < setOperators.length; ++i) {
      const setOperator = setOperators[i];
      leftSelect = this.buildSetOperationQuery({
        leftSelect,
        setOperator
      });
      const rightSelection = orderSelectedFields(setOperator.rightSelect.getSelectedFields());
      for (let j = 0; j < outputSelection.length; ++j) {
        const l = outputSelection[j];
        const lPath = l.path.join(".");
        const r = rightSelection.find((e) => e.path.join(".") === lPath);
        const lc = l.codecOverride ?? l.column?.codec;
        const rc = r.codecOverride ?? r.column?.codec;
        if (i === 0 && lc) (operandTypes[j] = /* @__PURE__ */ new Set()).add(l.column?.codec ?? lc);
        if (rc) (operandTypes[j] ??= /* @__PURE__ */ new Set()).add(r.column?.codec ?? rc);
        l.codecOverride = lc && rc ? resolveUnionType(lc, rc) : lc;
      }
    }
    for (let i = 0; i < outputSelection.length; ++i) {
      const out = outputSelection[i];
      if (!out.codecOverride) continue;
      const types = operandTypes[i];
      if (types?.has("blob:bigint") && types.has("numeric:bigint")) {
        const fromBlob = this.codecs.get(out.column, "normalize", "blob:bigint");
        const fromNumeric = this.codecs.get(out.column, "normalize", "numeric:bigint");
        if (fromBlob && fromNumeric) {
          out.codec = (value) => typeof value === "object" ? fromBlob(value) : fromNumeric(value);
          continue;
        }
      }
      out.codec = this.codecs.get(out.column, "normalize", out.codecOverride);
    }
    return leftSelect;
  }
  buildSetOperationQuery({ leftSelect, setOperator: { type, isAll, rightSelect, limit, orderBy, offset } }) {
    const leftChunk = sql`${leftSelect.getSQL()} `;
    const rightChunk = sql`${rightSelect.getSQL()}`;
    let orderBySql;
    if (orderBy && orderBy.length > 0) {
      const orderByValues = [];
      for (const singleOrderBy of orderBy) if (is(singleOrderBy, SQLiteColumn)) orderByValues.push(sql.identifier(singleOrderBy.name));
      else if (is(singleOrderBy, SQL)) orderByValues.push(sql`${unqualifyColumns(singleOrderBy)}`);
      else orderByValues.push(sql`${singleOrderBy}`);
      orderBySql = sql` order by ${sql.join(orderByValues, commonStringChunks[", "])}`;
    }
    const limitSql = limit === void 0 ? void 0 : sql` limit ${limit}`;
    const operatorChunk = new StringChunk(`${type} ${isAll ? "all " : ""}`);
    const offsetSql = offset === void 0 ? void 0 : sql` offset ${offset}`;
    return sql`${leftChunk}${operatorChunk}${rightChunk}${orderBySql}${limitSql}${offsetSql}`;
  }
  buildInsertQuery({ table, values: valuesOrSelect, onConflict, returning, withList, select, columnList }) {
    const columns2 = table[Table.Symbol.Columns];
    const colEntries = columnList ? columnList.map((name) => [name, columns2[name]]) : Object.entries(columns2);
    const colEntriesFiltered = select && !is(valuesOrSelect, SQL) ? Object.keys(valuesOrSelect.getSelectedFields()).map((key) => [key, columns2[key]]) : colEntries.filter(([_, col]) => !col.shouldDisableInsert());
    const insertOrderArr = new Array(colEntriesFiltered.length * 2 + 1);
    let writeIdx = 0;
    insertOrderArr[writeIdx++] = commonStringChunks["("];
    for (let i = 0; i < colEntriesFiltered.length; ++i) {
      const [, { name }] = colEntriesFiltered[i];
      insertOrderArr[writeIdx++] = sql.identifier(name);
      if (i < colEntriesFiltered.length - 1) insertOrderArr[writeIdx++] = commonStringChunks[", "];
    }
    insertOrderArr[writeIdx++] = commonStringChunks[")"];
    const insertOrder = new SQL(insertOrderArr);
    let valuesSqlList;
    if (select) valuesSqlList = [valuesOrSelect.getSQL()];
    else {
      const values = valuesOrSelect;
      const cells = new Array(values.length * colEntriesFiltered.length);
      let writeIdx2 = 0;
      for (let valueIndex = 0; valueIndex < values.length; ++valueIndex) {
        const value = values[valueIndex];
        for (let i = 0; i < colEntriesFiltered.length; ++i) {
          const [fieldName, col] = colEntriesFiltered[i];
          const colValue = value[fieldName];
          if (colValue === void 0) {
            if (col.defaultFn !== void 0) cells[writeIdx2++] = col.defaultFn();
            else if (col.default !== null && col.default !== void 0) cells[writeIdx2++] = col.default;
            else if (col.onUpdateFn !== void 0) cells[writeIdx2++] = col.onUpdateFn();
            else cells[writeIdx2++] = commonStringChunks["null"];
          } else cells[writeIdx2++] = colValue;
        }
      }
      valuesSqlList = [commonStringChunks["values "], new ValueRows(cells, colEntriesFiltered.map(([, col]) => col))];
    }
    const withSql = this.buildWithCTE(withList);
    const valuesSql = new SQL(valuesSqlList);
    const returningSql = returning ? sql` returning ${this.buildSelection(returning, {
      isSingleTable: true,
      table
    })}` : void 0;
    const onConflictSql = onConflict?.length ? sql.join(onConflict) : void 0;
    return sql`${withSql}insert into ${table} ${insertOrder} ${valuesSql}${onConflictSql}${returningSql}`;
  }
  sqlToQuery(sql2, invokeSource) {
    return sql2.toQuery({
      escapeName: this.escapeName,
      escapeParam: this.escapeParam,
      escapeString: this.escapeString,
      codecs: this.codecs,
      invokeSource
    });
  }
  buildRelationalQuery(config) {
    const chunks = [];
    const selection = this.collectRelationalQuery(config, chunks);
    return {
      sql: new SQL(chunks),
      selection
    };
  }
  collectRelationalQuery({ schema, table, tableConfig, queryConfig: config, relationWhere, mode, nested, errorPath, depth, through, jsonb, withSubqueries }, collectTo) {
    const selection = [];
    const isSingle = mode === "first";
    const params = config === true ? void 0 : config;
    const currentPath = errorPath ?? "";
    const currentDepth = depth ?? 0;
    const collector = withSubqueries ?? { subqueries: /* @__PURE__ */ new Map() };
    if (!currentDepth) {
      collectSubquery(collector, table);
      table = aliasedTable(table, `d${currentDepth}`);
    }
    const tableRef = table[Qualifier];
    const limit = isSingle ? 1 : params?.limit;
    const offset = params?.offset;
    const { sql: where } = relationalQueryWhereToSQL(table, params, tableConfig.relations, schema, collector, relationWhere);
    const order2 = params?.orderBy ? relationsOrderToSQL(table, params.orderBy, tableConfig.relations, schema, collector) : void 0;
    const withParam = params ? params.with : void 0;
    const withKeys = [];
    if (withParam) {
      for (const key of Object.keys(withParam)) if (withParam[key]) withKeys.push(key);
    }
    const withIdx = currentDepth ? -1 : collectTo.length;
    if (!currentDepth) collectTo.push(void 0);
    collectTo.push(commonStringChunks["select "]);
    let selected = buildRqbColumns(tableRef, tableConfig.table[TableColumns], selection, !!nested, tableConfig.name, this.codecs, collectTo, params?.columns) ? 1 : 0;
    if (params?.extras) {
      const mark = collectTo.length;
      if (selected) collectTo.push(commonStringChunks[", "]);
      const extras = relationExtrasToSQL(table, params.extras, this.codecs, !!nested, collectTo);
      selection.push(...extras.selection);
      if (extras.sql) ++selected;
      else collectTo.length = mark;
    }
    if (!selected && !withKeys.length) throw new DrizzleError({ message: `No fields selected for table "${tableConfig.name}"${currentPath ? ` ("${currentPath}")` : ""}` });
    for (const k of withKeys) {
      const join6 = withParam[k];
      const relation = tableConfig.relations[k];
      if (!relation) throw new DrizzleError({ message: `Unknown relation "${tableConfig.name}" -> "${k}"` });
      const isSingle2 = relation.relationType === "one";
      collectSubquery(collector, relation.targetTable);
      collectSubquery(collector, relation.throughTable);
      const targetTable = aliasedTable(relation.targetTable, `d${currentDepth + 1}`);
      const throughTable = relation.throughTable ? aliasedTable(relation.throughTable, `tr${currentDepth}`) : void 0;
      const { filter, joinCondition } = relationToSQL(relation, table, targetTable, throughTable);
      if (selected++) collectTo.push(commonStringChunks[", "]);
      const jsonIdx = collectTo.length;
      collectTo.push(void 0, rqbChunks.relationFrom);
      const innerSelection = this.collectRelationalQuery({
        table: targetTable,
        mode: isSingle2 ? "first" : "many",
        schema,
        queryConfig: join6,
        tableConfig: schema[relation.targetTableName],
        relationWhere: filter,
        nested: true,
        errorPath: `${currentPath.length ? `${currentPath}.` : ""}${k}`,
        depth: currentDepth + 1,
        withSubqueries: collector,
        through: throughTable ? {
          table: throughTable,
          condition: joinCondition
        } : void 0,
        jsonb
      }, collectTo);
      collectTo.push(rqbChunks.relationClose, sql.identifier(k));
      const jsonChunks = [
        commonStringChunks["(select "],
        nested ? jsonb : rqbChunks.json,
        isSingle2 ? rqbChunks.object : rqbChunks.groupArray
      ];
      for (let i = 0; i < innerSelection.length; ++i) {
        const s = innerSelection[i];
        if (i) jsonChunks.push(commonStringChunks[", "]);
        jsonChunks.push(new StringChunk(this.escapeString(s.key)), commonStringChunks[", "]);
        if (s.selection) jsonChunks.push(jsonb, commonStringChunks["("], sql.identifier(s.key), commonStringChunks[")"]);
        else jsonChunks.push(sql.identifier(s.key));
      }
      jsonChunks.push(isSingle2 ? commonStringChunks[")"] : rqbChunks.groupArrayClose);
      collectTo[jsonIdx] = new SQL(jsonChunks);
      selection.push({
        field: targetTable,
        fieldType: "Nested",
        key: k,
        selection: innerSelection,
        isArray: !isSingle2,
        isOptional: (relation.optional ?? false) || join6 !== true && !!join6.where
      });
    }
    collectTo.push(commonStringChunks[" from "]);
    getTableAsAliasSQL(table, collectTo);
    if (through) {
      collectTo.push(commonStringChunks[" inner join "]);
      getTableAsAliasSQL(through.table, collectTo);
      collectTo.push(commonStringChunks[" on "], ...through.condition);
    }
    if (where) collectTo.push(commonStringChunks[" where "], ...where);
    if (order2) collectTo.push(commonStringChunks[" order by "], ...order2);
    if (limit !== void 0) collectTo.push(commonStringChunks[" limit "], limit);
    if (offset !== void 0) collectTo.push(commonStringChunks[" offset "], offset);
    if (withIdx !== -1) collectTo[withIdx] = this.buildWithCTE([...collector.subqueries.values()]);
    return selection;
  }
};

// node_modules/drizzle-orm/sqlite-core/query-builders/query-builder.js
var QueryBuilder = class {
  static [entityKind] = "SQLiteQueryBuilder";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  dialect;
  dialectConfig;
  constructor(dialect) {
    this.dialect = is(dialect, SQLiteDialect) ? dialect : void 0;
    this.dialectConfig = is(dialect, SQLiteDialect) ? void 0 : dialect;
  }
  $with = (alias, selection) => {
    const queryBuilder = this;
    const as = (qb) => {
      if (typeof qb === "function") qb = qb(queryBuilder);
      const sql2 = qb.getSQL();
      return new Proxy(new WithSubquery(sql2, selection ?? ("getSelectedFields" in qb ? qb.getSelectedFields() ?? {} : {}), alias, true), new SelectionProxyHandler({
        alias,
        sqlAliasedBehavior: "alias",
        sqlBehavior: "error"
      }));
    };
    return { as };
  };
  with(...queries) {
    const self = this;
    function select(fields) {
      return new SQLiteSelectBuilder({
        fields: fields ?? void 0,
        session: void 0,
        dialect: self.getDialect(),
        withList: queries
      });
    }
    function selectDistinct(fields) {
      return new SQLiteSelectBuilder({
        fields: fields ?? void 0,
        session: void 0,
        dialect: self.getDialect(),
        withList: queries,
        distinct: true
      });
    }
    return {
      select,
      selectDistinct
    };
  }
  select(fields) {
    return new SQLiteSelectBuilder({
      fields: fields ?? void 0,
      session: void 0,
      dialect: this.getDialect()
    });
  }
  selectDistinct(fields) {
    return new SQLiteSelectBuilder({
      fields: fields ?? void 0,
      session: void 0,
      dialect: this.getDialect(),
      distinct: true
    });
  }
  getDialect() {
    if (!this.dialect) this.dialect = new SQLiteDialect(this.dialectConfig);
    return this.dialect;
  }
};

// node_modules/drizzle-orm/sqlite-core/query-builders/insert.js
var SQLiteInsertBuilder = class {
  table;
  session;
  dialect;
  withList;
  columnList;
  builder;
  static [entityKind] = "SQLiteInsertBuilder";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  constructor(table, session, dialect, withList, columnList, builder = SQLiteInsertBase) {
    this.table = table;
    this.session = session;
    this.dialect = dialect;
    this.withList = withList;
    this.columnList = columnList;
    this.builder = builder;
  }
  values(values) {
    values = Array.isArray(values) ? values : [values];
    if (values.length === 0) throw new Error("values() must be called with at least one value");
    return new this.builder(this.table, values, this.session, this.dialect, this.withList, false, this.columnList);
  }
  select(selectQuery) {
    const select = typeof selectQuery === "function" ? selectQuery(new QueryBuilder()) : selectQuery;
    if (!is(select, SQL)) {
      const insertCols = Object.keys(this.table[Table.Symbol.Columns]);
      const selected = Object.keys(select._.selectedFields);
      for (const col of selected) if (!insertCols.includes(col)) throw new Error(`Insert select error: column "${col}" does not exist in table "${this.table[Table.Symbol.Name]}"`);
    }
    return new this.builder(this.table, select, this.session, this.dialect, this.withList, true, this.columnList);
  }
};
var SQLiteInsertBase = class {
  session;
  dialect;
  static [entityKind] = "SQLiteInsert";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  /** @internal */
  config;
  constructor(table, values, session, dialect, withList, select, columnList) {
    this.session = session;
    this.dialect = dialect;
    this.config = {
      table,
      values,
      withList,
      select,
      columnList
    };
  }
  returning(fields = this.config.table[SQLiteTable.Symbol.Columns]) {
    this.config.returning = orderSelectedFields(fields, void 0, this.dialect.codecs);
    return this;
  }
  /**
  * Adds an `on conflict do nothing` clause to the query.
  *
  * Calling this method simply avoids inserting a row as it's alternative action.
  *
  * See docs: {@link https://orm.drizzle.team/docs/insert#on-conflict-do-nothing}
  *
  * @param config The `target` and `where` clauses.
  *
  * @example
  * ```ts
  * // Insert one row and cancel the insert if there's a conflict
  * await db.insert(cars)
  *   .values({ id: 1, brand: 'BMW' })
  *   .onConflictDoNothing();
  *
  * // Explicitly specify conflict target
  * await db.insert(cars)
  *   .values({ id: 1, brand: 'BMW' })
  *   .onConflictDoNothing({ target: cars.id });
  * ```
  */
  onConflictDoNothing(config = {}) {
    if (!this.config.onConflict) this.config.onConflict = [];
    if (config.target === void 0) this.config.onConflict.push(sql` on conflict do nothing`);
    else {
      const targetSql = Array.isArray(config.target) ? sql`${config.target}` : sql`${[config.target]}`;
      const whereSql = config.where ? sql` where ${config.where}` : sql``;
      this.config.onConflict.push(sql` on conflict ${targetSql}${whereSql} do nothing`);
    }
    return this;
  }
  onConflictDoUpdate(config) {
    if (config.where && (config.targetWhere || config.setWhere)) throw new Error('You cannot use both "where" and "targetWhere"/"setWhere" at the same time - "where" is deprecated, use "targetWhere" or "setWhere" instead.');
    if (!this.config.onConflict) this.config.onConflict = [];
    const whereSql = config.where ? sql` where ${config.where}` : void 0;
    const targetWhereSql = config.targetWhere ? sql` where ${config.targetWhere}` : void 0;
    const setWhereSql = config.setWhere ? sql` where ${config.setWhere}` : void 0;
    const targetSql = Array.isArray(config.target) ? sql`${config.target}` : sql`${[config.target]}`;
    const setSql = this.dialect.buildUpdateSet(this.config.table, mapUpdateSet(this.config.table, config.set));
    this.config.onConflict.push(sql` on conflict ${targetSql}${targetWhereSql} do update set ${setSql}${whereSql}${setWhereSql}`);
    return this;
  }
  getSQL() {
    return this.dialect.buildInsertQuery(this.config);
  }
  toSQL() {
    return this.dialect.sqlToQuery(this.getSQL());
  }
  $dynamic() {
    return this;
  }
  /**
  * Prepares the query on the session, for every runtime. The runtime's builder narrows the return type.
  *
  * @internal
  */
  _prepare(prepare = false) {
    return this.session.prepareQuery(this.dialect.sqlToQuery(this.getSQL()), "arrays", prepare, this.config.returning ? "all" : "run", this.config.returning ? this.dialect.mapperGenerators.rows(this.config.returning, void 0) : void 0);
  }
};

// node_modules/drizzle-orm/sqlite-core/query-builders/update.js
var SQLiteUpdateBuilder = class {
  table;
  session;
  dialect;
  withList;
  builder;
  static [entityKind] = "SQLiteUpdateBuilder";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  constructor(table, session, dialect, withList, builder = SQLiteUpdateBase) {
    this.table = table;
    this.session = session;
    this.dialect = dialect;
    this.withList = withList;
    this.builder = builder;
  }
  set(values) {
    return new this.builder(this.table, mapUpdateSet(this.table, values), this.session, this.dialect, this.withList);
  }
};
var SQLiteUpdateBase = class {
  session;
  dialect;
  static [entityKind] = "SQLiteUpdate";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  /** @internal */
  config;
  constructor(table, set, session, dialect, withList) {
    this.session = session;
    this.dialect = dialect;
    this.config = {
      set,
      table,
      withList,
      joins: []
    };
  }
  from(source) {
    this.config.from = source;
    return this;
  }
  createJoin(joinType) {
    return ((table, on) => {
      const tableName = getTableLikeName(table);
      if (typeof tableName === "string" && this.config.joins.some((join6) => join6.alias === tableName)) throw new Error(`Alias "${tableName}" is already used in this query`);
      if (typeof on === "function") {
        const from = this.config.from ? is(table, SQLiteTable) ? table[Table.Symbol.Columns] : is(table, Subquery) ? table._.selectedFields : is(table, SQLiteViewBase) ? table[ViewBaseConfig].selectedFields : void 0 : void 0;
        on = on(new Proxy(this.config.table[Table.Symbol.Columns], new SelectionProxyHandler({
          sqlAliasedBehavior: "sql",
          sqlBehavior: "sql"
        })), from && new Proxy(from, new SelectionProxyHandler({
          sqlAliasedBehavior: "sql",
          sqlBehavior: "sql"
        })));
      }
      this.config.joins.push({
        on,
        table,
        joinType,
        alias: tableName
      });
      return this;
    });
  }
  leftJoin = this.createJoin("left");
  rightJoin = this.createJoin("right");
  innerJoin = this.createJoin("inner");
  fullJoin = this.createJoin("full");
  /**
  * Adds a 'where' clause to the query.
  *
  * Calling this method will update only those rows that fulfill a specified condition.
  *
  * See docs: {@link https://orm.drizzle.team/docs/update}
  *
  * @param where the 'where' clause.
  *
  * @example
  * You can use conditional operators and `sql function` to filter the rows to be updated.
  *
  * ```ts
  * // Update all cars with green color
  * db.update(cars).set({ color: 'red' })
  *   .where(eq(cars.color, 'green'));
  * // or
  * db.update(cars).set({ color: 'red' })
  *   .where(sql`${cars.color} = 'green'`)
  * ```
  *
  * You can logically combine conditional operators with `and()` and `or()` operators:
  *
  * ```ts
  * // Update all BMW cars with a green color
  * db.update(cars).set({ color: 'red' })
  *   .where(and(eq(cars.color, 'green'), eq(cars.brand, 'BMW')));
  *
  * // Update all cars with the green or blue color
  * db.update(cars).set({ color: 'red' })
  *   .where(or(eq(cars.color, 'green'), eq(cars.color, 'blue')));
  * ```
  */
  where(where) {
    this.config.where = where;
    return this;
  }
  orderBy(...columns2) {
    if (typeof columns2[0] === "function") {
      const orderBy = columns2[0](new Proxy(this.config.table[Table.Symbol.Columns], new SelectionProxyHandler({
        sqlAliasedBehavior: "alias",
        sqlBehavior: "sql"
      })));
      const orderByArray = Array.isArray(orderBy) ? orderBy : [orderBy];
      this.config.orderBy = orderByArray;
    } else {
      const orderByArray = columns2;
      this.config.orderBy = orderByArray;
    }
    return this;
  }
  limit(limit) {
    this.config.limit = limit;
    return this;
  }
  returning(fields = this.config.table[SQLiteTable.Symbol.Columns]) {
    this.config.returning = orderSelectedFields(fields, void 0, this.dialect.codecs);
    return this;
  }
  getSQL() {
    return this.dialect.buildUpdateQuery(this.config);
  }
  toSQL() {
    return this.dialect.sqlToQuery(this.getSQL());
  }
  $dynamic() {
    return this;
  }
  /**
  * Prepares the query on the session, for every runtime. The runtime's builder narrows the return type.
  *
  * @internal
  */
  _prepare(prepare = false) {
    return this.session.prepareQuery(this.dialect.sqlToQuery(this.getSQL()), "arrays", prepare, this.config.returning ? "all" : "run", this.config.returning ? this.dialect.mapperGenerators.rows(this.config.returning, void 0) : void 0);
  }
};

// node_modules/drizzle-orm/sqlite-core/query-builders/query.js
var RelationalQueryBuilder = class {
  mode;
  schema;
  table;
  tableConfig;
  dialect;
  session;
  forbidJsonb;
  builder;
  static [entityKind] = "SQLiteRelationalQueryBuilderV2";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  constructor(mode, schema, table, tableConfig, dialect, session, forbidJsonb, builder = SQLiteRelationalQuery) {
    this.mode = mode;
    this.schema = schema;
    this.table = table;
    this.tableConfig = tableConfig;
    this.dialect = dialect;
    this.session = session;
    this.forbidJsonb = forbidJsonb;
    this.builder = builder;
  }
  findMany(config) {
    return new this.builder(this.mode, this.schema, this.table, this.tableConfig, this.dialect, this.session, config ?? true, "many", this.forbidJsonb);
  }
  findFirst(config) {
    return new this.builder(this.mode, this.schema, this.table, this.tableConfig, this.dialect, this.session, config ?? true, "first", this.forbidJsonb);
  }
};
var SQLiteRelationalQuery = class {
  schema;
  tableConfig;
  dialect;
  session;
  config;
  forbidJsonb;
  static [entityKind] = "SQLiteRelationalQueryV2";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  /** @internal */
  mapper;
  /** @internal */
  mode;
  /** @internal */
  table;
  /** @internal */
  resultKind;
  constructor(resultKind, schema, table, tableConfig, dialect, session, config, mode, forbidJsonb) {
    this.schema = schema;
    this.tableConfig = tableConfig;
    this.dialect = dialect;
    this.session = session;
    this.config = config;
    this.forbidJsonb = forbidJsonb;
    this.resultKind = resultKind;
    this.mode = mode;
    this.table = table;
  }
  getSQL() {
    return this._getQuery().sql;
  }
  /** @internal */
  _getQuery() {
    const jsonb = this.forbidJsonb ? sql`json` : sql`jsonb`;
    return this.dialect.buildRelationalQuery({
      schema: this.schema,
      table: this.table,
      tableConfig: this.tableConfig,
      queryConfig: this.config,
      mode: this.mode,
      jsonb
    });
  }
  _toSQL() {
    const query = this._getQuery();
    return {
      query,
      builtQuery: this.dialect.sqlToQuery(query.sql)
    };
  }
  toSQL() {
    return this._toSQL().builtQuery;
  }
  /**
  * Prepares the query on the session, for every runtime. The runtime's builder narrows the return type.
  *
  * @internal
  */
  _prepare(prepare = false) {
    const { query, builtQuery } = this._toSQL();
    const mapper = this.mapper ??= this.dialect.mapperGenerators.relationalRows({
      isFirst: this.mode === "first",
      parseJson: true,
      parseJsonIfString: false,
      rootJsonMappers: false,
      selection: query.selection,
      arrayModeRoot: true
    });
    return this.session.prepareQuery(builtQuery, "arrays", prepare, "all", mapper);
  }
};

// node_modules/drizzle-orm/sqlite-core/db.js
var SQLiteDatabase = class {
  builders;
  dialect;
  session;
  forbidJsonb;
  static [entityKind] = "SQLiteBaseDatabase";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  query;
  constructor(builders, resultKind, dialect, session, relations, forbidJsonb) {
    this.builders = builders;
    this.dialect = dialect;
    this.session = session;
    this.forbidJsonb = forbidJsonb;
    this._ = {
      relations,
      session
    };
    const query = {};
    for (const [tableName, relation] of Object.entries(relations)) query[tableName] = new RelationalQueryBuilder(resultKind, relations, relations[relation.name].table, relation, dialect, session, forbidJsonb, builders.relationalQuery);
    this.query = query;
  }
  /**
  * Creates a subquery that defines a temporary named result set as a CTE.
  *
  * It is useful for breaking down complex queries into simpler parts and for reusing the result set in subsequent parts of the query.
  *
  * See docs: {@link https://orm.drizzle.team/docs/select#with-clause}
  *
  * @param alias The alias for the subquery.
  *
  * Failure to provide an alias will result in a DrizzleTypeError, preventing the subquery from being referenced in other queries.
  *
  * @example
  *
  * ```ts
  * // Create a subquery with alias 'sq' and use it in the select query
  * const sq = db.$with('sq').as(db.select().from(users).where(eq(users.id, 42)));
  *
  * const result = await db.with(sq).select().from(sq);
  * ```
  *
  * To select arbitrary SQL values as fields in a CTE and reference them in other CTEs or in the main query, you need to add aliases to them:
  *
  * ```ts
  * // Select an arbitrary SQL value as a field in a CTE and reference it in the main query
  * const sq = db.$with('sq').as(db.select({
  *   name: sql<string>`upper(${users.name})`.as('name'),
  * })
  * .from(users));
  *
  * const result = await db.with(sq).select({ name: sq.name }).from(sq);
  * ```
  */
  $with = (alias, selection) => {
    const as = (qb) => {
      if (typeof qb === "function") qb = qb(new QueryBuilder(this.dialect));
      const sql2 = qb.getSQL();
      return new Proxy(new WithSubquery(sql2, selection ?? ("getSelectedFields" in qb ? qb.getSelectedFields() ?? {} : {}), alias, true), new SelectionProxyHandler({
        alias,
        sqlAliasedBehavior: "alias",
        sqlBehavior: "error"
      }));
    };
    return { as };
  };
  $count(source, filters) {
    return new this.builders.count({
      source,
      filters,
      session: this.session,
      dialect: this.dialect
    });
  }
  with(...queries) {
    return {
      select: (fields) => this.buildSelect(fields, void 0, queries),
      selectDistinct: (fields) => this.buildSelect(fields, true, queries),
      update: (table) => this.buildUpdate(table, queries),
      insert: (table, ...columns2) => this.buildInsert(table, columns2, queries),
      delete: (table) => this.buildDelete(table, queries)
    };
  }
  select(fields) {
    return this.buildSelect(fields, void 0, void 0);
  }
  selectDistinct(fields) {
    return this.buildSelect(fields, true, void 0);
  }
  update(table) {
    return this.buildUpdate(table, void 0);
  }
  insert(into, ...columns2) {
    return this.buildInsert(into, columns2, void 0);
  }
  delete(from) {
    return this.buildDelete(from, void 0);
  }
  run(query) {
    return this.rawQuery(query, "raw", "run");
  }
  all(query, mode) {
    return this.rawQuery(query, mode ?? "objects", "all");
  }
  get(query, mode) {
    return this.rawQuery(query, mode ?? "objects", "get");
  }
  values(query) {
    return this.rawQuery(query, "arrays", "values");
  }
  /**
  * @internal
  * What a raw query (`run`, `all`, `get`, `values`) gives: the runtime's raw builder, which runs the prepared query
  * with it's `method` when awaited or yielded. Sync drivers' databases override it to run the query right away
  */
  wrapRaw(prepared, sequel, builtQuery, _method) {
    return new this.builders.raw(prepared, sequel, builtQuery);
  }
  rawQuery(query, mode, method) {
    const sequel = typeof query === "string" ? sql.raw(query) : query.getSQL();
    const builtQuery = this.dialect.sqlToQuery(sequel);
    const prepared = this.session.prepareQuery(builtQuery, mode, false, method);
    return this.wrapRaw(prepared, sequel, builtQuery, method);
  }
  buildSelect(fields, distinct, withList) {
    return new SQLiteSelectBuilder({
      fields: fields ?? void 0,
      session: this.session,
      dialect: this.dialect,
      withList,
      distinct
    }, this.builders.select);
  }
  buildUpdate(table, withList) {
    return new SQLiteUpdateBuilder(table, this.session, this.dialect, withList, this.builders.update);
  }
  buildInsert(into, columns2, withList) {
    return new SQLiteInsertBuilder(into, this.session, this.dialect, withList, columns2.length ? columns2 : void 0, this.builders.insert);
  }
  buildDelete(from, withList) {
    return new this.builders.delete(from, this.session, this.dialect, withList);
  }
};

// node_modules/drizzle-orm/runtime/core.js
var tracedSpan = (name, attributes, body) => tracer.startActiveSpan(name, (span) => {
  if (attributes) span?.setAttributes(attributes);
  return body();
});
function executePreparedQuery(runtime, query, logger, paramsInErrors, placeholderValues, run2, mapRows) {
  return runtime.suspend(() => {
    const sql2 = query._sql ? query._sql.join(" ") : query.sql;
    const params = query.params.length === 0 ? query.params : fillPlaceholders(query.params, placeholderValues ?? {});
    const onError = (e) => runtime.queryError(sql2, paramsInErrors ? params : void 0, e);
    const span = runtime.span;
    if (!span) return runtime.chain(runtime.detach(() => logger.logQuery(sql2, params)), () => {
      const rows = runtime.attempt(() => run2(params), onError);
      return mapRows ? runtime.chain(rows, mapRows) : rows;
    });
    const attributes = {
      "drizzle.query.text": sql2,
      "drizzle.query.params": JSON.stringify(params)
    };
    return span("drizzle.execute", attributes, () => runtime.chain(runtime.detach(() => logger.logQuery(sql2, params)), () => {
      const rows = span("drizzle.driver.execute", attributes, () => runtime.attempt(() => run2(params), onError));
      if (!mapRows) return rows;
      return runtime.chain(rows, (rows2) => span("drizzle.mapResponse", void 0, () => runtime.suspend(() => mapRows(rows2))));
    }));
  });
}
function* perform(value) {
  return yield value;
}
function runProgram(runtime, body) {
  return runtime.suspend(() => {
    const program = body();
    const step = (input) => {
      const next = program.next(input);
      return next.done ? next.value : runtime.chain(next.value, step);
    };
    return step();
  });
}

// node_modules/drizzle-orm/sqlite-core/session.js
var SQLitePreparedQuery = class {
  executors;
  query;
  mode;
  logger;
  paramsInErrors;
  static [entityKind] = "SQLiteBasePreparedQuery";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  /** @internal */
  mapper;
  /** @internal */
  executeMethod;
  constructor(executeMethod, executors, query, mapper, mode, logger, paramsInErrors) {
    this.executors = executors;
    this.query = query;
    this.mode = mode;
    this.logger = logger;
    this.paramsInErrors = paramsInErrors;
    this.mapper = mapper;
    this.executeMethod = executeMethod;
  }
  getQuery() {
    return this.query;
  }
  run(placeholderValues) {
    const { executors } = this;
    return executePreparedQuery(this.runtime, this.query, this.logger, this.paramsInErrors, placeholderValues, (params) => executors.run(params), void 0);
  }
  all(placeholderValues) {
    const { executors } = this;
    return executePreparedQuery(this.runtime, this.query, this.logger, this.paramsInErrors, placeholderValues, (params) => executors.all(params), this.mapper);
  }
  get(placeholderValues) {
    const { executors, mapper } = this;
    return executePreparedQuery(this.runtime, this.query, this.logger, this.paramsInErrors, placeholderValues, (params) => executors.get(params), (row) => row ? mapper ? mapper([row])[0] : row : void 0);
  }
  values(placeholderValues) {
    const { executors } = this;
    return executePreparedQuery(this.runtime, this.query, this.logger, this.paramsInErrors, placeholderValues, (params) => executors.all(params), void 0);
  }
  execute(placeholderValues) {
    return this[this.executeMethod](placeholderValues);
  }
};
var SQLiteSession = class {
  dialect;
  static [entityKind] = "SQLiteSession";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  constructor(dialect) {
    this.dialect = dialect;
  }
  run(query) {
    return this.prepareQuery(this.dialect.sqlToQuery(query), "raw", false, "run").run();
  }
  objects(query) {
    return this.prepareQuery(this.dialect.sqlToQuery(query), "objects", false, "all").all();
  }
  object(query) {
    return this.prepareQuery(this.dialect.sqlToQuery(query), "objects", false, "get").get();
  }
  arrays(query) {
    return this.prepareQuery(this.dialect.sqlToQuery(query), "arrays", false, "all").all();
  }
  array(query) {
    return this.prepareQuery(this.dialect.sqlToQuery(query), "arrays", false, "get").get();
  }
};

// node_modules/drizzle-orm/sqlite-core/query-builders/count.js
var SQLiteCountBuilder = class SQLiteCountBuilder2 extends SQL {
  countConfig;
  static [entityKind] = "SQLiteCountBuilder";
  dialect;
  session;
  static buildCount(source, filters, parens) {
    const where = sql` where ${filters}`.if(filters);
    const query = sql`select count(*) from ${source}${where}`;
    return parens ? sql`(${query})` : query;
  }
  constructor(countConfig) {
    super(SQLiteCountBuilder2.buildCount(countConfig.source, countConfig.filters, true).queryChunks);
    this.countConfig = countConfig;
    this.dialect = countConfig.dialect;
    this.session = countConfig.session;
    this.mapWith((e) => {
      if (typeof e === "number") return e;
      return Number(e ?? 0);
    });
  }
  executableSql;
  build() {
    if (!this.executableSql) {
      const { source, filters } = this.countConfig;
      this.executableSql = SQLiteCountBuilder2.buildCount(source, filters);
    }
    return this.dialect.sqlToQuery(this.executableSql);
  }
  /** @internal */
  _prepare() {
    return this.session.prepareQuery(this.build(), "arrays", false, "all", (rows) => {
      const v = rows[0]?.[0];
      if (typeof v === "number") return v;
      return v ? Number(v) : 0;
    });
  }
  /** Runs the count: the runtime's builder narrows the return type */
  execute(placeholderValues) {
    return this._prepare().execute(placeholderValues);
  }
};

// node_modules/drizzle-orm/sqlite-core/async/count.js
var SQLiteAsyncCountBuilder = class extends SQLiteCountBuilder {
  static [entityKind] = "SQLiteAsyncCountBuilder";
  /** @internal The count as the driver gives it: a Promise from async drivers, an `ExecuteResultSync` from sync ones */
  executeRaw(placeholderValues) {
    return this._prepare().execute(placeholderValues);
  }
  async execute(placeholderValues) {
    return await this.executeRaw(placeholderValues);
  }
};
applyMixins(SQLiteAsyncCountBuilder, [QueryPromise]);
var SQLiteSyncCountBuilder = class extends SQLiteAsyncCountBuilder {
  static [entityKind] = "SQLiteSyncCountBuilder";
  sync(placeholderValues) {
    return this.executeRaw(placeholderValues).sync();
  }
};

// node_modules/drizzle-orm/sqlite-core/query-builders/runnable.js
var SQLiteRunnableQuery = class {
  static [entityKind] = "SQLiteRunnableQuery";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  prepare() {
    return this._prepare(true);
  }
  run(placeholderValues) {
    return this._prepare().run(placeholderValues);
  }
  all(placeholderValues) {
    return this._prepare().all(placeholderValues);
  }
  get(placeholderValues) {
    return this._prepare().get(placeholderValues);
  }
  values(placeholderValues) {
    return this._prepare().values(placeholderValues);
  }
  execute(placeholderValues) {
    return this._prepare().execute(placeholderValues);
  }
};

// node_modules/drizzle-orm/sqlite-core/async/runnable.js
var SQLiteAsyncRunnableQuery = class {
  static [entityKind] = "SQLiteAsyncRunnableQuery";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  async execute(placeholderValues) {
    return this._prepare().execute(placeholderValues);
  }
};

// node_modules/drizzle-orm/sqlite-core/async/query.js
var SQLiteAsyncRelationalQuery = class extends SQLiteRelationalQuery {
  static [entityKind] = "SQLiteAsyncRelationalQueryV2";
};
var SQLiteSyncRelationalQuery = class extends SQLiteAsyncRelationalQuery {
  static [entityKind] = "SQLiteSyncRelationalQueryV2";
  sync(placeholderValues) {
    return this._prepare().execute(placeholderValues).sync();
  }
};
applyMixins(SQLiteAsyncRelationalQuery, [
  QueryPromise,
  SQLiteRunnableQuery,
  SQLiteAsyncRunnableQuery
]);

// node_modules/drizzle-orm/sqlite-core/query-builders/delete.js
var SQLiteDeleteBase = class {
  table;
  session;
  dialect;
  static [entityKind] = "SQLiteDelete";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  /** @internal */
  config;
  constructor(table, session, dialect, withList) {
    this.table = table;
    this.session = session;
    this.dialect = dialect;
    this.config = {
      table,
      withList
    };
  }
  /**
  * Adds a `where` clause to the query.
  *
  * Calling this method will delete only those rows that fulfill a specified condition.
  *
  * See docs: {@link https://orm.drizzle.team/docs/delete}
  *
  * @param where the `where` clause.
  *
  * @example
  * You can use conditional operators and `sql function` to filter the rows to be deleted.
  *
  * ```ts
  * // Delete all cars with green color
  * db.delete(cars).where(eq(cars.color, 'green'));
  * // or
  * db.delete(cars).where(sql`${cars.color} = 'green'`)
  * ```
  *
  * You can logically combine conditional operators with `and()` and `or()` operators:
  *
  * ```ts
  * // Delete all BMW cars with a green color
  * db.delete(cars).where(and(eq(cars.color, 'green'), eq(cars.brand, 'BMW')));
  *
  * // Delete all cars with the green or blue color
  * db.delete(cars).where(or(eq(cars.color, 'green'), eq(cars.color, 'blue')));
  * ```
  */
  where(where) {
    this.config.where = where;
    return this;
  }
  orderBy(...columns2) {
    if (typeof columns2[0] === "function") {
      const orderBy = columns2[0](new Proxy(this.config.table[Table.Symbol.Columns], new SelectionProxyHandler({
        sqlAliasedBehavior: "alias",
        sqlBehavior: "sql"
      })));
      const orderByArray = Array.isArray(orderBy) ? orderBy : [orderBy];
      this.config.orderBy = orderByArray;
    } else {
      const orderByArray = columns2;
      this.config.orderBy = orderByArray;
    }
    return this;
  }
  limit(limit) {
    this.config.limit = limit;
    return this;
  }
  returning(fields = this.table[SQLiteTable.Symbol.Columns]) {
    this.config.returning = orderSelectedFields(fields, void 0, this.dialect.codecs);
    return this;
  }
  getSQL() {
    return this.dialect.buildDeleteQuery(this.config);
  }
  toSQL() {
    return this.dialect.sqlToQuery(this.getSQL());
  }
  $dynamic() {
    return this;
  }
  /**
  * Prepares the query on the session, for every runtime. The runtime's builder narrows the return type.
  *
  * @internal
  */
  _prepare(prepare = false) {
    return this.session.prepareQuery(this.dialect.sqlToQuery(this.getSQL()), "arrays", prepare, this.config.returning ? "all" : "run", this.config.returning ? this.dialect.mapperGenerators.rows(this.config.returning, void 0) : void 0);
  }
};

// node_modules/drizzle-orm/sqlite-core/async/delete.js
var SQLiteAsyncDeleteBase = class extends SQLiteDeleteBase {
  static [entityKind] = "SQLiteAsyncDelete";
};
applyMixins(SQLiteAsyncDeleteBase, [
  QueryPromise,
  SQLiteRunnableQuery,
  SQLiteAsyncRunnableQuery
]);

// node_modules/drizzle-orm/sqlite-core/async/insert.js
var SQLiteAsyncInsertBase = class extends SQLiteInsertBase {
  static [entityKind] = "SQLiteAsyncInsert";
};
applyMixins(SQLiteAsyncInsertBase, [
  QueryPromise,
  SQLiteRunnableQuery,
  SQLiteAsyncRunnableQuery
]);

// node_modules/drizzle-orm/sqlite-core/query-builders/raw.js
var SQLiteRaw = class {
  prepared;
  sql;
  query;
  static [entityKind] = "SQLiteRaw";
  static [Symbol.hasInstance](value) {
    return is(value, this);
  }
  constructor(prepared, sql2, query) {
    this.prepared = prepared;
    this.sql = sql2;
    this.query = query;
  }
  getSQL() {
    return this.sql;
  }
  getQuery() {
    return this.query;
  }
  /** @internal */
  _prepare() {
    return this.prepared;
  }
  /** Runs the query: the runtime's builder narrows the return type */
  execute(placeholderValues) {
    return this.prepared.execute(placeholderValues);
  }
};

// node_modules/drizzle-orm/sqlite-core/async/raw.js
var SQLiteAsyncRaw = class extends SQLiteRaw {
  static [entityKind] = "SQLiteAsyncRaw";
  execute(placeholderValues) {
    return this.prepared.execute(placeholderValues);
  }
};
applyMixins(SQLiteAsyncRaw, [QueryPromise]);

// node_modules/drizzle-orm/sqlite-core/async/select.js
var SQLiteAsyncSelectBase = class extends SQLiteSelectBase {
  static [entityKind] = "SQLiteAsyncSelect";
};
applyMixins(SQLiteAsyncSelectBase, [
  QueryPromise,
  SQLiteRunnableQuery,
  SQLiteAsyncRunnableQuery
]);

// node_modules/drizzle-orm/sqlite-core/async/update.js
var SQLiteAsyncUpdateBase = class extends SQLiteUpdateBase {
  static [entityKind] = "SQLiteAsyncUpdate";
};
applyMixins(SQLiteAsyncUpdateBase, [
  QueryPromise,
  SQLiteRunnableQuery,
  SQLiteAsyncRunnableQuery
]);

// node_modules/drizzle-orm/sqlite-core/async/db.js
var sqliteAsyncBuilders = {
  select: SQLiteAsyncSelectBase,
  insert: SQLiteAsyncInsertBase,
  update: SQLiteAsyncUpdateBase,
  delete: SQLiteAsyncDeleteBase,
  count: SQLiteAsyncCountBuilder,
  raw: SQLiteAsyncRaw,
  relationalQuery: SQLiteAsyncRelationalQuery
};
var sqliteSyncBuilders = {
  ...sqliteAsyncBuilders,
  count: SQLiteSyncCountBuilder,
  relationalQuery: SQLiteSyncRelationalQuery
};
var SQLiteAsyncDatabase = class extends SQLiteDatabase {
  resultKind;
  static [entityKind] = "BaseSQLiteDatabase";
  constructor(resultKind, dialect, session, relations, forbidJsonb) {
    super(resultKind === "sync" ? sqliteSyncBuilders : sqliteAsyncBuilders, resultKind, dialect, session, relations, forbidJsonb);
    this.resultKind = resultKind;
    this._.resultKind = resultKind;
  }
  /** @internal Sync drivers run raw queries right away */
  wrapRaw(prepared, sequel, builtQuery, method) {
    return this.resultKind === "async" ? super.wrapRaw(prepared, sequel, builtQuery, method) : prepared[method]();
  }
  transaction(transaction, config) {
    return this.session.transaction(transaction, config);
  }
};

// node_modules/drizzle-orm/runtime/async.js
var isThenable = (value) => value !== null && typeof value === "object" && typeof value.then === "function";
var asyncQueryRuntime = {
  suspend(body) {
    try {
      return body();
    } catch (e) {
      return Promise.reject(e);
    }
  },
  chain: (first, next) => isThenable(first) ? first.then(next) : next(first),
  detach: (work) => {
    work();
  },
  attempt(run2, onError) {
    let query;
    try {
      query = run2();
    } catch (e) {
      return Promise.reject(onError(e));
    }
    return query.then(void 0, (e) => {
      throw onError(e);
    });
  },
  queryError: (query, params, cause) => new DrizzleQueryError(query, params, cause)
};
var tracedAsyncQueryRuntime = {
  ...asyncQueryRuntime,
  span: hasTelemetry ? tracedSpan : void 0
};

// node_modules/drizzle-orm/up-migrations/utils.js
var GET_VERSION_FOR = {
  mysql: (columns2) => {
    if (columns2.includes("name")) return 1;
    return 0;
  },
  pg: (columns2) => {
    if (columns2.includes("name")) return 1;
    return 0;
  },
  effect: (columns2) => {
    if (columns2.includes("name")) return 1;
    return 0;
  },
  mssql: (columns2) => {
    if (columns2.includes("name")) return 1;
    return 0;
  },
  cockroach: (columns2) => {
    if (columns2.includes("name")) return 1;
    return 0;
  },
  singlestore: (columns2) => {
    if (columns2.includes("name")) return 1;
    return 0;
  },
  sqlite: (columns2) => {
    if (columns2.includes("name")) return 1;
    return 0;
  }
};

// node_modules/drizzle-orm/migrator.utils.js
function formatToMillis(dateStr) {
  const year = parseInt(dateStr.slice(0, 4), 10);
  const month = parseInt(dateStr.slice(4, 6), 10) - 1;
  const day = parseInt(dateStr.slice(6, 8), 10);
  const hour = parseInt(dateStr.slice(8, 10), 10);
  const minute = parseInt(dateStr.slice(10, 12), 10);
  const second = parseInt(dateStr.slice(12, 14), 10);
  return Date.UTC(year, month, day, hour, minute, second);
}
function getMigrationsToRun(params) {
  const { localMigrations, dbMigrations } = params;
  const dbNamesSet = new Set(dbMigrations.map((m) => m.name).filter((n) => n !== null));
  return localMigrations.filter((lm) => !lm.name || !dbNamesSet.has(lm.name));
}

// node_modules/drizzle-orm/up-migrations/sqlite-program.js
function* upToV1(migrationsTable, runner, localMigrations) {
  const table = sql`${sql.identifier(migrationsTable)}`;
  const dbRows = yield* perform(runner.objects(sql`SELECT id, hash, created_at FROM ${table} ORDER BY id ASC`, [
    "id",
    "hash",
    "created_at"
  ]));
  localMigrations.sort((a, b) => a.folderMillis !== b.folderMillis ? a.folderMillis - b.folderMillis : (a.name ?? "").localeCompare(b.name ?? ""));
  const byMillis = /* @__PURE__ */ new Map();
  const byHash = /* @__PURE__ */ new Map();
  for (const lm of localMigrations) {
    if (!byMillis.has(lm.folderMillis)) byMillis.set(lm.folderMillis, []);
    byMillis.get(lm.folderMillis).push(lm);
    byHash.set(lm.hash, lm);
  }
  const toApply = [];
  let unmatched = [];
  for (const dbRow of dbRows) {
    const stringified = String(dbRow.created_at);
    const millis = Number(stringified.substring(0, stringified.length - 3) + "000");
    const candidates = byMillis.get(millis);
    let matched;
    let matchedBy = null;
    if (candidates && candidates.length === 1) {
      matched = candidates[0];
      matchedBy = "millis";
    } else if (candidates && candidates.length > 1) {
      matched = candidates.find((c) => c.hash && dbRow.hash && c.hash === dbRow.hash);
      if (matched) matchedBy = "hash";
    } else {
      matched = byHash.get(dbRow.hash);
      if (matched) matchedBy = "hash";
    }
    if (matched) toApply.push({
      id: dbRow.id,
      name: matched.name,
      hash: dbRow.hash,
      created_at: stringified,
      matchedBy: dbRow.id ? "id" : matchedBy
    });
    else unmatched.push(dbRow);
  }
  if (unmatched.length > 0) throw Error(`While upgrading your database migrations table we found ${unmatched.length} (${unmatched.map((it) => `[id: ${it.id}, created_at: ${it.created_at}]`).join(", ")}) migrations in the database that do not match any local migration. This means that some migrations were applied to the database but are missing from the local environment`);
  const statements = [sql`ALTER TABLE ${table} ADD COLUMN ${sql.identifier("name")} text`, sql`ALTER TABLE ${table} ADD COLUMN ${sql.identifier("applied_at")} TEXT`];
  for (const backfillEntry of toApply) {
    const updateQuery = sql`UPDATE ${table} SET ${sql.identifier("name")} = ${backfillEntry.name}, ${sql.identifier("applied_at")} = NULL WHERE`;
    if (backfillEntry.id) updateQuery.append(sql` ${sql.identifier("id")} = ${backfillEntry.id}`);
    else if (backfillEntry.matchedBy === "millis") updateQuery.append(sql` ${sql.identifier("created_at")} = ${backfillEntry.created_at}`);
    else updateQuery.append(sql` ${sql.identifier("hash")} = ${backfillEntry.hash}`);
    statements.push(updateQuery);
  }
  yield* perform(runner.atomically(statements));
}
function* upgradeIfNeeded(migrationsTable, runner, localMigrations) {
  if ((yield* perform(runner.objects(sql`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ${migrationsTable}`, ["1"]))).length === 0) return { newDb: true };
  const rows = yield* perform(runner.objects(sql`SELECT name as column_name FROM pragma_table_info(${migrationsTable})`, ["column_name"]));
  if (GET_VERSION_FOR.sqlite(rows.map((r) => r.column_name)) < 1) yield* upToV1(migrationsTable, runner, localMigrations);
  return { newDb: false };
}
function* migrate(migrations, runner, config) {
  const migrationsTable = typeof config === "object" ? config.migrationsTable ?? "__drizzle_migrations" : "__drizzle_migrations";
  const table = sql.identifier(migrationsTable);
  const record = (migration) => sql`insert into ${table} ("hash", "created_at", "name", "applied_at") values(${migration.hash}, ${migration.folderMillis}, ${migration.name}, ${(/* @__PURE__ */ new Date()).toISOString()})`;
  const { newDb } = yield* upgradeIfNeeded(migrationsTable, runner, migrations);
  if (newDb) yield* perform(runner.execute(sql`
				CREATE TABLE IF NOT EXISTS ${table} (
					id INTEGER PRIMARY KEY,
					hash text NOT NULL,
					created_at numeric,
					name text,
					applied_at TEXT
				)
			`));
  const dbMigrations = yield* perform(runner.objects(sql`SELECT id, hash, created_at, name FROM ${table}`, [
    "id",
    "hash",
    "created_at",
    "name"
  ]));
  if (typeof config === "object" && config.init) {
    if (dbMigrations.length) return { exitCode: "databaseMigrations" };
    if (migrations.length > 1) return { exitCode: "localMigrations" };
    const [migration] = migrations;
    if (!migration) return;
    yield* perform(runner.atomically([record(migration)]));
    return;
  }
  const statements = [];
  for (const migration of getMigrationsToRun({
    localMigrations: migrations,
    dbMigrations
  })) {
    for (const statement of migration.sql) statements.push(sql.raw(statement));
    statements.push(record(migration));
  }
  if (statements.length) yield* perform(runner.atomically(statements));
}

// node_modules/drizzle-orm/up-migrations/sqlite.js
function sqliteSyncMigrationRunner(session, atomically) {
  return {
    execute: (query) => session.run(query),
    objects: (query) => session.objects(query),
    atomically: atomically ?? ((statements) => {
      session.run(sql`BEGIN`);
      try {
        for (const statement of statements) session.run(statement);
        session.run(sql`COMMIT`);
      } catch (e) {
        try {
          session.run(sql`ROLLBACK`);
        } catch {
        }
        throw e;
      }
    })
  };
}

// node_modules/drizzle-orm/runtime/sync.js
var syncQueryRuntime = {
  suspend: (body) => body(),
  chain: (first, next) => next(first),
  detach: (work) => work(),
  attempt(run2, onError) {
    try {
      return run2();
    } catch (e) {
      throw onError(e);
    }
  },
  queryError: (query, params, cause) => new DrizzleQueryError(query, params, cause)
};
var runSyncProgram = (body) => runProgram(syncQueryRuntime, body);

// node_modules/drizzle-orm/sqlite-core/async/session.js
var ExecuteResultSync = class extends QueryPromise {
  resultCb;
  static [entityKind] = "ExecuteResultSync";
  constructor(resultCb) {
    super();
    this.resultCb = resultCb;
  }
  async execute() {
    return this.resultCb();
  }
  sync() {
    return this.resultCb();
  }
};
var SQLiteAsyncPreparedQuery = class extends SQLitePreparedQuery {
  resultKind;
  static [entityKind] = "SQLiteAsyncPreparedQuery";
  /** @internal Sync drivers' queries run as plain values, async drivers' as Promises */
  get runtime() {
    return this.resultKind === "sync" ? syncQueryRuntime : asyncQueryRuntime;
  }
  constructor(resultKind, executeMethod = "all", executors, query, mapper, mode, logger, paramsInErrors) {
    super(executeMethod, executors, query, mapper, mode, logger, paramsInErrors);
    this.resultKind = resultKind;
  }
  execute(placeholderValues) {
    if (this.resultKind === "async") return this[this.executeMethod](placeholderValues);
    return new ExecuteResultSync(() => this[this.executeMethod](placeholderValues));
  }
};
var SQLiteAsyncSession = class extends SQLiteSession {
  resultKind;
  static [entityKind] = "SQLiteAsyncSession";
  /** @internal Sync drivers' queries run as plain values, async drivers' as Promises */
  get runtime() {
    return this.resultKind === "sync" ? syncQueryRuntime : asyncQueryRuntime;
  }
  constructor(dialect, resultKind) {
    super(dialect);
    this.resultKind = resultKind;
  }
};
var SQLiteAsyncTransaction = class extends SQLiteAsyncDatabase {
  nestedIndex;
  static [entityKind] = "SQLiteAsyncTransaction";
  constructor(resultType, dialect, session, relations, nestedIndex = 0, forbidJsonb) {
    super(resultType, dialect, session, relations, forbidJsonb);
    this.nestedIndex = nestedIndex;
  }
  rollback() {
    throw new TransactionRollbackError();
  }
};
function migrateSync(migrations, session, config) {
  return runSyncProgram(() => migrate(migrations, sqliteSyncMigrationRunner(session), config));
}

// src/server/db/schema.ts
var project = sqliteTable("project", {
  id: text("id").primaryKey(),
  displayName: text("display_name").notNull(),
  createdAt: integer("created_at").notNull()
});
var projectLocation = sqliteTable("project_location", {
  pathKey: text("path_key").primaryKey(),
  path: text("path").notNull(),
  projectId: text("project_id").notNull(),
  isPrimary: integer("is_primary", { mode: "boolean" }).notNull()
});
var item = sqliteTable("item", {
  id: text("id").primaryKey(),
  requestId: text("request_id").notNull().unique(),
  locationKey: text("location_key").notNull(),
  sessionId: text("session_id").notNull(),
  kind: text("kind", { enum: ["question", "discussion", "report", "explain"] }).notNull(),
  title: text("title").notNull(),
  entryCount: integer("entry_count").notNull(),
  payload: text("payload").notNull(),
  viewHtml: text("view_html").notNull(),
  createdAt: integer("created_at").notNull(),
  seenAt: integer("seen_at"),
  trashedAt: integer("trashed_at"),
  wasTrashed: integer("was_trashed", { mode: "boolean" }).notNull().default(false)
}, (table) => [index("item_session").on(table.sessionId)]);
var answer = sqliteTable("answer", {
  itemId: text("item_id").primaryKey(),
  source: text("source", { enum: ["screen", "chat"] }).notNull(),
  body: text("body").notNull(),
  answeredAt: integer("answered_at").notNull(),
  delivery: text("delivery", { enum: ["pending", "claimed", "delivered"] }).notNull(),
  claimedAt: integer("claimed_at")
});
var webSession = sqliteTable("web_session", {
  tokenHash: text("token_hash").primaryKey(),
  createdAt: integer("created_at").notNull(),
  lastUsedAt: integer("last_used_at").notNull()
});

// src/server/auth.ts
var SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1e3;
var allowedHosts = (port) => [`127.0.0.1:${port}`, `localhost:${port}`];
function checkOrigin(origin, host) {
  if (origin !== `http://${host}`) throw new AppError("unauthorized", "\u9001\u308A\u5143\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093");
}
function localAuth(app) {
  return async (c, next) => {
    const given = c.req.header("authorization")?.replace(/^Bearer /, "") ?? "";
    if (!sameToken(given, app.localToken)) throw new AppError("unauthorized", "\u5408\u8A00\u8449\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093");
    await next();
  };
}
function webAuth(app) {
  return async (c, next) => {
    const token = c.req.header("x-cockpit-token") ?? "";
    const hash = hashToken(token);
    const now = app.now();
    app.db.delete(webSession).where(lt(webSession.lastUsedAt, now - SESSION_TTL_MS)).run();
    const row = token ? app.db.select().from(webSession).where(eq(webSession.tokenHash, hash)).get() : void 0;
    if (!row) throw new AppError("unauthorized", "\u753B\u9762\u3092\u958B\u304D\u76F4\u3057\u3066\u304F\u3060\u3055\u3044");
    if (c.req.method !== "GET") checkOrigin(c.req.header("origin"), c.req.header("host") ?? "");
    if (now - row.lastUsedAt > 6e4) {
      app.db.update(webSession).set({ lastUsedAt: now }).where(eq(webSession.tokenHash, hash)).run();
    }
    await next();
  };
}

// node_modules/hono/dist/utils/stream.js
var callListener = (listener) => {
  try {
    Promise.resolve(listener()).catch(() => {
    });
  } catch {
  }
};
var StreamingApi = class {
  writer;
  encoder;
  writable;
  abortSubscribers = [];
  responseReadable;
  aborted = false;
  closed = false;
  constructor(writable, _readable) {
    this.writable = writable;
    this.writer = writable.getWriter();
    this.encoder = new TextEncoder();
    const reader = _readable.getReader();
    this.abortSubscribers.push(async () => {
      await reader.cancel();
    });
    this.responseReadable = new ReadableStream({
      async pull(controller) {
        const { done, value } = await reader.read();
        done ? controller.close() : controller.enqueue(value);
      },
      cancel: () => {
        if (!this.closed) this.abort();
      }
    });
  }
  async write(input) {
    try {
      if (typeof input === "string") input = this.encoder.encode(input);
      await this.writer.write(input);
    } catch {
    }
    return this;
  }
  async writeln(input) {
    await this.write(input + "\n");
    return this;
  }
  sleep(ms) {
    return new Promise((res) => setTimeout(res, ms));
  }
  async close() {
    this.closed = true;
    try {
      await this.writer.close();
    } catch {
    }
  }
  async pipe(body) {
    this.writer.releaseLock();
    try {
      await body.pipeTo(this.writable, {
        preventClose: true,
        preventAbort: true
      });
    } finally {
      this.writer = this.writable.getWriter();
    }
  }
  onAbort(listener) {
    if (this.aborted) callListener(listener);
    else this.abortSubscribers.push(listener);
  }
  abort() {
    if (!this.aborted) {
      this.aborted = true;
      this.abortSubscribers.forEach(callListener);
    }
  }
};

// node_modules/hono/dist/helper/streaming/utils.js
var isOldBunVersion = () => {
  const version = typeof Bun !== "undefined" ? Bun.version : void 0;
  if (version === void 0) return false;
  const result = version.startsWith("1.1") || version.startsWith("1.0") || version.startsWith("0.");
  isOldBunVersion = () => result;
  return result;
};

// node_modules/hono/dist/helper/streaming/sse.js
var SSEStreamingApi = class extends StreamingApi {
  constructor(writable, readable) {
    super(writable, readable);
  }
  async writeSSE(message) {
    const dataLines = (await resolveCallback(message.data, HtmlEscapedCallbackPhase.Stringify, false, {})).split(/\r\n|\r|\n/).map((line) => {
      return `data: ${line}`;
    }).join("\n");
    for (const key of [
      "event",
      "id",
      "retry"
    ]) {
      const value = message[key];
      if (value && /[\r\n]/.test(String(value))) throw new Error(`${key} must not contain "\\r" or "\\n"`);
    }
    const sseData = [
      message.event && `event: ${message.event}`,
      dataLines,
      message.id !== void 0 && `id: ${message.id}`,
      message.retry !== void 0 && `retry: ${message.retry}`
    ].filter(Boolean).join("\n") + "\n\n";
    await this.write(sseData);
  }
};
var run = async (stream2, cb, onError) => {
  try {
    await cb(stream2);
  } catch (e) {
    if (e instanceof Error && onError) {
      await onError(e, stream2);
      await stream2.writeSSE({
        event: "error",
        data: e.message
      });
    } else console.error(e);
  } finally {
    stream2.close();
  }
};
var contextStash = /* @__PURE__ */ new WeakMap();
var streamSSE = (c, cb, onError) => {
  const { readable, writable } = new TransformStream();
  const stream2 = new SSEStreamingApi(writable, readable);
  if (isOldBunVersion()) c.req.raw.signal.addEventListener("abort", () => {
    if (!stream2.closed) stream2.abort();
  });
  contextStash.set(stream2.responseReadable, c);
  c.header("Transfer-Encoding", "chunked");
  c.header("Content-Type", "text/event-stream");
  c.header("Cache-Control", "no-cache");
  c.header("Connection", "keep-alive");
  run(stream2, cb, onError);
  return c.newResponse(stream2.responseReadable);
};

// src/server/routes/events.ts
function eventRoutes(app) {
  const routes = new Hono3();
  routes.get("/api/events", webAuth(app), (c) => streamSSE(c, async (stream2) => {
    let queue = Promise.resolve();
    const send = (event, data) => {
      queue = queue.then(() => stream2.writeSSE({ event, data: JSON.stringify(data) })).catch(() => void 0);
    };
    const unsubscribe = app.hub.subscribe(send);
    send("hello", { apiVersion: API_VERSION });
    const heartbeat = setInterval(() => {
      queue = queue.then(() => stream2.write(": ping\n\n")).catch(() => void 0);
    }, 3e4);
    await new Promise((resolve2) => stream2.onAbort(resolve2));
    clearInterval(heartbeat);
    unsubscribe();
  }));
  routes.post("/api/shutdown", webAuth(app), (c) => {
    app.shutdown();
    return c.body(null, 202);
  });
  return routes;
}

// src/server/routes/export.ts
import { readdirSync as readdirSync2, writeFileSync as writeFileSync3 } from "node:fs";

// src/server/context.ts
async function readBody(c) {
  let body;
  try {
    body = await c.req.json();
  } catch {
    throw new AppError("invalid_request", "\u672C\u6587\u306F JSON \u306B\u3057\u3066\u304F\u3060\u3055\u3044");
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new AppError("invalid_request", "\u672C\u6587\u306F JSON \u306E\u30AA\u30D6\u30B8\u30A7\u30AF\u30C8\u306B\u3057\u3066\u304F\u3060\u3055\u3044");
  }
  return body;
}
function itemIdsOf(body) {
  const ids = body.itemIds;
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 5e3 || !ids.every((id) => typeof id === "string")) {
    throw new AppError("invalid_request", "itemIds \u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093");
  }
  return ids;
}

// src/shared/delivery-text.ts
function formatDelivery(delivery) {
  const lines = [`cockpit \u306E\u56DE\u7B54(\u9805\u76EE\u306E\u756A\u53F7: ${delivery.itemId}\u3001\u984C\u540D: ${delivery.title})`];
  for (const answer2 of delivery.answers) {
    const entry = delivery.entries.find((candidate) => candidate.id === answer2.questionId);
    lines.push(`\u554F ${answer2.questionId}\u300C${entry?.title ?? ""}\u300D`);
    const selected = answer2.selected.map((id) => `${id}\u300C${entry?.options.find((option) => option.id === id)?.label ?? ""}\u300D`);
    lines.push(`\u9078\u629E: ${selected.join("\u3001") || "\u306A\u3057"}`);
    lines.push(answer2.freeText.trim() === "" ? "\u81EA\u7531\u8A18\u5165: \u306A\u3057" : `\u81EA\u7531\u8A18\u5165:
${answer2.freeText}`);
  }
  return lines.join("\n");
}

// src/server/export/html.ts
var VIEW_CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; form-action 'none'; base-uri 'none'";
var escapeAttr = (value) => value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
function exportHtml(itemId, title, viewHtml, ticket, answers) {
  const entries = ticket.entries.map((entry) => ({ id: entry.id, title: entry.title, options: entry.options ?? [] }));
  const summary = answers ? '<h2>\u56DE\u7B54</h2><pre style="white-space:pre-wrap">' + escapeAttr(formatDelivery({ itemId, title, entries, answers })) + "</pre>" : "";
  const doc = `<meta http-equiv="Content-Security-Policy" content="${VIEW_CSP}"><style>fieldset,textarea,input,button{pointer-events:none}.save,#send,#close{display:none}iframe{width:100%;height:80vh}figure.exh iframe{height:360px}</style>${viewHtml}`;
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${VIEW_CSP}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeAttr(title)}</title>
<style>:root{color-scheme:light dark}body{margin:16px;font-family:"Yu Gothic UI","Meiryo",system-ui,sans-serif}iframe{width:100%;height:85vh;border:1px solid #8884}</style>
</head>
<body>
<h1>${escapeAttr(title)}</h1>
${summary}
<iframe sandbox="allow-same-origin" referrerpolicy="no-referrer" title="${escapeAttr(title)}" srcdoc="${escapeAttr(doc)}"></iframe>
</body>
</html>
`;
}

// src/server/export/safePath.ts
import { lstatSync, realpathSync, statSync } from "node:fs";
import { isAbsolute, join as join2, relative, sep } from "node:path";
function realRoot(root) {
  try {
    const real2 = realpathSync(root);
    if (statSync(real2).isDirectory()) return real2;
  } catch {
  }
  throw new AppError("folder_missing", "\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u306E\u30D5\u30A9\u30EB\u30C0\u304C\u3042\u308A\u307E\u305B\u3093\u3002\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u306E\u7DE8\u96C6\u3067\u5834\u6240\u3092\u76F4\u3057\u3066\u304F\u3060\u3055\u3044");
}
function isInside(root, target) {
  const rel = relative(root, target);
  return rel === "" || rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}
function safeFolder(root, path) {
  const base = realRoot(root);
  if (isAbsolute(path) || /^[A-Za-z]:/.test(path) || path.split(/[\\/]/).includes("..")) {
    throw new AppError("outside_project", "\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u306E\u30D5\u30A9\u30EB\u30C0\u306E\u5916\u306F\u6307\u5B9A\u3067\u304D\u307E\u305B\u3093");
  }
  let folder;
  try {
    folder = realpathSync(join2(base, path));
  } catch {
    throw new AppError("folder_missing", "\u6307\u5B9A\u306E\u30D5\u30A9\u30EB\u30C0\u304C\u3042\u308A\u307E\u305B\u3093");
  }
  if (!isInside(base, folder)) throw new AppError("outside_project", "\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u306E\u30D5\u30A9\u30EB\u30C0\u306E\u5916\u306F\u6307\u5B9A\u3067\u304D\u307E\u305B\u3093");
  if (!statSync(folder).isDirectory()) throw new AppError("folder_missing", "\u6307\u5B9A\u306F\u30D5\u30A9\u30EB\u30C0\u3067\u306F\u3042\u308A\u307E\u305B\u3093");
  return { root: base, folder };
}
function safeFile(root, path, fileName, overwrite) {
  if (!/^[^\\/:*?"<>|]+\.html$/.test(fileName) || fileName.length > 150) {
    throw new AppError("invalid_request", "\u30D5\u30A1\u30A4\u30EB\u306E\u540D\u524D\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093");
  }
  const target = join2(safeFolder(root, path).folder, fileName);
  let exists2 = true;
  try {
    const stat = lstatSync(target);
    if (stat.isSymbolicLink() || !stat.isFile()) {
      throw new AppError("outside_project", "\u30EA\u30F3\u30AF\u3084\u30D5\u30A9\u30EB\u30C0\u306B\u306F\u66F8\u304D\u8FBC\u3081\u307E\u305B\u3093");
    }
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    exists2 = false;
  }
  if (exists2 && !overwrite) throw new AppError("file_exists", "\u540C\u3058\u540D\u524D\u306E\u30D5\u30A1\u30A4\u30EB\u304C\u3042\u308A\u307E\u3059");
  return target;
}

// src/server/store/items.ts
import { randomUUID as randomUUID2 } from "node:crypto";

// src/server/store/projects.ts
import { randomUUID } from "node:crypto";
var folderName = (path) => path.replace(/[\\/]+$/, "").split(/[\\/]/).pop() || path;
function ensureProject(db, path, now) {
  const key = pathKey(path);
  const known = db.select().from(projectLocation).where(eq(projectLocation.pathKey, key)).get();
  if (known) return { projectId: known.projectId, key };
  const id = randomUUID();
  db.insert(project).values({ id, displayName: folderName(path).slice(0, 100), createdAt: now }).run();
  db.insert(projectLocation).values({ pathKey: key, path, projectId: id, isPrimary: true }).run();
  return { projectId: id, key };
}
function listProjects(db) {
  const locations = db.select().from(projectLocation).all();
  return db.select().from(project).all().map((row) => {
    const own = locations.filter((location) => location.projectId === row.id);
    return {
      id: row.id,
      displayName: row.displayName,
      location: own.find((location) => location.isPrimary)?.path ?? "",
      otherLocations: own.filter((location) => !location.isPrimary).map((location) => location.path)
    };
  });
}
function getProject(db, projectId) {
  const found = listProjects(db).find((row) => row.id === projectId);
  if (!found) throw new AppError("not_found", "\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u304C\u3042\u308A\u307E\u305B\u3093");
  return found;
}
function updateProject(db, projectId, change) {
  db.transaction((tx) => {
    if (!tx.select().from(project).where(eq(project.id, projectId)).get()) {
      throw new AppError("not_found", "\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u304C\u3042\u308A\u307E\u305B\u3093");
    }
    if (change.location !== void 0) {
      const key = pathKey(change.location);
      const known = tx.select().from(projectLocation).where(eq(projectLocation.pathKey, key)).get();
      if (known && known.projectId !== projectId) {
        throw new AppError("location_in_use", "\u305D\u306E\u5834\u6240\u306F\u5225\u306E\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u306E\u3082\u306E\u3067\u3059\u3002\u7D71\u5408\u3057\u3066\u304F\u3060\u3055\u3044");
      }
      tx.update(projectLocation).set({ isPrimary: false }).where(eq(projectLocation.projectId, projectId)).run();
      if (known) {
        tx.update(projectLocation).set({ isPrimary: true, path: change.location }).where(eq(projectLocation.pathKey, key)).run();
      } else {
        tx.insert(projectLocation).values({ pathKey: key, path: change.location, projectId, isPrimary: true }).run();
      }
    }
    if (change.displayName !== void 0) {
      tx.update(project).set({ displayName: change.displayName }).where(eq(project.id, projectId)).run();
    }
  });
  return getProject(db, projectId);
}
function mergeProject(db, fromId, intoId) {
  if (fromId === intoId) throw new AppError("invalid_request", "\u540C\u3058\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u306B\u306F\u7D71\u5408\u3067\u304D\u307E\u305B\u3093");
  db.transaction((tx) => {
    for (const id of [fromId, intoId]) {
      if (!tx.select().from(project).where(eq(project.id, id)).get()) {
        throw new AppError("not_found", "\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u304C\u3042\u308A\u307E\u305B\u3093");
      }
    }
    tx.update(projectLocation).set({ projectId: intoId, isPrimary: false }).where(eq(projectLocation.projectId, fromId)).run();
    tx.delete(project).where(eq(project.id, fromId)).run();
  });
}

// src/server/store/items.ts
function addItem(db, input, now) {
  return db.transaction((tx) => {
    const same = tx.select({ id: item.id }).from(item).where(eq(item.requestId, input.requestId)).get();
    if (same) return { itemId: same.id, created: false };
    const { key } = ensureProject(tx, input.projectDir, now);
    const id = randomUUID2();
    tx.insert(item).values({
      id,
      requestId: input.requestId,
      locationKey: key,
      sessionId: input.sessionId ?? `unbound:${id}`,
      kind: input.ticket.kind,
      title: input.ticket.entries[0]?.title ?? "",
      entryCount: input.ticket.entries.length,
      payload: JSON.stringify(input.ticket),
      viewHtml: input.viewHtml,
      createdAt: now
    }).run();
    return { itemId: id, created: true };
  });
}
function getRow(db, itemId) {
  const row = db.select().from(item).where(eq(item.id, itemId)).get();
  if (!row) throw new AppError("not_found", "\u9805\u76EE\u304C\u3042\u308A\u307E\u305B\u3093");
  return row;
}
var columns = {
  id: item.id,
  projectId: projectLocation.projectId,
  kind: item.kind,
  title: item.title,
  entryCount: item.entryCount,
  createdAt: item.createdAt,
  seenAt: item.seenAt,
  trashedAt: item.trashedAt,
  answeredAt: answer.answeredAt,
  answeredBy: answer.source
};
function toSummary(row) {
  const summary = {
    id: row.id,
    projectId: row.projectId,
    kind: row.kind,
    title: row.title,
    entryCount: row.entryCount,
    createdAt: row.createdAt,
    answered: row.answeredAt !== null,
    seen: row.seenAt !== null
  };
  if (row.trashedAt !== null) summary.trashedAt = row.trashedAt;
  if (row.answeredAt !== null) summary.answeredAt = row.answeredAt;
  if (row.answeredBy !== null) summary.answeredBy = row.answeredBy;
  return summary;
}
var summaryQuery = (db) => db.select(columns).from(item).innerJoin(projectLocation, eq(item.locationKey, projectLocation.pathKey)).leftJoin(answer, eq(item.id, answer.itemId));
function listItems(db, trashed) {
  return summaryQuery(db).where(trashed ? isNotNull(item.trashedAt) : isNull(item.trashedAt)).orderBy(desc(item.createdAt)).all().map(toSummary);
}
function getItem(db, itemId) {
  const found = summaryQuery(db).where(eq(item.id, itemId)).get();
  if (!found) throw new AppError("not_found", "\u9805\u76EE\u304C\u3042\u308A\u307E\u305B\u3093");
  const detail = { ...toSummary(found), viewHtml: getRow(db, itemId).viewHtml };
  const given = db.select().from(answer).where(eq(answer.itemId, itemId)).get();
  if (given && given.body !== "") detail.answers = JSON.parse(given.body);
  return detail;
}
function markSeen(db, itemId, now) {
  getRow(db, itemId);
  db.update(item).set({ seenAt: now }).where(and(eq(item.id, itemId), isNull(item.seenAt))).run();
}
function bindSession(db, sessionId, itemId) {
  getRow(db, itemId);
  db.update(item).set({ sessionId }).where(eq(item.id, itemId)).run();
}
function waitingCount(db, sessionId) {
  return db.select({ id: item.id }).from(item).leftJoin(answer, eq(item.id, answer.itemId)).where(and(
    eq(item.sessionId, sessionId),
    eq(item.wasTrashed, false),
    inArray(item.kind, ["question", "discussion"].filter((kind) => awaitsAnswer(kind))),
    isNull(answer.itemId)
  )).all().length;
}

// src/server/routes/export.ts
function exportRoutes(app) {
  const routes = new Hono3();
  routes.get("/api/projects/:projectId/folders", webAuth(app), (c) => {
    const path = c.req.query("path") ?? "";
    const { root, folder } = safeFolder(getProject(app.db, c.req.param("projectId")).location, path);
    const folders = readdirSync2(folder, { withFileTypes: true }).filter((entry) => entry.isDirectory() && entry.name !== ".git" && entry.name !== "node_modules").map((entry) => entry.name).sort();
    return c.json({ root, path, folders });
  });
  routes.post("/api/items/:itemId/export", webAuth(app), async (c) => {
    const itemId = c.req.param("itemId");
    const { path, fileName, overwrite } = await readBody(c);
    if (typeof path !== "string" || typeof fileName !== "string") {
      throw new AppError("invalid_request", "\u5834\u6240\u3068\u540D\u524D\u3092\u6307\u5B9A\u3057\u3066\u304F\u3060\u3055\u3044");
    }
    const detail = getItem(app.db, itemId);
    const root = getProject(app.db, detail.projectId).location;
    const target = safeFile(root, path, fileName, overwrite === true);
    const ticket = JSON.parse(getRow(app.db, itemId).payload);
    const html = exportHtml(itemId, detail.title, detail.viewHtml, ticket, detail.answers);
    try {
      writeFileSync3(target, html, { encoding: "utf8", flag: overwrite === true ? "w" : "wx" });
    } catch (error) {
      const code = error.code;
      if (code === "EEXIST") throw new AppError("file_exists", "\u540C\u3058\u540D\u524D\u306E\u30D5\u30A1\u30A4\u30EB\u304C\u3042\u308A\u307E\u3059");
      throw new AppError("internal", `\u30D5\u30A1\u30A4\u30EB\u306B\u66F8\u3051\u307E\u305B\u3093\u3067\u3057\u305F(${code ?? "\u4E0D\u660E"})`);
    }
    return c.body(null, 201);
  });
  return routes;
}

// node_modules/hono/dist/middleware/body-limit/index.js
var ERROR_MESSAGE = "Payload Too Large";
var bodyLimit = (options) => {
  const onError = options.onError || (() => {
    const res = new Response(ERROR_MESSAGE, { status: 413 });
    throw new HTTPException(413, { res });
  });
  const maxSize = options.maxSize;
  return async function bodyLimit2(c, next) {
    if (!c.req.raw.body) return next();
    const hasTransferEncoding = c.req.raw.headers.has("transfer-encoding");
    if (c.req.raw.headers.has("content-length") && !hasTransferEncoding) return parseInt(c.req.raw.headers.get("content-length") || "0", 10) > maxSize ? onError(c) : next();
    let size = 0;
    let buffer = /* @__PURE__ */ new Uint8Array(0);
    const rawReader = c.req.raw.body.getReader();
    for (; ; ) {
      const { done, value } = await rawReader.read();
      if (done) break;
      const offset = size;
      size += value.length;
      if (size > maxSize) return onError(c);
      if (size > buffer.length) {
        const grown = new Uint8Array(Math.min(maxSize, Math.max(size, buffer.length * 2)));
        grown.set(buffer.subarray(0, offset));
        buffer = grown;
      }
      buffer.set(value, offset);
    }
    c.req.raw = new Request(c.req.raw, { body: buffer.subarray(0, size) });
    return next();
  };
};

// src/shared/validate.ts
var ID = /^[A-Za-z0-9-]+$/;
var KINDS = ["question", "discussion", "report", "explain"];
var isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
var isText = (value, max) => typeof value === "string" && value.length >= 1 && value.length <= max;
var onlyKeys = (value, keys) => Object.keys(value).every((key) => keys.includes(key));
function fail(message) {
  throw new AppError("invalid_request", message);
}
function parseTicket(value) {
  if (!isObject(value) || !onlyKeys(value, ["version", "kind", "entries"])) fail("\u7968\u306E\u5F62\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093");
  if (value.version !== 1) fail("\u5BFE\u5FDC\u3057\u3066\u3044\u306A\u3044\u7968\u306E\u7248\u3067\u3059");
  if (typeof value.kind !== "string" || !KINDS.includes(value.kind)) fail("\u7968\u306E\u7A2E\u985E\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093");
  const entries = value.entries;
  if (!Array.isArray(entries) || entries.length < 1 || entries.length > 4) fail("\u7968\u306E\u554F\u306F 1\u301C4 \u4EF6\u3067\u3059");
  const ids = /* @__PURE__ */ new Set();
  for (const entry of entries) {
    if (!isObject(entry) || !onlyKeys(entry, ["id", "title", "options", "multiple"])) fail("\u554F\u306E\u5F62\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093");
    if (typeof entry.id !== "string" || !ID.test(entry.id) || ids.has(entry.id)) fail("\u554F\u306E\u756A\u53F7\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093");
    ids.add(entry.id);
    if (!isText(entry.title, 200)) fail("\u554F\u306E\u984C\u540D\u306F 1\u301C200 \u6587\u5B57\u3067\u3059");
    if (entry.multiple !== void 0 && typeof entry.multiple !== "boolean") fail("multiple \u306F\u771F\u507D\u5024\u3067\u3059");
    if (entry.options !== void 0) {
      if (!Array.isArray(entry.options)) fail("\u9078\u629E\u80A2\u306E\u5F62\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093");
      const optionIds = /* @__PURE__ */ new Set();
      for (const option of entry.options) {
        if (!isObject(option) || !onlyKeys(option, ["id", "label"])) fail("\u9078\u629E\u80A2\u306E\u5F62\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093");
        if (typeof option.id !== "string" || !ID.test(option.id) || optionIds.has(option.id)) fail("\u9078\u629E\u80A2\u306E\u756A\u53F7\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093");
        optionIds.add(option.id);
        if (!isText(option.label, 200)) fail("\u9078\u629E\u80A2\u306E\u540D\u524D\u306F 1\u301C200 \u6587\u5B57\u3067\u3059");
      }
    }
  }
  return value;
}
function parseAnswers(value, ticket) {
  if (!Array.isArray(value) || value.length !== ticket.entries.length) fail("\u3059\u3079\u3066\u306E\u554F\u306B\u56DE\u7B54\u3057\u3066\u304F\u3060\u3055\u3044");
  const byId = new Map(ticket.entries.map((entry) => [entry.id, entry]));
  const answers = [];
  for (const answer2 of value) {
    if (!isObject(answer2) || typeof answer2.questionId !== "string" || typeof answer2.freeText !== "string" || !Array.isArray(answer2.selected)) {
      fail("\u56DE\u7B54\u306E\u5F62\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093");
    }
    const entry = byId.get(answer2.questionId);
    if (!entry) fail("\u7968\u306B\u306A\u3044\u554F\u3001\u307E\u305F\u306F\u540C\u3058\u554F\u3078\u306E 2 \u4EF6\u76EE\u306E\u56DE\u7B54\u304C\u3042\u308A\u307E\u3059");
    byId.delete(answer2.questionId);
    const known = new Set((entry.options ?? []).map((option) => option.id));
    const selected = answer2.selected;
    if (!selected.every((id) => typeof id === "string" && known.has(id))) fail("\u7968\u306B\u306A\u3044\u9078\u629E\u80A2\u304C\u3042\u308A\u307E\u3059");
    if (new Set(selected).size !== selected.length) fail("\u540C\u3058\u9078\u629E\u80A2\u304C\u91CD\u8907\u3057\u3066\u3044\u307E\u3059");
    if (!entry.multiple && selected.length > 1) fail("1 \u3064\u3060\u3051\u9078\u3076\u554F\u3067\u3059");
    const blank = answer2.freeText.trim() === "";
    if (ticket.kind === "discussion" ? blank : blank && selected.length === 0) fail("\u56DE\u7B54\u304C\u7A7A\u306E\u554F\u304C\u3042\u308A\u307E\u3059");
    answers.push({ questionId: answer2.questionId, selected, freeText: answer2.freeText });
  }
  return answers;
}

// src/server/store/answers.ts
var CLAIM_TIMEOUT_MS = 6e4;
function saveAnswer(db, itemId, value, now) {
  db.transaction((tx) => {
    const row = getRow(tx, itemId);
    if (!awaitsAnswer(row.kind)) throw new AppError("invalid_request", "\u3053\u306E\u9805\u76EE\u306F\u56DE\u7B54\u3092\u53D7\u3051\u4ED8\u3051\u307E\u305B\u3093");
    if (tx.select().from(answer).where(eq(answer.itemId, itemId)).get()) {
      throw new AppError("already_answered", "\u56DE\u7B54\u6E08\u307F\u3067\u3059");
    }
    const answers = parseAnswers(value, JSON.parse(row.payload));
    tx.insert(answer).values({
      itemId,
      source: "screen",
      body: JSON.stringify(answers),
      answeredAt: now,
      delivery: "pending"
    }).run();
  });
}
function answerInChat(db, itemId, now) {
  const row = getRow(db, itemId);
  if (!awaitsAnswer(row.kind)) throw new AppError("invalid_request", "\u3053\u306E\u9805\u76EE\u306F\u56DE\u7B54\u3092\u53D7\u3051\u4ED8\u3051\u307E\u305B\u3093");
  db.insert(answer).values({ itemId, source: "chat", body: "", answeredAt: now, delivery: "delivered" }).onConflictDoNothing().run();
}
function claim(db, sessionId, includeRestored, now) {
  return db.transaction((tx) => {
    const rows = tx.select({
      itemId: item.id,
      title: item.title,
      payload: item.payload,
      body: answer.body,
      wasTrashed: item.wasTrashed
    }).from(answer).innerJoin(item, eq(answer.itemId, item.id)).where(and(
      eq(item.sessionId, sessionId),
      or(
        eq(answer.delivery, "pending"),
        and(eq(answer.delivery, "claimed"), lt(answer.claimedAt, now - CLAIM_TIMEOUT_MS))
      )
    )).all().filter((row) => includeRestored || !row.wasTrashed);
    if (rows.length === 0) return [];
    tx.update(answer).set({ delivery: "claimed", claimedAt: now }).where(inArray(answer.itemId, rows.map((row) => row.itemId))).run();
    return rows.map((row) => ({
      itemId: row.itemId,
      title: row.title,
      entries: JSON.parse(row.payload).entries.map((entry) => ({
        id: entry.id,
        title: entry.title,
        options: entry.options ?? []
      })),
      answers: JSON.parse(row.body)
    }));
  });
}
function ack(db, sessionId, itemIds) {
  const own = db.select({ id: item.id }).from(item).where(and(eq(item.sessionId, sessionId), inArray(item.id, itemIds))).all().map((row) => row.id);
  if (own.length === 0) return;
  db.update(answer).set({ delivery: "delivered" }).where(and(inArray(answer.itemId, own), eq(answer.delivery, "claimed"))).run();
}

// src/server/store/trash.ts
import { rmSync as rmSync2 } from "node:fs";
import { join as join3 } from "node:path";
function moveToTrash(db, itemIds, now) {
  db.update(item).set({ trashedAt: now, wasTrashed: true }).where(and(inArray(item.id, itemIds), isNull(item.trashedAt))).run();
}
function restore(db, itemIds) {
  db.update(item).set({ trashedAt: null }).where(inArray(item.id, itemIds)).run();
}
function deleteForever(db, itemId) {
  db.transaction((tx) => {
    const row = getRow(tx, itemId);
    if (row.trashedAt === null) throw new AppError("not_in_trash", "\u30B4\u30DF\u7BB1\u306B\u306A\u3044\u9805\u76EE\u306F\u6D88\u305B\u307E\u305B\u3093");
    tx.delete(answer).where(eq(answer.itemId, itemId)).run();
    tx.delete(item).where(eq(item.id, itemId)).run();
  });
  rmSync2(join3(deliveryDir(), `${itemId}.txt`), { force: true });
}

// src/server/routes/items.ts
var tooLarge = () => {
  throw new AppError("too_large", "\u5927\u304D\u3059\u304E\u307E\u3059(\u753B\u9762\u306F 10 MiB \u307E\u3067)");
};
function itemRoutes(app) {
  const routes = new Hono3();
  routes.post("/api/items", localAuth(app), bodyLimit({ maxSize: MAX_VIEW_BYTES * 2, onError: tooLarge }), async (c) => {
    const body = await readBody(c);
    const { requestId, projectDir, sessionId, viewHtml } = body;
    if (typeof requestId !== "string" || !/^[0-9a-f-]{36}$/i.test(requestId) || typeof projectDir !== "string" || projectDir === "" || typeof viewHtml !== "string" || sessionId !== void 0 && typeof sessionId !== "string") {
      throw new AppError("invalid_request", "\u9001\u4FE1\u306E\u5F62\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093");
    }
    if (Buffer.byteLength(viewHtml) > MAX_VIEW_BYTES) tooLarge();
    const ticket = parseTicket(body.item);
    const { itemId, created } = addItem(app.db, { requestId, projectDir, sessionId, ticket, viewHtml }, app.now());
    if (created) app.hub.publish("item-added", { itemId });
    return c.json({ itemId, viewers: app.hub.viewers }, created ? 201 : 200);
  });
  routes.get("/api/items", webAuth(app), (c) => c.json({ projects: listProjects(app.db), items: listItems(app.db, c.req.query("trashed") === "true") }));
  routes.get("/api/items/:itemId", webAuth(app), (c) => c.json(getItem(app.db, c.req.param("itemId"))));
  routes.delete("/api/items/:itemId", webAuth(app), (c) => {
    const itemId = c.req.param("itemId");
    deleteForever(app.db, itemId);
    app.hub.publish("items-changed", { itemIds: [itemId] });
    return c.body(null, 204);
  });
  routes.post("/api/items/:itemId/seen", webAuth(app), (c) => {
    const itemId = c.req.param("itemId");
    markSeen(app.db, itemId, app.now());
    app.hub.publish("items-changed", { itemIds: [itemId] });
    return c.body(null, 204);
  });
  routes.post("/api/items/:itemId/answer", webAuth(app), bodyLimit({ maxSize: 2 * 1024 * 1024, onError: tooLarge }), async (c) => {
    const itemId = c.req.param("itemId");
    saveAnswer(app.db, itemId, (await readBody(c)).answers, app.now());
    app.hub.publish("items-changed", { itemIds: [itemId] });
    return c.body(null, 201);
  });
  routes.post("/api/items/:itemId/answered-in-chat", localAuth(app), (c) => {
    const itemId = c.req.param("itemId");
    answerInChat(app.db, itemId, app.now());
    app.hub.publish("items-changed", { itemIds: [itemId] });
    return c.body(null, 204);
  });
  return routes;
}

// src/server/routes/projects.ts
function projectRoutes(app) {
  const routes = new Hono3();
  routes.patch("/api/projects/:projectId", webAuth(app), async (c) => {
    const body = await readBody(c);
    const change = {};
    if (body.displayName !== void 0) {
      if (typeof body.displayName !== "string" || body.displayName.trim() === "" || body.displayName.length > 100) {
        throw new AppError("invalid_request", "\u8868\u793A\u540D\u306F 1\u301C100 \u6587\u5B57\u3067\u3059");
      }
      change.displayName = body.displayName;
    }
    if (body.location !== void 0) {
      if (typeof body.location !== "string" || body.location.trim() === "") {
        throw new AppError("invalid_request", "\u5834\u6240\u3092\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044");
      }
      change.location = body.location.trim();
    }
    if (Object.keys(change).length === 0) throw new AppError("invalid_request", "\u5909\u3048\u308B\u5185\u5BB9\u304C\u3042\u308A\u307E\u305B\u3093");
    const updated = updateProject(app.db, c.req.param("projectId"), change);
    app.hub.publish("projects-changed");
    return c.json(updated);
  });
  routes.post("/api/projects/:projectId/merge", webAuth(app), async (c) => {
    const into = (await readBody(c)).intoProjectId;
    if (typeof into !== "string") throw new AppError("invalid_request", "\u7D71\u5408\u5148\u3092\u6307\u5B9A\u3057\u3066\u304F\u3060\u3055\u3044");
    mergeProject(app.db, c.req.param("projectId"), into);
    app.hub.publish("projects-changed");
    return c.body(null, 204);
  });
  return routes;
}

// src/server/routes/session.ts
var CODE_TTL_MS = 6e4;
function sessionRoutes(app) {
  const routes = new Hono3();
  routes.get("/api/hello", (c) => {
    const nonce = c.req.query("nonce") ?? "";
    if (nonce.length < 16 || nonce.length > 100) throw new AppError("invalid_request", "nonce \u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093");
    const session = c.req.query("session");
    const key = session === void 0 ? app.localToken : app.db.select().from(webSession).all().find((row) => hashToken(row.tokenHash) === session)?.tokenHash;
    if (!key) throw new AppError("unauthorized", "\u753B\u9762\u3092\u958B\u304D\u76F4\u3057\u3066\u304F\u3060\u3055\u3044");
    return c.json({ proof: proofOf(key, app.port(), nonce) });
  });
  routes.get("/api/health", localAuth(app), (c) => c.json({ apiVersion: API_VERSION, itemVersions: ITEM_VERSIONS, viewers: app.hub.viewers }));
  routes.post("/api/login-codes", localAuth(app), (c) => {
    for (const [code2, expires] of app.loginCodes) if (expires < app.now()) app.loginCodes.delete(code2);
    const code = randomToken();
    app.loginCodes.set(code, app.now() + CODE_TTL_MS);
    return c.json({ url: `http://127.0.0.1:${app.port()}/#code=${code}` }, 201);
  });
  routes.post("/api/session", async (c) => {
    checkOrigin(c.req.header("origin"), c.req.header("host") ?? "");
    const code = String((await readBody(c)).code ?? "");
    const expires = app.loginCodes.get(code);
    app.loginCodes.delete(code);
    if (expires === void 0 || expires < app.now()) {
      throw new AppError("unauthorized", "\u3053\u306E URL \u306F\u4F7F\u3048\u307E\u305B\u3093\u3002Claude \u306B cockpit \u3092\u958B\u304F\u3088\u3046\u306B\u983C\u3093\u3067\u304F\u3060\u3055\u3044");
    }
    const token = randomToken();
    app.db.insert(webSession).values({ tokenHash: hashToken(token), createdAt: app.now(), lastUsedAt: app.now() }).run();
    return c.json({ token }, 201);
  });
  return routes;
}

// src/server/routes/sessions.ts
import { setTimeout as sleep } from "node:timers/promises";
function sessionDeliveryRoutes(app) {
  const routes = new Hono3();
  routes.put("/api/sessions/:sessionId/items/:itemId", localAuth(app), (c) => {
    bindSession(app.db, c.req.param("sessionId"), c.req.param("itemId"));
    return c.body(null, 204);
  });
  routes.post("/api/sessions/:sessionId/deliveries/claim", localAuth(app), async (c) => {
    const sessionId = c.req.param("sessionId");
    const body = await readBody(c);
    const waitSeconds = Math.min(Math.max(Number(body.waitSeconds) || 0, 0), 30);
    const deadline = Date.now() + waitSeconds * 1e3;
    for (; ; ) {
      const deliveries = claim(app.db, sessionId, body.includeRestored === true, app.now());
      const waiting = waitingCount(app.db, sessionId);
      if (deliveries.length > 0 || waiting === 0 || Date.now() >= deadline || app.stopping() || c.req.raw.signal.aborted) {
        return c.json({ deliveries, waiting });
      }
      await sleep(500);
    }
  });
  routes.post("/api/sessions/:sessionId/deliveries/ack", localAuth(app), async (c) => {
    ack(app.db, c.req.param("sessionId"), itemIdsOf(await readBody(c)));
    return c.body(null, 204);
  });
  return routes;
}

// src/server/routes/trash.ts
function trashRoutes(app) {
  const routes = new Hono3();
  routes.post("/api/trash", webAuth(app), async (c) => {
    const itemIds = itemIdsOf(await readBody(c));
    moveToTrash(app.db, itemIds, app.now());
    app.hub.publish("items-changed", { itemIds });
    return c.body(null, 204);
  });
  routes.post("/api/trash/restore", webAuth(app), async (c) => {
    const itemIds = itemIdsOf(await readBody(c));
    restore(app.db, itemIds);
    app.hub.publish("items-changed", { itemIds });
    return c.body(null, 204);
  });
  return routes;
}

// src/server/app.ts
var APP_CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
function createApp(app) {
  const hono = new Hono3();
  hono.use(async (c, next) => {
    if (!allowedHosts(app.port()).includes(c.req.header("host") ?? "")) {
      return c.json({ code: "unauthorized", message: "\u3053\u306E PC \u306E\u4E2D\u304B\u3089\u3060\u3051\u4F7F\u3048\u307E\u3059" }, 401);
    }
    await next();
    c.res.headers.set("content-security-policy", APP_CSP);
    c.res.headers.set("x-content-type-options", "nosniff");
    c.res.headers.set("referrer-policy", "no-referrer");
    c.res.headers.set("cache-control", "no-store");
  });
  hono.onError((error, c) => {
    if (error instanceof AppError) return c.json({ code: error.code, message: error.message }, error.status);
    log(`\u8981\u6C42\u306E\u51E6\u7406\u306B\u5931\u6557\u3057\u307E\u3057\u305F: ${c.req.method} ${new URL(c.req.url).pathname}`, error);
    if (isStorageError(error)) return c.json({ code: "storage_failed", message: STORAGE_FAILED_MESSAGE }, 500);
    return c.json({ code: "internal", message: "\u30B5\u30FC\u30D0\u30FC\u306E\u4E2D\u3067\u5931\u6557\u3057\u307E\u3057\u305F" }, 500);
  });
  for (const routes of [sessionRoutes, itemRoutes, sessionDeliveryRoutes, trashRoutes, projectRoutes, exportRoutes, eventRoutes]) {
    hono.route("/", routes(app));
  }
  hono.get("*", (c) => {
    const path = new URL(c.req.url).pathname;
    const file = app.webFiles.get(path === "/" ? "/index.html" : path);
    if (!file) return c.json({ code: "not_found", message: "\u3042\u308A\u307E\u305B\u3093" }, 404);
    return c.body(file.body, 200, { "content-type": file.type });
  });
  return hono;
}

// src/server/db/open.ts
import { copyFileSync, existsSync as existsSync3, mkdirSync as mkdirSync2, readdirSync as readdirSync4 } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync as DatabaseSync2 } from "node:sqlite";
import { fileURLToPath } from "node:url";

// node_modules/drizzle-orm/node-sqlite/codecs.js
var nodeSQLiteCodecs = refineSqliteCodecs({
  integer: { normalize: Number },
  "integer:boolean": { normalize: booleanFromInteger },
  "integer:timestamp": { normalize: dateFromStoredSeconds },
  "integer:timestamp_ms": { normalize: dateFromStoredMilliseconds },
  real: { normalize: Number },
  "text:json": { normalize: JSON.parse },
  blob: { normalize: bufferFromBytes },
  "blob:json": { normalize: jsonFromBlob },
  "blob:bigint": { normalize: bigintFromBlob },
  numeric: { normalize: String },
  "numeric:number": { normalize: Number },
  "numeric:bigint": { normalize: BigInt }
});

// node_modules/drizzle-orm/node-sqlite/session.js
var NodeSQLiteSession = class extends SQLiteAsyncSession {
  client;
  relations;
  options;
  static [entityKind] = "SQLJsSession";
  logger;
  constructor(client, dialect, relations, options = {}) {
    super(dialect, "sync");
    this.client = client;
    this.relations = relations;
    this.options = options;
    this.logger = options.logger ?? new NoopLogger();
  }
  prepareQuery(query, mode, _prepare, executeMethod, mapper) {
    let stmt;
    try {
      stmt = this.client.prepare(query.sql);
      if (mapper) stmt.setReadBigInts(true);
    } catch (e) {
      throw new DrizzleQueryError(query.sql, this.options.paramsInErrors ? query.params : void 0, e);
    }
    return new SQLiteAsyncPreparedQuery("sync", executeMethod, {
      all: (params) => {
        stmt.setReturnArrays(mode === "arrays");
        const res = stmt.all(...params);
        if (mode === "objects") return res.map((row) => ({ ...row }));
        return res;
      },
      get: (params) => {
        stmt.setReturnArrays(mode === "arrays");
        const res = stmt.get(...params);
        if (res && mode === "objects") return { ...res };
        return res;
      },
      run: (params) => {
        stmt.setReturnArrays(false);
        return stmt.run(...params);
      }
    }, query, mapper, mode, this.logger, this.options.paramsInErrors);
  }
  transaction(transaction, config = {}) {
    if (config?.behavior === "concurrent") throw new Error("Concurrent transactions are not supported by driver");
    const tx = new NodeSQLiteTransaction("sync", this.dialect, this, this.relations);
    this.run(sql.raw(`begin${config.behavior ? ` ${config.behavior}` : ""}`));
    try {
      const result = transaction(tx);
      this.run(sql`commit`);
      return result;
    } catch (err) {
      try {
        this.run(sql`rollback`);
      } catch {
      }
      throw err;
    }
  }
};
var NodeSQLiteTransaction = class NodeSQLiteTransaction2 extends SQLiteAsyncTransaction {
  static [entityKind] = "SQLJsTransaction";
  transaction(transaction) {
    const savepointName = `sp${this.nestedIndex + 1}`;
    const tx = new NodeSQLiteTransaction2("sync", this.dialect, this.session, this._.relations, this.nestedIndex + 1);
    tx.run(sql.raw(`savepoint ${savepointName}`));
    try {
      const result = transaction(tx);
      tx.run(sql.raw(`release savepoint ${savepointName}`));
      return result;
    } catch (err) {
      try {
        tx.run(sql.raw(`rollback to savepoint ${savepointName}`));
      } catch {
      }
      throw err;
    }
  }
};

// node_modules/drizzle-orm/node-sqlite/driver.js
import { DatabaseSync } from "node:sqlite";
var NodeSQLiteDatabase = class extends SQLiteAsyncDatabase {
  static [entityKind] = "NodeSQLiteDatabase";
};
function construct(client, config = {}) {
  const dialect = new SQLiteDialect({
    codecs: config.codecs ?? nodeSQLiteCodecs,
    useJitMappers: jitCompatCheck(config.jit)
  });
  let logger;
  if (config.logger === true) logger = new DefaultLogger();
  else if (config.logger !== false) logger = config.logger;
  const relations = config.relations ?? {};
  const db = new NodeSQLiteDatabase("sync", dialect, new NodeSQLiteSession(client, dialect, relations, {
    logger,
    paramsInErrors: config.paramsInErrors
  }), relations);
  db.$client = client;
  return db;
}
function drizzle(...params) {
  if (params[0] === void 0 || typeof params[0] === "string") return construct(params[0] === void 0 ? new DatabaseSync(":memory:") : new DatabaseSync(params[0]), params[1]);
  const { connection, client, ...config } = params[0];
  if (client) return construct(client, config);
  if (typeof connection === "object") {
    const { path, ...options } = connection;
    return construct(new DatabaseSync(path ?? ":memory:", options), config);
  }
  return construct(new DatabaseSync(connection ?? ":memory:"), config);
}
(function(_drizzle) {
  function mock(config) {
    return construct({}, config);
  }
  _drizzle.mock = mock;
})(drizzle || (drizzle = {}));

// node_modules/drizzle-orm/migrator.js
import crypto2 from "node:crypto";
import fs, { existsSync as existsSync2, readdirSync as readdirSync3 } from "node:fs";
import { join as join4 } from "node:path";
function readMigrationFiles(config) {
  if (fs.existsSync(`${config.migrationsFolder}/meta/_journal.json`)) throw Error('We detected that you have old drizzle-kit migration folders. You must upgrade drizzle-kit and run "drizzle-kit up"');
  const migrationFolderTo = config.migrationsFolder;
  const migrationQueries = [];
  const migrations = readdirSync3(migrationFolderTo).map((subdir) => ({
    path: join4(migrationFolderTo, subdir, "migration.sql"),
    name: subdir
  })).filter((it) => existsSync2(it.path));
  migrations.sort((a, b) => a.name.localeCompare(b.name));
  for (const migration of migrations) {
    const migrationPath = migration.path;
    const migrationDate = migration.name.slice(0, 14);
    const query = fs.readFileSync(migrationPath).toString();
    const result = query.split("--> statement-breakpoint").map((it) => {
      return it;
    });
    const millis = formatToMillis(migrationDate);
    migrationQueries.push({
      sql: result,
      bps: true,
      folderMillis: millis,
      hash: crypto2.createHash("sha256").update(query).digest("hex"),
      name: migration.name
    });
  }
  return migrationQueries;
}

// node_modules/drizzle-orm/node-sqlite/migrator.js
function migrate2(db, config) {
  const migrations = readMigrationFiles(config);
  return migrateSync(migrations, db.session, config);
}

// src/server/db/open.ts
function migrationsDir() {
  for (const relative3 of ["./migrations", "../../../drizzle"]) {
    const dir = fileURLToPath(new URL(relative3, import.meta.url));
    if (existsSync3(dir)) return dir;
  }
  throw new Error("\u79FB\u3057\u66FF\u3048\u306E SQL \u304C\u898B\u3064\u304B\u308A\u307E\u305B\u3093");
}
function pendingMigrations(client, folder) {
  const total = readdirSync4(folder, { withFileTypes: true }).filter((entry) => entry.isDirectory()).length;
  const table = client.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = '__drizzle_migrations'").get();
  if (!table) return total > 0;
  const row = client.prepare("SELECT COUNT(*) AS count FROM __drizzle_migrations").get();
  return row.count < total;
}
function open(file, folder = migrationsDir()) {
  mkdirSync2(dirname(file), { recursive: true });
  const existed = existsSync3(file);
  const client = new DatabaseSync2(file);
  try {
    const check = client.prepare("PRAGMA quick_check").get();
    if (check.quick_check !== "ok") throw new Error("\u4FDD\u5B58\u30D5\u30A1\u30A4\u30EB\u304C\u58CA\u308C\u3066\u3044\u307E\u3059");
    client.exec("PRAGMA busy_timeout = 5000");
    const pending = pendingMigrations(client, folder);
    if (existed && pending) copyFileSync(file, `${file}.${Date.now()}.bak`);
    const db = drizzle({ client });
    if (pending) {
      const failed = migrate2(db, { migrationsFolder: folder });
      if (failed) throw new Error("\u79FB\u3057\u66FF\u3048\u306B\u5931\u6557\u3057\u307E\u3057\u305F");
    }
    return { db, client };
  } catch (error) {
    client.close();
    throw error;
  }
}

// src/server/sse.ts
var Hub = class {
  listeners = /* @__PURE__ */ new Set();
  get viewers() {
    return this.listeners.size;
  }
  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  publish(event, data = {}) {
    for (const listener of this.listeners) listener(event, data);
  }
};

// src/server/start.ts
var DEFAULT_PORT = 4319;
var TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml"
};
function loadWebFiles() {
  const files = /* @__PURE__ */ new Map();
  const dir = ["./web", "../../dist/web"].map((path) => fileURLToPath2(new URL(path, import.meta.url))).find((path) => existsSync4(join5(path, "index.html")));
  if (!dir) return files;
  for (const entry of readdirSync5(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const path = join5(entry.parentPath, entry.name);
    files.set(`/${relative2(dir, path).replace(/\\/g, "/")}`, {
      type: TYPES[extname(path)] ?? "application/octet-stream",
      body: new Uint8Array(readFileSync3(path))
    });
  }
  return files;
}
function listen(fetch2, port) {
  return new Promise((resolve2, reject) => {
    const server = serve({ fetch: fetch2, port, hostname: "127.0.0.1" }, (info) => resolve2({ server, port: info.port }));
    server.once("error", reject);
  });
}
async function startServer(options = {}) {
  ensureDataDir();
  let opened;
  try {
    opened = open(dbPath());
  } catch (error) {
    writeFileSync4(startErrorPath(), STORAGE_FAILED_MESSAGE);
    throw error;
  }
  rmSync3(startErrorPath(), { force: true });
  const { db, client } = opened;
  let port = 0;
  let stopping = false;
  let stop = () => void 0;
  const context = {
    db,
    hub: new Hub(),
    localToken: ensureLocalToken(),
    port: () => port,
    now: () => Date.now(),
    webFiles: loadWebFiles(),
    loginCodes: /* @__PURE__ */ new Map(),
    stopping: () => stopping,
    shutdown: () => setImmediate(stop)
  };
  const app = createApp(context);
  const preferred = options.port ?? DEFAULT_PORT;
  let listening;
  try {
    listening = await listen(app.fetch, preferred);
  } catch (error) {
    if (error.code !== "EADDRINUSE") {
      client.close();
      throw error;
    }
    listening = await listen(app.fetch, 0);
  }
  const server = listening.server;
  port = listening.port;
  const info = `${runtimePath()}.${process.pid}`;
  writeFileSync4(info, JSON.stringify({ port, pid: process.pid, apiVersion: API_VERSION }));
  renameSync(info, runtimePath());
  log(`\u8D77\u52D5\u3057\u307E\u3057\u305F: 127.0.0.1:${port}\u3001\u4FDD\u5B58\u5148 ${dataDir()}`);
  stop = () => {
    if (stopping) return;
    stopping = true;
    context.hub.publish("stopping");
    setTimeout(() => {
      server.close();
      if ("closeAllConnections" in server) server.closeAllConnections();
      client.close();
      rmSync3(runtimePath(), { force: true });
      log("\u505C\u6B62\u3057\u307E\u3057\u305F");
      options.onStop?.();
    }, 300);
  };
  return { port, context, stop };
}

// src/server/index.ts
var home = process.argv.indexOf("--home");
if (home > 0 && process.argv[home + 1]) process.env.COCKPIT_HOME = process.argv[home + 1];
try {
  if (!await health()) {
    const server = await startServer({ onStop: () => process.exit(0) });
    for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, server.stop);
  }
} catch (error) {
  log("\u8D77\u52D5\u306B\u5931\u6557\u3057\u307E\u3057\u305F", error);
  process.exit(1);
}
