import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInThisContext } from "node:vm";
import ts from "typescript";
const { outputText } = ts.transpileModule(readFileSync(new URL("../src/lib/professionisti/org.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const load = runInThisContext(`(function(exports, require) { ${outputText}\n})`);
// Model the deployed database schema, not the application's assumptions.
const schema = {
  professional_profiles: ["user_id", "organization_id"],
  organizations: ["id"],
  organization_members: ["id", "organization_id", "user_id", "display_name", "role", "is_default_validator", "active", "created_at", "updated_at"],
};
function setup(members, error = null, profiles = [{user_id: "vet-a", organization_id: "clinic-a"}]) {
  const tables = {
    professional_profiles: profiles,
    organizations: [{id: "clinic-a"}, {id: "clinic-b"}],
    organization_members: members,
  };
  const exports = {};
  const admin = {
    from(table) {
      let rows = tables[table];
      assert.ok(rows, "Unexpected table");
      const query = {
        select(columns) { for (const key of columns.split(",").map(x => x.trim())) assert.ok(schema[table].includes(key), `Unknown column ${table}.${key}`); return query; },
        eq(key, value) { assert.ok(schema[table].includes(key), `Unknown column ${table}.${key}`); rows = rows.filter(row => row[key] === value); return query; },
        in(key, values) { assert.ok(schema[table].includes(key), `Unknown column ${table}.${key}`); rows = rows.filter(row => values.includes(row[key])); return query; },
        async maybeSingle() { return { data: rows[0] ?? null, error: rows.length > 1 ? new Error("Multiple rows") : table === "organization_members" ? error : null }; },
      };
      return query;
    },
  };
  load(exports, name => {
    if (name === "server-only") return {};
    assert.equal(name, "@/lib/supabase/server");
    return { supabaseAdmin: () => admin };
  });
  return exports.getProfessionalOrgId;
}
const active = {user_id: "vet-a", organization_id: "clinic-a", active: true, role: "vet"};
test("active membership permits its own clinic", async () => {
  assert.equal(await setup([active])("vet-a"), "clinic-a");
});
test("rejects cross-clinic and cross-user memberships", async () => {
  assert.equal(await setup([{...active, organization_id: "clinic-b"}, {...active, user_id: "vet-b"}])("vet-a"), null);
});
test("rejects inactive, null, unknown-role, and absent membership", async () => {
  for (const members of [[], [{...active, active: false}], [{...active, active: null}], [{...active, role: "unknown"}]]) {
    assert.equal(await setup(members)("vet-a"), null);
  }
});
test("membership query failure does not silently grant access", async () => {
  await assert.rejects(() => setup([active], new Error("test error"))("vet-a"), /test error/);
});

test("rejects orphaned and missing profiles even if a member row exists", async () => {
  assert.equal(await setup([active], null, [])("vet-a"), null);
  assert.equal(await setup([active], null, [{user_id: "vet-a", organization_id: "missing"}])("vet-a"), null);
});
test("duplicate active memberships fail closed", async () => {
  await assert.rejects(() => setup([active, active])("vet-a"), /Multiple rows/);
});
test("dashboard uses the deployed active column and filters by signed-in user and veterinary role", () => {
  const page = readFileSync(new URL("../src/app/professionisti/page.tsx", import.meta.url), "utf8");
  const membershipQuery = page.match(/\.from\("organization_members"\)[\s\S]*?;/)?.[0];
  assert.ok(membershipQuery);
  assert.match(membershipQuery, /\.eq\("user_id", user\.id\)/);
  assert.match(membershipQuery, /\.eq\("active", true\)/);
  assert.match(membershipQuery, /\.in\("role", \["org_owner", "vet"\]\)/);
  assert.doesNotMatch(membershipQuery, /\.eq\("status"/);
});
