import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { runInThisContext } from "node:vm";
import { NextResponse } from "next/server.js";
import ts from "typescript";

function compile(relativePath) {
  const filename = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  const { outputText } = ts.transpileModule(readFileSync(filename, "utf8"), {
    fileName: filename,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  return runInThisContext(`(function (exports, require, process) { ${outputText}\n})`);
}

const loadRoute = compile("src/app/api/clinic/imaging/multipart/sign/route.ts");
const loadPartUrl = compile("src/app/api/clinic/imaging/multipart/part-url/route.ts");
const loadGrantCheck = compile("src/lib/server/requireOwnerOrGrant.ts");
const bearer = {};
compile("src/lib/server/bearer.ts")(bearer);

const session = {
  animal_id: "animal-test",
  created_by_user_id: "user-test",
  storage_key: "test/imaging/object",
  status: "initiated",
  total_parts: 2,
};

function setup(t, overrides = {}) {
  const syntheticUrl = "https://storage.invalid/signed-part";
  const getUser = t.mock.fn(async () => ({
    data: { user: overrides.invalidToken ? null : { id: "user-test" } },
    error: overrides.invalidToken ? new Error("Invalid token") : null,
  }));
  const supabase = { auth: { getUser } };
  const lookup = t.mock.fn(async () => ({
    data: overrides.missing ? null : { ...session, ...overrides.session },
    error: overrides.sessionError ?? null,
  }));
  const eq = t.mock.fn(() => ({ maybeSingle: lookup, single: lookup }));
  const select = t.mock.fn(() => ({ eq }));
  const from = t.mock.fn(() => ({ select }));
  const grant = t.mock.fn(overrides.checkGrant ?? (async () => ({ ok: !overrides.denyGrant })));
  const sign = t.mock.fn(async () => ({ url: syntheticUrl }));
  const route = {};
  const partUrl = {};
  const dependencies = {
    "next/server": { NextResponse },
    "@supabase/supabase-js": { createClient: () => supabase },
    "@/lib/server/bearer": bearer,
    "@/lib/server/requireOwnerOrGrant": { requireOwnerOrGrant: grant },
    "@/lib/supabase/server": { supabaseAdmin: () => ({ from }) },
    "@/lib/storage": { createSignedUploadUrl: sign },
  };

  function resolve(name) {
    assert.ok(Object.hasOwn(dependencies, name), `Unexpected import: ${name}`);
    return dependencies[name];
  }
  const process = {
    env: {
      NEXT_PUBLIC_SUPABASE_URL: "https://supabase.invalid",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-only",
    },
  };
  loadRoute(route, resolve, process);
  loadPartUrl(partUrl, resolve, process);

  function request({ token = "test-token", body = { sessionId: "session-test", partNumber: 1 } } = {}) {
    return route.POST(new Request("http://localhost/api/clinic/imaging/multipart/sign", {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: JSON.stringify(body),
    }));
  }

  function requestPartUrl() {
    const url = new URL("http://localhost/api/clinic/imaging/multipart/part-url");
    url.search = new URLSearchParams({
      uploadId: "upload-test",
      key: session.storage_key,
      partNumber: "1",
    });
    return partUrl.GET(new Request(url, { headers: { Authorization: "Bearer test-token" } }));
  }

  return { request, requestPartUrl, getUser, from, eq, grant, sign, supabase, syntheticUrl };
}

test("signs a part for the authenticated session creator with upload permission", async (t) => {
  const { request, getUser, from, eq, grant, sign, supabase, syntheticUrl } = setup(t);
  const response = await request();
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    ok: true,
    data: { url: syntheticUrl, path: "test/imaging/object.part1" },
  });
  assert.deepEqual(getUser.mock.calls[0].arguments, ["test-token"]);
  assert.deepEqual(from.mock.calls[0].arguments, ["clinic_imaging_upload_sessions"]);
  assert.deepEqual(eq.mock.calls[0].arguments, ["id", "session-test"]);
  assert.deepEqual(grant.mock.calls[0].arguments, [supabase, "user-test", "animal-test", "upload"]);
  assert.equal(sign.mock.callCount(), 1);
  assert.equal(sign.mock.calls[0].arguments[0].path, "test/imaging/object.part1");
});

