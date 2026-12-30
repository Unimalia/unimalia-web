import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInThisContext } from "node:vm";
import ts from "typescript";

const animal = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const reminder = "33333333-3333-4333-8333-333333333333";
const actions = ["create", "list", "cancel"];
function compile(path) {
  const { outputText } = ts.transpileModule(readFileSync(new URL("../" + path, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  });
  return runInThisContext(`(function(exports, require) { ${outputText}\n})`);
}
function setup(user, { foreign = false, lookupError = false, authError = false, updateDenied = false } = {}) {
  const calls = [];
  const db = {
    auth: { async getUser() { return { data: { user }, error: authError ? new Error("synthetic") : null }; } },
    from(table) {
      calls.push(["from", table]);
      let operation = "read";
      const filters = {};
      const q = {
        select() { return q; },
        eq(key, value) { filters[key] = value; return q; },
        neq() { return q; },
        order() { return q; },
        insert(payload) { operation = "insert"; calls.push(["insert", table, payload]); return q; },
        update() { operation = "update"; calls.push(["update", table]); return q; },
        async maybeSingle() {
          if (operation === "update") { calls.push(["update-filters", { ...filters }]); return { data: updateDenied ? null : { id: reminder }, error: null }; }
          if (table === "animals") return { data: !foreign && filters.owner_id === user?.id && filters.id === animal ? { id: animal } : null, error: lookupError ? new Error("synthetic") : null };
          return { data: { animal_id: foreign ? other : animal }, error: lookupError ? new Error("synthetic") : null };
        },
        async single() { return { data: { id: reminder }, error: null }; },
        async returns() { calls.push(["list", table]); return { data: [], error: null }; },
        then(resolve) { calls.push([operation + "-filters", { ...filters }]); resolve({ error: null }); }
      };
      return q;
    }
  };
  const helper = {}, validators = {};
  const imports = {
    "next/server": { NextResponse: { json: (body, options) => Response.json(body, options) } },
    "@/lib/supabase/server": {
      createServerSupabaseClient: async () => db,
      supabaseAdmin: () => { calls.push(["admin"]); return db; }
    },
    "@/lib/supabaseAdmin": { supabaseAdmin: () => { calls.push(["admin"]); return db; } },
    "@/lib/server/requireReminderOwner": helper,
    "@/lib/server/validators": validators
  };
  const resolve = name => { assert.ok(Object.hasOwn(imports, name)); return imports[name]; };
  compile("src/lib/server/requireReminderOwner.ts")(helper, resolve);
  compile("src/lib/server/validators.ts")(validators, resolve);
  return { calls, async run(action, body = action === "cancel" ? { id: reminder } : { animalId: animal, title: "Synthetic only" }) {
    const route = {};
    compile("src/app/api/reminders/" + action + "/route.ts")(route, resolve);
    return route.POST(new Request("http://127.0.0.1/synthetic", { method:"POST", body:JSON.stringify(body) }));
  }};
}
for (const action of actions) {
  test(action + ": anonymous caller denied before data access", async () => {
    const s = setup(null);
    assert.equal((await s.run(action)).status, 401);
    assert.deepEqual(s.calls, []);
  });
  test(action + ": authentication error fails closed", async () => {
    const s = setup({ id:"synthetic" }, { authError:true });
    assert.equal((await s.run(action)).status, 401);
    assert.deepEqual(s.calls, []);
  });
  test(action + ": another owner's animal denied", async () => {
    const s = setup({ id:"synthetic" }, { foreign:true });
    assert.equal((await s.run(action)).status, 403);
    assert.ok(!s.calls.some(([op]) => ["admin","insert","update","list"].includes(op)));
  });
  test(action + ": authorization lookup error fails closed", async () => {
    const s = setup({ id:"synthetic" }, { lookupError:true });
    assert.equal((await s.run(action)).status, 403);
    assert.ok(!s.calls.some(([op]) => ["admin","insert","update","list"].includes(op)));
  });
  test(action + ": authenticated owner uses only session client", async () => {
    const s = setup({ id:"synthetic" });
    assert.equal((await s.run(action)).status, 200);
    assert.ok(!s.calls.some(([op]) => op === "admin"));
    assert.ok(s.calls.some(([op]) => op === (action === "create" ? "insert" : action === "list" ? "list" : "update")));
    if (action === "cancel") assert.deepEqual(s.calls.find(([op]) => op === "update-filters")[1], { id:reminder, animal_id:animal });
  });
  test(action + ": malformed identifier rejected before data access", async () => {
    const s = setup({ id:"synthetic" });
    assert.equal((await s.run(action, action === "cancel" ? { id:"bad" } : { animalId:"bad" })).status, 400);
    assert.deepEqual(s.calls, []);
  });
}

test("cancel: zero rows updated by RLS is not success", async () => {
  const s = setup({ id:"synthetic" }, { updateDenied:true });
  assert.equal((await s.run("cancel")).status, 403);
});

for (const action of actions) {
  test(action + ": trusted veterinarian who is not owner cannot use personal reminder API", async () => {
    const s = setup({ id:"synthetic-vet", app_metadata:{is_vet:true} }, { foreign:true });
    assert.equal((await s.run(action)).status,403);
    assert.ok(!s.calls.some(([op]) => ["admin","insert","update","list"].includes(op)));
  });
}
for (const field of ["due_date","dueDate"]) {
  test("create: accepts date field "+field, async () => {
    const s = setup({ id:"synthetic" });
    assert.equal((await s.run("create", { animalId:animal, title:"Synthetic", [field]:"2027-01-15" })).status,200);
    assert.equal(s.calls.find(([op])=>op==="insert")[2].due_date,"2027-01-15");
  });
}
