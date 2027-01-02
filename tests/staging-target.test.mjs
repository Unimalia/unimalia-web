import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const { outputText } = ts.transpileModule(
  readFileSync(new URL("../e2e/helpers/staging-target.ts", import.meta.url), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.ESNext } },
);
const { isolatedE2ETarget, isolatedLocalServerCommand } = await import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"));
const local = {
  E2E_STAGING_CONFIRMED: "synthetic-only",
  E2E_BASE_URL: "http://localhost:3000",
  E2E_STAGING_SUPABASE_URL: "http://127.0.0.1:54321",
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
  SUPABASE_URL: "http://127.0.0.1:54321",
};
const stage = {
  ...local,
  E2E_BASE_URL: "https://staging.unimalia.it",
  E2E_STAGING_SUPABASE_URL: "https://ltlyshfgeeodbuhcgaba.supabase.co",
  NEXT_PUBLIC_SUPABASE_URL: "https://ltlyshfgeeodbuhcgaba.supabase.co",
  SUPABASE_URL: "https://ltlyshfgeeodbuhcgaba.supabase.co",
};

test("E2E defaults fail closed without explicit staging confirmation", () => {
  assert.throws(() => isolatedE2ETarget({}), /disabled/);
  assert.throws(() => isolatedE2ETarget({...local, E2E_STAGING_CONFIRMED: ""}), /disabled/);
  assert.throws(() => isolatedE2ETarget({...local, E2E_BASE_URL: undefined}), /required/);
});
test("local and dedicated remote staging targets are accepted", () => {
  assert.deepEqual(isolatedE2ETarget(local), { baseURL: "http://localhost:3000", local: true });
  assert.deepEqual(isolatedE2ETarget(stage), { baseURL: "https://staging.unimalia.it", local: false });
});
test("production aliases, arbitrary previews, redirects disguised as URLs and credentials are rejected", () => {
  for (const url of ["https://unimalia.it", "https://www.unimalia.it", "https://unimalia-web.vercel.app",
    "https://staging.unimalia.it.example.com", "https://staging.unimalia.it/path", "http://staging.unimalia.it",
    "https://user:pass@staging.unimalia.it", "https://staging.unimalia.it:444"]) {
    assert.throws(() => isolatedE2ETarget({...stage, E2E_BASE_URL: url}));
  }
});
test("production, mismatched and unavailable Supabase settings reject E2E", () => {
  const prod = "https://pypyiowibataqzrpzrzo.supabase.co";
  assert.throws(() => isolatedE2ETarget({...stage, E2E_STAGING_SUPABASE_URL: prod, NEXT_PUBLIC_SUPABASE_URL: prod, SUPABASE_URL: prod}), /production/);
  assert.throws(() => isolatedE2ETarget({...stage, NEXT_PUBLIC_SUPABASE_URL: prod}), /does not match/);
  assert.throws(() => isolatedE2ETarget({...stage, SUPABASE_URL: undefined}), /required/);
  assert.throws(() => isolatedE2ETarget({...local, E2E_BASE_URL: stage.E2E_BASE_URL}), /local Supabase/);
});

test("local E2E binds only the declared loopback host", () => {
  const env = {...local, UNIMALIA_DEPLOYMENT_MODE: "staging"};
  for (const [url, host, port] of [["http://127.0.0.1:3101","127.0.0.1","3101"], ["http://localhost:3000","localhost","3000"], ["http://[::1]:3101","::1","3101"]]) {
    const target = isolatedE2ETarget({...env, E2E_BASE_URL:url});
    assert.equal(isolatedLocalServerCommand(target, env), "npm run dev -- --hostname " + host + " --port " + port);
  }
  assert.throws(() => isolatedLocalServerCommand(isolatedE2ETarget(local), local), /explicit staging/);
  assert.throws(() => isolatedLocalServerCommand({baseURL:"http://0.0.0.0:3101",local:true}, env), /loopback/);
  assert.throws(() => isolatedLocalServerCommand(isolatedE2ETarget(stage), env), /loopback/);
});
test("local E2E blocks outbound integration configuration before starting the server", () => {
  const env = {...local, UNIMALIA_DEPLOYMENT_MODE:"staging"};
  const target = isolatedE2ETarget(env);
  for(const key of ["RESEND_API_KEY","STRIPE_SECRET_KEY","CLOUDFLARE_R2_ACCESS_KEY_ID","AWS_ACCESS_KEY_ID","IMAGING_AWS_ACCESS_KEY_ID","SENTRY_AUTH_TOKEN","NEXT_PUBLIC_SENTRY_DSN"]) {
    assert.throws(() => isolatedLocalServerCommand(target, {...env,[key]:"synthetic-not-a-secret"}), /External integration configured/);
  }
});

test("remote E2E rejects every unverified Supabase project or origin", () => {
  for (const url of ["https://syntheticproject.supabase.co", "https://ltlyshfgeeodbuhcgaba.supabase.co:444", "https://ltlyshfgeeodbuhcgaba.supabase.co.example.test"]) {
    assert.throws(() => isolatedE2ETarget({...stage, E2E_STAGING_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_URL: url}), /verified dedicated staging/);
  }
});
test("local E2E cannot accidentally use the cloud staging database", () => {
  for (const url of [stage.E2E_STAGING_SUPABASE_URL, "https://syntheticproject.supabase.co"]) {
    assert.throws(() => isolatedE2ETarget({...local, E2E_STAGING_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_URL: url}), /local Supabase/);
  }
});
