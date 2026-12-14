import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { classify } from "./mock-ai.mjs";

const html = await readFile(new URL("./index.html", import.meta.url));

export const TOPICS = new Set(["delivery", "pricing", "other"]);
export const MODEL_TIMEOUT_MS = 300;
const MAX_BODY_BYTES = 64 * 1024;
const MANUAL = { status: "manual_review", topic: null, draft: null };

function json(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

// Returns the request text, or null for empty / missing / non-string / broken JSON.
async function readText(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) return null;
    chunks.push(chunk);
  }
  try {
    const text = JSON.parse(Buffer.concat(chunks).toString("utf8"))?.text;
    return typeof text === "string" && text.trim() ? text : null;
  } catch {
    return null;
  }
}

// The model's answer is untrusted: a successful call says nothing about its content.
export function parseModelOutput(raw) {
  try {
    const { topic, draft } = JSON.parse(raw);
    if (!TOPICS.has(topic) || typeof draft !== "string" || !draft.trim()) return null;
    return { status: "ready", topic, draft: draft.trim() };
  } catch {
    return null;
  }
}

async function handleTriage(request, response) {
  const text = await readText(request);
  if (text === null) return json(response, 400, { status: "invalid_input" });

  const signal = AbortSignal.timeout(MODEL_TIMEOUT_MS);
  try {
    // Race the signal as well: a real provider client may ignore abort.
    const raw = await Promise.race([
      classify(text, { signal }),
      new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true })),
    ]);
    return json(response, 200, parseModelOutput(raw) ?? MANUAL);
  } catch {
    // Timeout or provider error: the request is valid, the manager handles it by hand.
    return json(response, 200, MANUAL);
  }
}

export function createApp() {
  return createServer(async (request, response) => {
    if (request.method === "GET" && request.url === "/") {
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      response.end(html);
      return;
    }
    if (request.method !== "POST" || request.url !== "/api/triage") {
      return json(response, 404, { status: "not_found" });
    }
    try {
      await handleTriage(request, response);
    } catch {
      json(response, 500, { status: "server_error" });
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  createApp().listen(Number(process.env.PORT || 3000), "127.0.0.1");
}
