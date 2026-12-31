import { createRequire } from "node:module"; const require = createRequire(import.meta.url);

// src/shared/log.ts
import { appendFileSync } from "node:fs";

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
var tokenPath = () => join(dataDir(), "token");
var runtimePath = () => join(dataDir(), "server.json");
var logPath = () => join(dataDir(), "server.log");
var deliveryDir = () => join(dataDir(), "deliveries");

// src/shared/log.ts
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

// src/hooks/input.ts
async function readInput() {
  let text = "";
  process.stdin.setEncoding("utf8");
  for await (const chunk of process.stdin) text += chunk;
  return JSON.parse(text);
}
function findSubmitted(value, depth = 0) {
  if (depth > 6) return null;
  if (typeof value === "string") {
    if (!value.trimStart().startsWith("{") && !value.trimStart().startsWith("[")) return null;
    try {
      return findSubmitted(JSON.parse(value), depth + 1);
    } catch {
      return null;
    }
  }
  if (typeof value !== "object" || value === null) return null;
  const record = value;
  if (typeof record.itemId === "string" && typeof record.awaitsAnswer === "boolean") {
    return { itemId: record.itemId, awaitsAnswer: record.awaitsAnswer };
  }
  for (const child of Object.values(record)) {
    const found = findSubmitted(child, depth + 1);
    if (found) return found;
  }
  return null;
}

// src/hooks/wait.ts
import { setTimeout as sleep } from "node:timers/promises";

// src/shared/launch.ts
import { existsSync, readdirSync, readFileSync as readFileSync2, rmSync, writeFileSync as writeFileSync2 } from "node:fs";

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

// src/mcp/client.ts
var RequestError = class extends Error {
  status;
  code;
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
};
async function request(port, method, path, body, timeoutMs = 1e4) {
  const response = await fetch(`http://127.0.0.1:${port}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${readLocalToken() ?? ""}`,
      ...body === void 0 ? {} : { "content-type": "application/json" }
    },
    ...body === void 0 ? {} : { body: JSON.stringify(body) },
    signal: AbortSignal.timeout(timeoutMs)
  });
  const text = await response.text();
  if (!response.ok) {
    let error = {};
    try {
      error = JSON.parse(text);
    } catch {
    }
    throw new RequestError(response.status, error.code ?? "internal", error.message ?? "\u30B5\u30FC\u30D0\u30FC\u3067\u5931\u6557\u3057\u307E\u3057\u305F");
  }
  return text ? JSON.parse(text) : void 0;
}

// src/shared/delivery-text.ts
import { mkdirSync as mkdirSync2, writeFileSync as writeFileSync3 } from "node:fs";
import { join as join2 } from "node:path";
var TEXT_LIMIT = 1e4;
var INTRO = "\u6B21\u306F\u3001\u5229\u7528\u8005\u304C cockpit \u306E\u753B\u9762\u3067\u5165\u529B\u3057\u3066\u9001\u3063\u305F\u56DE\u7B54\u3067\u3059\u3002\n\u3042\u306A\u305F\u304C cockpit_submit \u3067\u51FA\u3057\u305F\u8CEA\u554F\u3078\u306E\u8FD4\u4E8B\u306A\u306E\u3067\u3001\u30C1\u30E3\u30C3\u30C8\u3067\u8FD4\u4E8B\u3092\u3082\u3089\u3063\u305F\u5834\u5408\u3068\u540C\u3058\u3088\u3046\u306B\u6271\u3044\u3001\u4F5C\u696D\u3092\u7D9A\u3051\u3066\u304F\u3060\u3055\u3044\u3002\n\n";
function formatDelivery(delivery) {
  const lines = [`cockpit \u306E\u56DE\u7B54(\u9805\u76EE\u306E\u756A\u53F7: ${delivery.itemId}\u3001\u984C\u540D: ${delivery.title})`];
  for (const answer of delivery.answers) {
    const entry = delivery.entries.find((candidate) => candidate.id === answer.questionId);
    lines.push(`\u554F ${answer.questionId}\u300C${entry?.title ?? ""}\u300D`);
    const selected = answer.selected.map((id) => `${id}\u300C${entry?.options.find((option) => option.id === id)?.label ?? ""}\u300D`);
    lines.push(`\u9078\u629E: ${selected.join("\u3001") || "\u306A\u3057"}`);
    lines.push(answer.freeText.trim() === "" ? "\u81EA\u7531\u8A18\u5165: \u306A\u3057" : `\u81EA\u7531\u8A18\u5165:
${answer.freeText}`);
  }
  return lines.join("\n");
}
function deliveryText(deliveries) {
  const full = INTRO + deliveries.map(formatDelivery).join("\n\n");
  if (full.length <= TEXT_LIMIT) return full;
  mkdirSync2(deliveryDir(), { recursive: true });
  const files = deliveries.map((delivery) => {
    const file = join2(deliveryDir(), `${delivery.itemId}.txt`);
    writeFileSync3(file, formatDelivery(delivery), { mode: 384 });
    return file;
  });
  const head = `${INTRO}\u56DE\u7B54\u306E\u5168\u6587\u306F ${files.join("\u3001")} \u306B\u3042\u308A\u307E\u3059\u3002\u8AAD\u3093\u3067\u304B\u3089\u4F5C\u696D\u3092\u9032\u3081\u3066\u304F\u3060\u3055\u3044

`;
  return head + full.slice(INTRO.length, INTRO.length + TEXT_LIMIT - head.length);
}

// src/hooks/wait.ts
var MAX_WAIT_MS = 86e6;
async function waitForAnswer(sessionId, itemId, options) {
  const base = `/api/sessions/${encodeURIComponent(sessionId)}`;
  const deadline = Date.now() + (options.maxMs ?? MAX_WAIT_MS);
  let bound = false;
  while (Date.now() < deadline) {
    try {
      const state = await health();
      if (state) {
        if (!bound) {
          await request(state.port, "PUT", `${base}/items/${encodeURIComponent(itemId)}`);
          bound = true;
        }
        const result = await request(
          state.port,
          "POST",
          `${base}/deliveries/claim`,
          { waitSeconds: 30 },
          4e4
        );
        if (result.deliveries.length > 0) {
          options.emit(deliveryText(result.deliveries));
          await request(state.port, "POST", `${base}/deliveries/ack`, {
            itemIds: result.deliveries.map((delivery) => delivery.itemId)
          });
          return true;
        }
        if (result.waiting === 0) return false;
        continue;
      }
    } catch (error) {
      if (error instanceof RequestError && error.status === 404) return false;
      log("\u56DE\u7B54\u306E\u5F85\u3061\u3067\u5931\u6557\u3057\u307E\u3057\u305F\u3002\u7E70\u308A\u8FD4\u3057\u307E\u3059", error);
    }
    await sleep(options.retryMs ?? 5e3);
  }
  return false;
}

// src/hooks/wait-answer.ts
try {
  const input = await readInput();
  const submitted = findSubmitted(input.tool_response);
  if (input.session_id && submitted?.awaitsAnswer) {
    await waitForAnswer(input.session_id, submitted.itemId, {
      emit: (text) => {
        process.stderr.write(`${text}
`);
        process.exitCode = 2;
      }
    });
  }
} catch (error) {
  log("\u5F85\u3064\u30D5\u30C3\u30AF\u3067\u5931\u6557\u3057\u307E\u3057\u305F", error);
}
