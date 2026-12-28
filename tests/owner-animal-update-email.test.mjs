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

const loadEmail = compile("src/lib/email/sendOwnerAnimalUpdateEmail.ts");
const loadDeployment = compile("src/lib/seo/deployment.ts");
const input = { animalId: "synthetic-animal", eventTitle: "Synthetic event" };

function setup(t, env = {}, destination = "owner@example.invalid", error = null) {
  const send = t.mock.fn(async () => ({ error }));
  const construct = t.mock.fn();
  const supabaseAdmin = t.mock.fn(() => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          single: async () => ({
            data: { id: input.animalId, name: "Test", owner_id: null, pending_owner_email: destination },
            error: null,
          }),
        }),
      }),
    }),
  }));
  class Resend {
    constructor(key) {
      assert.ok(key, "Resend must not be constructed without a key");
      construct(key);
      this.emails = { send };
    }
  }
  const deployment = {};
  const process = { env };
  loadDeployment(deployment, () => { throw new Error("Unexpected import"); }, process);
  const exports = {};
  const imports = {
    resend: { Resend },
    "@/lib/supabase/server": { supabaseAdmin },
    "@/lib/seo/deployment": deployment,
  };
  loadEmail(exports, name => {
    assert.ok(Object.hasOwn(imports, name), `Unexpected import: ${name}`);
    return imports[name];
  }, process);
  assert.equal(construct.mock.callCount(), 0, "Import must not create the mail client");
  return { ...exports, construct, send, supabaseAdmin };
}

test("missing and blank keys skip email without creating a client or accessing data", async t => {
  for (const env of [{}, { RESEND_API_KEY: "   " }]) {
    const s = setup(t, env);
    assert.deepEqual(await s.sendOwnerAnimalUpdateEmail(input), {
      skipped: true, reason: "missing_resend_api_key",
    });
    assert.equal(s.construct.mock.callCount(), 0);
    assert.equal(s.send.mock.callCount(), 0);
    assert.equal(s.supabaseAdmin.mock.callCount(), 0);
  }
});

test("non-public deployments cannot send even if a key is set", async t => {
  for (const scope of [{ UNIMALIA_DEPLOYMENT_MODE: "staging" }, { VERCEL_ENV: "preview" }]) {
    const s = setup(t, { ...scope, RESEND_API_KEY: "synthetic-key" });
    assert.deepEqual(await s.sendOwnerAnimalUpdateEmail(input), {
      skipped: true, reason: "non_public_deployment",
    });
    assert.equal(s.construct.mock.callCount(), 0);
    assert.equal(s.send.mock.callCount(), 0);
    assert.equal(s.supabaseAdmin.mock.callCount(), 0);
  }
});

test("configured production with no recipient does not create Resend", async t => {
  const s = setup(t, { RESEND_API_KEY: "synthetic-key", VERCEL_ENV: "production" }, null);
  assert.deepEqual(await s.sendOwnerAnimalUpdateEmail(input), {
    skipped: true, reason: "no_destination_email",
  });
  assert.equal(s.construct.mock.callCount(), 0);
  assert.equal(s.send.mock.callCount(), 0);
});

test("configured production sends through the mocked transport only at runtime", async t => {
  const s = setup(t, { RESEND_API_KEY: "synthetic-key", VERCEL_ENV: "production" });
  assert.deepEqual(await s.sendOwnerAnimalUpdateEmail(input), { ok: true });
  assert.equal(s.construct.mock.callCount(), 1);
  assert.equal(s.send.mock.callCount(), 1);
  assert.equal(s.send.mock.calls[0].arguments[0].to, "owner@example.invalid");
});

test("configured production still propagates provider errors", async t => {
  const s = setup(t, { RESEND_API_KEY: "synthetic-key" }, "owner@example.invalid", { message: "provider error" });
  await assert.rejects(() => s.sendOwnerAnimalUpdateEmail(input), /provider error/);
});
