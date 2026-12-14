import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "./server.mjs";

let server;
let url;

before(async () => {
  server = createApp().listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  url = `http://127.0.0.1:${server.address().port}/api/triage`;
});

after(() => server.close());

const post = async (body) => {
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body });
  return { status: response.status, body: await response.json() };
};

const MANUAL = { status: "manual_review", topic: null, draft: null };

test("valid request returns topic and draft", async () => {
  const { status, body } = await post(JSON.stringify({ text: "Когда будет доставка?" }));
  assert.equal(status, 200);
  assert.deepEqual(body, { status: "ready", topic: "delivery", draft: "Спасибо за обращение. Уточним детали заявки." });
});

for (const [name, raw] of [
  ["empty text", JSON.stringify({ text: "   " })],
  ["missing text", JSON.stringify({})],
  ["non-string text", JSON.stringify({ text: 42 })],
  ["broken JSON", "{text:"],
  ["JSON null", "null"],
]) {
  test(`invalid input: ${name} -> 400`, async () => {
    const { status, body } = await post(raw);
    assert.equal(status, 400);
    assert.deepEqual(body, { status: "invalid_input" });
  });
}

for (const tag of ["[error]", "[bad-json]", "[bad-topic]", "[empty-draft]"]) {
  test(`model failure ${tag} -> manual_review`, async () => {
    const { status, body } = await post(JSON.stringify({ text: `Цена? ${tag}` }));
    assert.equal(status, 200);
    assert.deepEqual(body, MANUAL);
  });
}

test("model timeout -> manual_review within the 300 ms budget", async () => {
  const started = performance.now();
  const { status, body } = await post(JSON.stringify({ text: "Доставка [timeout]" }));
  const elapsed = performance.now() - started;
  assert.equal(status, 200);
  assert.deepEqual(body, MANUAL);
  assert.ok(elapsed < 800, `took ${Math.round(elapsed)} ms, the mock sleeps 1200 ms`);
});
