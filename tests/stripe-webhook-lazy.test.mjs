import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInThisContext } from "node:vm";
import Stripe from "stripe";
import ts from "typescript";

function compile(path) {
  const { outputText } = ts.transpileModule(
    readFileSync(new URL("../" + path, import.meta.url), "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
  );
  return runInThisContext(`(function (exports, require, process, console) { ${outputText}\n})`);
}

const loadWebhook = compile("src/app/api/stripe/webhook/route.ts");
const loadCheckout = compile("src/app/api/billing/checkout/route.ts");
const loadDeployment = compile("src/lib/seo/deployment.ts");

// Local HMAC fixture only: never a Stripe API key, payment, or live webhook.
const signingSecret = "local-webhook-signature-regression-only";
const payload = JSON.stringify({ id: "evt_synthetic", type: "customer.subscription.updated", data: { object: { id: "sub_synthetic" } } });
const signedHeader = Stripe.webhooks.generateTestHeaderString({ payload, secret: signingSecret });

function setup(t, env = {}) {
  const construct = t.mock.fn(() => { throw new Error("Unexpected Stripe API client"); });
  const createClient = t.mock.fn(() => { throw new Error("Unexpected Supabase client"); });
  const verify = t.mock.fn((...args) => Stripe.webhooks.constructEvent(...args));
  class MockStripe {
    static webhooks = { constructEvent: verify };
    constructor(...args) { construct(...args); }
  }
  const deployment = {};
  const process = { env };
  const quietConsole = { error() {} };
  loadDeployment(deployment, () => { throw new Error("Unexpected import"); }, process, quietConsole);
  const imports = {
    "server-only": {},
    stripe: { default: MockStripe },
    "@supabase/supabase-js": { createClient },
    "@/lib/seo/deployment": deployment,
  };
  const resolve = name => {
    assert.ok(Object.hasOwn(imports, name), `Unexpected import: ${name}`);
    return imports[name];
  };
  const webhook = {}, checkout = {};
  loadWebhook(webhook, resolve, process, quietConsole);
  loadCheckout(checkout, resolve, process, quietConsole);
  assert.equal(construct.mock.callCount(), 0, "Import must not create Stripe");
  assert.equal(createClient.mock.callCount(), 0, "Import must not create Supabase");
  const noPrivilegedClients = () => {
    assert.equal(construct.mock.callCount(), 0);
    assert.equal(createClient.mock.callCount(), 0);
  };
  return { webhook, checkout, verify, noPrivilegedClients };
}

function request(signature, body = payload) {
  return new Request("http://localhost/api/stripe/webhook", {
    method: "POST",
    headers: signature ? { "stripe-signature": signature } : {},
    body,
  });
}

test("import without Stripe or Supabase credentials is safe; unsigned request is rejected", async t => {
  const s = setup(t);
  assert.equal((await s.webhook.POST(request())).status, 400);
  assert.equal(s.verify.mock.callCount(), 0);
  s.noPrivilegedClients();
});

test("missing webhook signing secret fails closed without privileged clients", async t => {
  const s = setup(t);
  assert.equal((await s.webhook.POST(request(signedHeader))).status, 500);
  assert.equal(s.verify.mock.callCount(), 0);
  s.noPrivilegedClients();
});

test("invalid Stripe signature and tampered body are rejected by the real SDK", async t => {
  const s = setup(t, { STRIPE_WEBHOOK_SECRET: signingSecret });
  assert.equal((await s.webhook.POST(request("t=1,v1=invalid"))).status, 400);
  assert.equal((await s.webhook.POST(request(signedHeader, payload + " "))).status, 400);
  assert.equal(s.verify.mock.callCount(), 2);
  s.noPrivilegedClients();
});

test("valid local signature verifies before any Stripe API configuration is required", async t => {
  const s = setup(t, { STRIPE_WEBHOOK_SECRET: signingSecret });
  assert.equal((await s.webhook.POST(request(signedHeader))).status, 500);
  assert.equal(s.verify.mock.callCount(), 1);
  s.noPrivilegedClients();
});

test("valid local signature with missing service-role configuration fails before constructing clients", async t => {
  const s = setup(t, {
    STRIPE_WEBHOOK_SECRET: signingSecret,
    STRIPE_SECRET_KEY: "unused-local-placeholder",
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
  });
  assert.equal((await s.webhook.POST(request(signedHeader))).status, 500);
  assert.equal(s.verify.mock.callCount(), 1);
  s.noPrivilegedClients();
});

test("staging and previews reject webhooks and checkout before reading or using credentials", async t => {
  for (const scope of [
    { UNIMALIA_DEPLOYMENT_MODE: "staging" },
    { VERCEL_ENV: "preview" },
    { VERCEL_TARGET_ENV: "staging" },
  ]) {
    const s = setup(t, { ...scope, STRIPE_WEBHOOK_SECRET: signingSecret });
    assert.equal((await s.webhook.POST(request(signedHeader))).status, 403);
    assert.equal((await s.checkout.POST(new Request("http://localhost/api/billing/checkout", { method: "POST" }))).status, 403);
    assert.equal(s.verify.mock.callCount(), 0);
    s.noPrivilegedClients();
  }
});
