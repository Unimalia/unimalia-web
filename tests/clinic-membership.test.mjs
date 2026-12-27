import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInThisContext } from "node:vm";
import ts from "typescript";
const { outputText } = ts.transpileModule(readFileSync(new URL("../src/lib/professionisti/org.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const load = runInThisContext(`(function(exports, require) { ${outputText}\n})`);
function setup(members, error = null) {
  const tables = {
    professional_profiles: [{user_id: "vet-a", organization_id: "clinic-a"}],
    organizations: [{id: "clinic-a"}, {id: "clinic-b"}],
    organization_members: members,
  };
  const exports = {};
  const admin = {
    from(table) {
      let rows = tables[table];
      assert.ok(rows, "Unexpected table");
      const query = {
        select() { return query; },
        eq(key, value) { rows = rows.filter(row => row[key] === value); return query; },
        in(key, values) { rows = rows.filter(row => values.includes(row[key])); return query; },
        async maybeSingle() { return { data: rows[0] ?? null, error: table === "organization_members" ? error : null }; },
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
const active = {user_id: "vet-a", organization_id: "clinic-a", status: "active", role: "vet"};
test("active membership permits its own clinic", async () => {
  assert.equal(await setup([active])("vet-a"), "clinic-a");
});
test("rejects cross-clinic and cross-user memberships", async () => {
  assert.equal(await setup([{...active, organization_id: "clinic-b"}, {...active, user_id: "vet-b"}])("vet-a"), null);
});
test("rejects suspended, invited, unknown-role, and absent membership", async () => {
  for (const members of [[], [{...active, status: "suspended"}], [{...active, status: "invited"}], [{...active, role: "unknown"}]]) {
    assert.equal(await setup(members)("vet-a"), null);
  }
});
test("membership query failure does not silently grant access", async () => {
  await assert.rejects(() => setup([active], new Error("test error"))("vet-a"), /test error/);
});
