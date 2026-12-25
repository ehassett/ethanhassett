import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { after, before, beforeEach, test } from "node:test";
import { FormData, Miniflare } from "miniflare";

const appDir = dirname(dirname(fileURLToPath(import.meta.url)));
const workerDir = join(appDir, ".cloudflare/output/v1/workers/default");
const bundleDir = join(workerDir, "bundle");
const config = JSON.parse(
  await readFile(join(workerDir, "worker.config.json")),
);
const modules = {};
for (const file of await readdir(bundleDir, {
  recursive: true,
  withFileTypes: true,
})) {
  if (file.isFile() && file.name.endsWith(".mjs")) {
    const path = join(file.parentPath, file.name);
    modules[relative(bundleDir, path)] = {
      type: "esm",
      contents: await readFile(path, "utf8"),
    };
  }
}

let worker;
let requests = [];
let logs = [];
let turnstileResult;
let mailgunStatus;
let mailgunNetworkFailure;

before(async () => {
  worker = new Miniflare({
    cf: false,
    enableDevRegistry: false,
    telemetry: { enabled: false },
    handleStructuredLogs: (log) => logs.push(log),
    workers: [
      {
        config: {
          ...config,
          manifest: {
            mainModule: config.manifest.mainModule,
            modulesRoot: bundleDir,
            modules,
          },
          env: {
            MAILGUN_DOMAIN: { type: "text", value: "example.com" },
            MAILGUN_API_KEY: { type: "text", value: "test-mailgun-key" },
            TURNSTILE_SITE_KEY: { type: "text", value: "test-site-key" },
            TURNSTILE_SECRET_KEY: {
              type: "text",
              value: "test-turnstile-secret",
            },
            ASSETS: { type: "assets" },
          },
          assets: {
            directory: join(workerDir, "assets"),
            hasUserWorker: true,
          },
        },
        dev: {
          outboundService: {
            type: "node-handler",
            async handler(request, response) {
              const chunks = [];
              for await (const chunk of request) chunks.push(chunk);
              const url = `https://${request.headers.host}${request.url}`;
              requests.push({
                url,
                method: request.method,
                headers: request.headers,
                body: Buffer.concat(chunks).toString(),
              });
              if (
                url ===
                "https://challenges.cloudflare.com/turnstile/v0/siteverify"
              ) {
                response.writeHead(200, { "content-type": "application/json" });
                response.end(JSON.stringify(turnstileResult));
                return;
              }
              if (url === "https://api.mailgun.net/v3/example.com/messages") {
                if (mailgunNetworkFailure) {
                  response.destroy();
                  return;
                }
                response.writeHead(mailgunStatus);
                response.end("private provider response");
                return;
              }
              response.writeHead(500);
              response.end("unexpected outbound request");
            },
          },
        },
      },
    ],
  });
  await worker.ready;
});

beforeEach(() => {
  requests = [];
  logs = [];
  turnstileResult = { success: true };
  mailgunStatus = 200;
  mailgunNetworkFailure = false;
});

after(async () => {
  await worker?.dispose();
});

function submit(fields = {}) {
  const body = new FormData();
  const values = {
    name: "Test User",
    email: "test@example.com",
    message: "Hello from a test",
    "cf-turnstile-response": "test-token",
    ...fields,
  };
  for (const [name, value] of Object.entries(values)) {
    if (value !== null) body.set(name, value);
  }
  return worker.dispatchFetch("https://example.com/contact", {
    method: "POST",
    headers: { "CF-Connecting-IP": "192.0.2.10" },
    body,
    redirect: "manual",
  });
}

