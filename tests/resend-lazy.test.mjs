import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInThisContext } from "node:vm";
import ts from "typescript";

function compile(path) {
  const { outputText } = ts.transpileModule(
    readFileSync(new URL("../" + path, import.meta.url), "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
  );
  return runInThisContext(`(function (exports, require, process) { ${outputText}\n})`);
}

const loadResend = compile("src/lib/email/resend.ts");
const loadDeployment = compile("src/lib/seo/deployment.ts");
const payload = { from: "sender@example.invalid", to: "owner@example.invalid", subject: "Synthetic", text: "Test" };

function setup(t, env, result = { data: { id: "synthetic-id" }, error: null }) {
  const construct = t.mock.fn();
  const send = t.mock.fn(async () => result);
  class Resend {
    constructor(key) {
      construct(key);
      this.emails = { send };
    }
  }
  const deployment = {};
  const process = { env };
  loadDeployment(deployment, () => { throw new Error("Unexpected import"); }, process);
  const exports = {};
  const imports = { resend: { Resend }, "@/lib/seo/deployment": deployment };
  loadResend(exports, name => {
    assert.ok(Object.hasOwn(imports, name), `Unexpected import: ${name}`);
    return imports[name];
  }, process);
  assert.equal(construct.mock.callCount(), 0, "Import must not create a mail client");
  return { ...exports, construct, send };
}

test("missing and blank keys reject sends without constructing the SDK", async t => {
  for (const env of [{}, { RESEND_API_KEY: "   " }]) {
    const s = setup(t, env);
    await assert.rejects(() => s.resend.emails.send(payload), /RESEND_API_KEY mancante/);
    assert.equal(s.construct.mock.callCount(), 0);
    assert.equal(s.send.mock.callCount(), 0);
  }
});

test("staging, preview and custom non-public targets reject even with a key", async t => {
  for (const scope of [
    { UNIMALIA_DEPLOYMENT_MODE: "staging" },
    { VERCEL_ENV: "preview" },
    { VERCEL_TARGET_ENV: "staging" },
  ]) {
    const s = setup(t, { ...scope, RESEND_API_KEY: "synthetic-only" });
    await assert.rejects(() => s.resend.emails.send(payload), /ambienti non pubblici/);
    assert.equal(s.construct.mock.callCount(), 0);
    assert.equal(s.send.mock.callCount(), 0);
  }
});

test("configured production forwards the original payload, options and response", async t => {
  const result = { data: { id: "synthetic-id" }, error: null };
  const s = setup(t, { VERCEL_ENV: "production", RESEND_API_KEY: "synthetic-only" }, result);
  const options = { idempotencyKey: "synthetic-idempotency-key" };
  assert.equal(await s.resend.emails.send(payload, options), result);
  assert.equal(s.construct.mock.callCount(), 1);
  assert.deepEqual(s.send.mock.calls[0].arguments, [payload, options]);
});

test("configured production preserves the provider error result", async t => {
  const result = { data: null, error: { message: "provider error" } };
  const s = setup(t, { RESEND_API_KEY: "synthetic-only" }, result);
  assert.equal(await s.resend.emails.send(payload), result);
});

test("both professional routes use the guarded shared mail transport", () => {
  for (const path of [
    "src/app/api/professionisti/animal/route.ts",
    "src/app/api/professionisti/invite-owner/route.ts",
  ]) {
    const code = readFileSync(new URL("../" + path, import.meta.url), "utf8");
    assert.match(code, /import\s*\{\s*resend\s*\}\s*from\s*"@\/lib\/email\/resend"/);
    assert.doesNotMatch(code, /new\s+Resend\s*\(/);
  }
});
