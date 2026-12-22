import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import test from "node:test";

const BASE = "http://127.0.0.1:8787/api/quote";
const PASS_SECRET_TOKEN = "XXXX.DUMMY.TOKEN.XXXX";

function payload(overrides = {}) {
  return {
    name: "Jane Tester",
    email: "jane@example.com",
    phone: "",
    project_location: "84751",
    dumpster_size: "20",
    project_type: "residential",
    delivery_date: "2026-12-30",
    message: "Garage cleanout",
    website: "",
    form_started_at: String(Date.now() - 5000),
    "cf-turnstile-response": PASS_SECRET_TOKEN,
    ...overrides,
  };
}

async function post(body, headers = {}) {
  const response = await fetch(BASE, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", ...headers },
    body: JSON.stringify(body),
  });
  const json = await response.json();
  return { status: response.status, json, headers: response.headers };
}

async function waitForReady() {
  const started = Date.now();
  while (Date.now() - started < 30000) {
    try {
      const response = await fetch(BASE, { method: "OPTIONS" });
      if (response.status) return;
    } catch {
      await delay(250);
    }
  }
  throw new Error("wrangler dev did not become ready");
}

function startWorker(secret) {
  writeFileSync(new URL("../.dev.vars", import.meta.url), `TURNSTILE_SECRET=${secret}\n`);
  const child = spawn(
    "npx",
    [
      "wrangler",
      "dev",
      "--local",
      "--port",
      "8787",
      "--var",
      "QUOTE_DESTINATION:quotes-test@example.com",
      "--var",
      "MOCK_EMAIL:true",
    ],
    {
      cwd: new URL("..", import.meta.url).pathname,
      env: {
        ...process.env,
        TURNSTILE_SECRET: secret,
      },
      stdio: ["ignore", "pipe", "pipe"],
      detached: true,
    },
  );
  let output = "";
  child.stdout.on("data", (chunk) => {
    output += chunk.toString();
  });
  child.stderr.on("data", (chunk) => {
    output += chunk.toString();
  });
  return {
    child,
    getOutput: () => output,
    stop() {
      try {
        process.kill(-child.pid, "SIGTERM");
      } catch {
        child.kill("SIGTERM");
      }
    },
  };
}

test("quote worker local checks", async (t) => {
  const worker = startWorker("1x0000000000000000000000000000000AA");
  t.after(() => worker.stop());
  await waitForReady();
  const output = () => worker.getOutput();

  await t.test("rejects GET", async () => {
    const response = await fetch(BASE);
    const json = await response.json();
    assert.equal(response.status, 405);
    assert.equal(json.ok, false);
  });

  await t.test("rejects invalid email", async () => {
    const result = await post(payload({ email: "not-an-email" }));
    assert.equal(result.status, 400);
    assert.equal(result.json.ok, false);
  });

  await t.test("silently accepts honeypot hits", async () => {
    const result = await post(payload({ website: "http://spam.example" }));
    assert.equal(result.status, 200);
    assert.deepEqual(result.json, { ok: true });
  });

  await t.test("silently accepts too-fast submissions", async () => {
    const result = await post(payload({ form_started_at: String(Date.now()) }));
    assert.equal(result.status, 200);
    assert.deepEqual(result.json, { ok: true });
  });

  await t.test("accepts a valid JSON quote and mocks email", async () => {
    const result = await post(payload());
    assert.equal(result.status, 200);
    assert.deepEqual(result.json, { ok: true });
    assert.match(output(), /mock_email/);
  });

  await t.test("accepts form-encoded posts", async () => {
    const body = new URLSearchParams(payload({ name: "Form Poster" }));
    const response = await fetch(BASE, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
    const json = await response.json();
    assert.equal(response.status, 200);
    assert.deepEqual(json, { ok: true });
  });

  await t.test("allows CORS for pages.dev and rejects other origins", async () => {
    const allowed = await fetch(BASE, {
      method: "OPTIONS",
      headers: { Origin: "https://milford-dumpster-rental.pages.dev" },
    });
    assert.equal(allowed.status, 204);
    assert.equal(
      allowed.headers.get("Access-Control-Allow-Origin"),
      "https://milford-dumpster-rental.pages.dev",
    );

    const denied = await fetch(BASE, {
      method: "OPTIONS",
      headers: { Origin: "https://evil.example" },
    });
    assert.equal(denied.status, 403);
  });

  worker.stop();
  await delay(1000);

  const failing = startWorker("2x0000000000000000000000000000000AA");
  t.after(() => failing.stop());
  await waitForReady();
  const rejected = await post(payload({ "cf-turnstile-response": "XXXX.DUMMY.TOKEN.XXXX" }));
  assert.equal(rejected.status, 400);
  assert.equal(rejected.json.ok, false);
});