async function contactLog() {
  for (let attempt = 0; attempt < 100; attempt++) {
    const entries = logs.filter((log) => log.message.includes("contact."));
    if (entries.length) return entries;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.fail("Expected a contact outcome log");
}

function assertSafeLog(log) {
  for (const privateValue of [
    "Test User",
    "test@example.com",
    "Hello from a test",
    "test-token",
    "test-mailgun-key",
    "test-turnstile-secret",
    "private provider response",
    "mock transport failure",
  ]) {
    assert.ok(!log.message.includes(privateValue));
  }
}

test("accepts a valid contact submission", async () => {
  const response = await submit();
  assert.equal(response.status, 303);
  assert.equal(response.headers.get("location"), "/contact?success=true");
  assert.equal(requests.length, 2);
  assert.equal(
    requests[0].url,
    "https://challenges.cloudflare.com/turnstile/v0/siteverify",
  );
  assert.equal(
    requests[1].url,
    "https://api.mailgun.net/v3/example.com/messages",
  );
  assert.equal(requests[0].method, "POST");
  assert.deepEqual(JSON.parse(requests[0].body), {
    secret: "test-turnstile-secret",
    response: "test-token",
    remoteip: "192.0.2.10",
  });
  assert.equal(requests[1].method, "POST");
  assert.equal(
    requests[1].headers.authorization,
    `Basic ${Buffer.from("api:test-mailgun-key").toString("base64")}`,
  );
  const email = await new Response(requests[1].body, {
    headers: { "content-type": requests[1].headers["content-type"] },
  }).formData();
  assert.equal(email.get("from"), "postmaster@example.com");
  assert.equal(email.get("to"), "contact@hassett.io");
  assert.equal(email.get("subject"), "Contact Form Submission: Test User");
  assert.equal(
    email.get("text"),
    "Name: Test User\nEmail: test@example.com\nMessage: Hello from a test",
  );
  const entries = await contactLog();
  assert.equal(entries.length, 1);
  assert.match(entries[0].message, /contact\.accepted/);
  assert.match(entries[0].message, /status: 200/);
  logs.forEach(assertSafeLog);
});

test("rejects failed Turnstile verification without sending email", async () => {
  turnstileResult = {
    success: false,
    "error-codes": ["invalid-input-response", "private provider response"],
  };
  const response = await submit();
  assert.equal(response.status, 500);
  assert.equal(requests.length, 1);
  const html = await response.text();
  assert.match(html, /Sorry, there was an issue/);
  assert.match(html, /value="Test User"/);
  assert.match(html, /value="test@example.com"/);
  assert.match(html, /Hello from a test/);
  const entries = await contactLog();
  assert.equal(entries.length, 1);
  assert.match(entries[0].message, /contact\.failed/);
  assert.match(entries[0].message, /turnstile_rejected/);
  assert.match(entries[0].message, /invalid-input-response/);
  logs.forEach(assertSafeLog);
});

for (const failure of ["rejection", "network failure"]) {
  test(`handles Mailgun ${failure} without exposing private data`, async () => {
    mailgunStatus = 400;
    mailgunNetworkFailure = failure === "network failure";
    const response = await submit();
    assert.equal(response.status, 500);
    assert.equal(requests.length, 2);
    const html = await response.text();
    assert.match(html, /Sorry, there was an issue/);
    assert.match(html, /value="Test User"/);
    assert.match(html, /value="test@example.com"/);
    assert.match(html, /Hello from a test/);
    const entries = await contactLog();
    assert.equal(entries.length, 1);
    assert.match(entries[0].message, /contact\.failed/);
    assert.match(entries[0].message, /stage: 'mailgun'/);
    assert.match(
      entries[0].message,
      failure === "rejection" ? /mailgun_rejected/ : /unexpected/,
    );
    if (failure === "rejection") {
      assert.match(entries[0].message, /status: 400/);
    } else {
      assert.match(entries[0].message, /status: undefined/);
    }
    logs.forEach(assertSafeLog);
  });
}

for (const [description, fields, message] of [
  ["missing name", { name: null }, "Please enter your name."],
  ["empty name", { name: "" }, "Please enter your name."],
  ["missing email", { email: null }, "Please enter a valid email."],
  ["empty email", { email: "" }, "Please enter a valid email."],
  ["invalid email", { email: "invalid" }, "Please enter a valid email."],
  ["missing message", { message: null }, "Please enter a message."],
  ["empty message", { message: "" }, "Please enter a message."],
  [
    "file instead of a message",
    { message: new File(["test"], "message.txt", { type: "text/plain" }) },
    "Please enter a message.",
  ],
  [
    "message over the limit",
    { message: "x".repeat(2001) },
    "Message must be 2000 characters or fewer.",
  ],
]) {
  test(`validates ${description} before contacting providers`, async () => {
    const response = await submit(fields);
    assert.equal(response.status, 200);
    assert.ok((await response.text()).includes(message));
    assert.equal(requests.length, 0);
  });
}

test("accepts a message at the length limit", async () => {
  const response = await submit({ message: "x".repeat(2000) });
  assert.equal(response.status, 303);
  assert.equal(requests.length, 2);
  assert.ok(requests[1].body.includes("x".repeat(2000)));
});