const deniedRequests = [
  { title: "missing bearer token", input: { token: null }, status: 401, lookups: 0 },
  { title: "invalid bearer token", overrides: { invalidToken: true }, status: 401, lookups: 0 },
  { title: "invalid part number", input: { body: { sessionId: "session-test", partNumber: 1.5 } }, status: 400, lookups: 0 },
  { title: "unknown session", overrides: { missing: true }, status: 404 },
  { title: "session belonging to another user", overrides: { session: { created_by_user_id: "other-user" } }, status: 403, grantChecks: 0 },
  { title: "missing upload permission", overrides: { denyGrant: true }, status: 403, grantChecks: 1 },
  { title: "completed session", overrides: { session: { status: "completed" } }, status: 400 },
  { title: "aborted session", overrides: { session: { status: "aborted" } }, status: 400 },
  { title: "part beyond session limit", input: { body: { sessionId: "session-test", partNumber: 3 } }, status: 400 },
  { title: "session lookup failure", overrides: { sessionError: new Error("Synthetic database error") }, status: 500 },
];

for (const { title, overrides, input, status, lookups = 1, grantChecks } of deniedRequests) {
  test(`rejects ${title} without signing`, async (t) => {
    const { request, from, grant, sign } = setup(t, overrides);
    const response = await request(input);
    assert.equal(response.status, status);
    assert.equal(from.mock.callCount(), lookups);
    if (grantChecks !== undefined) {
      assert.equal(grant.mock.callCount(), grantChecks);
    }
    assert.equal(sign.mock.callCount(), 0);
    assert.equal(Object.hasOwn(await response.json(), "data"), false);
  });
}

test("both multipart endpoints stop signing the same session after grant revocation", async (t) => {
  const grantRow = {
    grantee_type: "user",
    grantee_id: session.created_by_user_id,
    status: "active",
    scope_upload: true,
    revoked_at: null,
  };
  const rows = {
    animals: { owner_id: "another-user" },
    animal_access_grants: [grantRow],
  };
  const grantDependencies = {
    "@/lib/supabase/server": {
      supabaseAdmin: () => ({
        from(table) {
          assert.ok(Object.hasOwn(rows, table));
          const query = {
            select: () => query,
            eq: (field, value) => {
              assert.equal(field, table === "animals" ? "id" : "animal_id");
              assert.equal(value, session.animal_id);
              return query;
            },
            single: async () => ({ data: rows[table] }),
            returns: async () => ({ data: rows[table] }),
          };
          return query;
        },
      }),
    },
    "@/lib/professionisti/org": { getProfessionalOrgId: async () => null },
  };
  const helper = {};
  loadGrantCheck(helper, (name) => {
    assert.ok(Object.hasOwn(grantDependencies, name), `Unexpected import: ${name}`);
    return grantDependencies[name];
  });
  const { request, requestPartUrl, grant, sign, syntheticUrl } = setup(t, {
    checkGrant: helper.requireOwnerOrGrant,
  });

  const signed = await request();
  assert.equal(signed.status, 200);
  assert.deepEqual(await signed.json(), {
    ok: true,
    data: { url: syntheticUrl, path: "test/imaging/object.part1" },
  });
  const signedPart = await requestPartUrl();
  assert.equal(signedPart.status, 200);
  assert.deepEqual(await signedPart.json(), {
    ok: true,
    url: syntheticUrl,
    path: "test/imaging/object.part1",
    partNumber: 1,
  });
  assert.equal(sign.mock.callCount(), 2);

  grantRow.revoked_at = "2026-01-01T00:00:00Z";
  for (const send of [request, requestPartUrl]) {
    const denied = await send();
    assert.equal(denied.status, 403);
    assert.deepEqual(await denied.json(), { error: "Forbidden" });
    assert.equal(sign.mock.callCount(), 2);
  }
  assert.equal(grant.mock.callCount(), 4);
});
