import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInThisContext } from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../src/lib/server/memberships.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
const load = runInThisContext(`(function(exports, require) { ${outputText}\n})`);
const base = { user_id: "vet-a", organization_id: "clinic-a", role: "vet", active: true, is_default_validator: true, organizations: { id: "clinic-a", name: "Clinic A" } };
function setup(input, { user = { id: "vet-a" }, error = null } = {}) {
  const exports = {};
  let rows = input;
  const client = {
    auth: { getUser: async () => ({ data: { user }, error: null }) },
    from(table) {
      assert.equal(table, "organization_members");
      return {
        select(columns) {
          assert.equal(columns.replace(/\s/g, ""), "organization_id,role,active,organizations(id,name)");
          return {
            eq(key, value) {
              assert.equal(key, "user_id");
              assert.equal(value, "vet-a");
              rows = rows.filter(r => r.user_id === value);
              return { async order(key, options) {
                assert.equal(key, "organization_id");
                assert.equal(options.ascending, true);
                return { data: rows, error };
              } };
            },
          };
        },
      };
    },
  };
  load(exports, name => {
    if (name === "server-only") return {};
    if (name === "@/lib/supabase/server") return { createClient: async () => client };
    if (name === "@/lib/server/session") return { getCurrentUserEmailOrThrow: async () => "test@example.invalid" };
    throw new Error(`Unexpected dependency ${name}`);
  });
  return exports.getUserMemberships;
}
test("real boolean active and nested organization map correctly, not default validator", async () => {
  const result = await setup([base])();
  assert.deepEqual(result, [{organizationId: "clinic-a", organizationName: "Clinic A", memberRole: "vet", status: "active", isDefault: false}]);
});
test("inactive and non-boolean active values cannot authorize", async () => {
  for (const value of [false, null, "true"]) {
    const [row] = await setup([{...base, active: value}])();
    assert.equal(row.status, "suspended");
  }
});
test("rejects foreign users, unknown roles, broken and duplicate organizations", async () => {
  for (const rows of [[{...base, user_id: "vet-b"}], [{...base, role: "unknown"}], [{...base, role: null}], [{...base, organizations: null}], [{...base, organizations: {id: "clinic-b", name: "Clinic B"}}], [base, {...base, active: false}]]) {
    assert.deepEqual(await setup(rows)(), []);
  }
});
test("accepts the array relation shape used by some Supabase relationships", async () => {
  assert.equal((await setup([{...base, organizations: [base.organizations]}])())[0].status, "active");
});
test("requires authentication and propagates membership query errors", async () => {
  await assert.rejects(setup([base], { user: null }), /UNAUTHORIZED/);
  await assert.rejects(setup([base], { error: new Error("bad schema") }), /MEMBERSHIP_QUERY_FAILED/);
});
