import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInThisContext } from "node:vm";
import ts from "typescript";

function compile(path) {
  const { outputText } = ts.transpileModule(readFileSync(new URL("../" + path, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  });
  return runInThisContext(`(function(exports, require, process, Date) { ${outputText}\n})`);
}
const today = "2026-12-28";
class FixedDate extends Date {
  constructor(...args) { super(...(args.length ? args : [today + "T12:00:00Z"])); }
}
const secret = "synthetic-cron-test-only";
const reminder = { id:"synthetic-reminder", animal_id:"synthetic-animal", title:"<b>synthetic</b>", kind:"visit",
  due_date:"2026-12-28", remind_days_before:0, recipient_email:"owner@example.test", status:"scheduled" };
function setup({env={}, rows=[reminder], delivery="ok", update="ok", readError=false}={}) {
  const calls = [];
  const db = {
    from(table) {
      assert.equal(table, "animal_reminders");
      const filters = {};
      let operation = "read";
      const result = () => operation === "read" ?
        {data: rows.filter(r => r.status === filters.status), error: readError ? {message:"synthetic"} : null} :
        {data: update === "zero" ? null : {id: filters.id}, error: update === "error" ? {message:"synthetic"} : null};
      const q = {
        select() { return q; },
        eq(key,value) { filters[key]=value; return q; },
        update(payload) { operation="update"; calls.push(["update", payload, filters]); return q; },
        async maybeSingle() { if (update === "throw") throw new Error("synthetic"); return result(); },
        then(resolve) { resolve(result()); }
      };
      return q;
    }
  };
  const resend = { emails:{async send(payload, options) {
    calls.push(["send",payload,options]);
    if (delivery === "throw") throw new Error("synthetic");
    return delivery === "error" ? {data:null,error:{message:"synthetic"}} :
      delivery === "missing-id" ? {data:{},error:null} : {data:{id:"synthetic-email"},error:null};
  }}};
  const process = {env:{CRON_SECRET:secret,SUPABASE_URL:"http://127.0.0.1:54321",SUPABASE_SERVICE_ROLE_KEY:"unused-mock-only",...env}};
  const deployment = {}, route = {};
  compile("src/lib/seo/deployment.ts")(deployment,()=>{throw new Error("unexpected import");},process,FixedDate);
  const imports = {"@supabase/supabase-js":{createClient(){calls.push(["client"]);return db;}},
    "@/lib/email/resend":{resend,EMAIL_FROM_NO_REPLY:"sender@example.test"},
    "@/lib/seo/deployment":deployment, "@/lib/notifications/web-push":{pushPublicKey:()=>null,notifyOwnerDevice:()=>{throw new Error("disabled push called")}}};
  compile("src/app/api/cron/daily/route.ts")(route,name=>{assert.ok(Object.hasOwn(imports,name));return imports[name];},process,FixedDate);
  return {calls,run: (header=secret) => route.POST(new Request("http://127.0.0.1/synthetic",{method:"POST",headers:{"x-cron-secret":header}}))};
}
test("wrong cron authorization blocks all operations", async () => {
  const s=setup(); assert.equal((await s.run("invalid")).status,401); assert.deepEqual(s.calls,[]);
});
for (const env of [{UNIMALIA_DEPLOYMENT_MODE:"staging"},{VERCEL_ENV:"preview"},{VERCEL_TARGET_ENV:"development"}]) {
  test("non-public deployment blocks cron before clients: "+Object.keys(env)[0], async () => {
    const s=setup({env}); assert.equal((await s.run()).status,403); assert.deepEqual(s.calls,[]);
  });
}
for (const delivery of ["error","missing-id","throw"]) {
  test("unconfirmed provider acceptance never marks sent: "+delivery, async () => {
    const s=setup({delivery}); const r=await s.run(); const b=await r.json();
    assert.equal(r.status,502); assert.equal(b.ok,false); assert.equal(b.animalSent,0); assert.equal(b.animalFailed,1);
    assert.ok(!s.calls.some(([op])=>op==="update"));
  });
}
for (const update of ["error","zero","throw"]) {
  test("accepted email but failed persistence is reported: "+update, async () => {
    const s=setup({update}); const r=await s.run(); const b=await r.json();
    assert.equal(r.status,502); assert.equal(b.animalSent,0); assert.equal(b.animalUnconfirmed,1);
  });
}
test("confirmed provider acceptance plus persisted status counts once", async () => {
  const s=setup(); const r=await s.run(); const b=await r.json();
  assert.equal(r.status,200); assert.equal(b.animalSent,1); assert.equal(b.animalFailed,0);
  const send=s.calls.find(([op])=>op==="send"); assert.equal(send[1].html,undefined);
  assert.equal(send[2].idempotencyKey,"animal-reminder/synthetic-reminder/2026-12-28");
  const update=s.calls.find(([op])=>op==="update");
  assert.deepEqual(update[2],{id:"synthetic-reminder",status:"scheduled"});
});
test("same-day retries reuse the idempotency key", async () => {
  const s=setup(); await s.run(); await s.run();
  const keys=s.calls.filter(([op])=>op==="send").map(c=>c[2]?.idempotencyKey);
  assert.equal(keys.length,2); assert.ok(keys[0]); assert.equal(keys[0],keys[1]);
});
test("future or cancelled reminders are not sent", async () => {
  const s=setup({rows:[{...reminder,due_date:"2026-12-29"},{...reminder,status:"cancelled"}]});
  const r=await s.run(); const b=await r.json(); assert.equal(r.status,200);
  assert.equal(b.animalSent,0); assert.equal(b.animalSkipped,1); assert.ok(!s.calls.some(([op])=>op==="send"));
});
test("read failure returns error without sending", async () => {
  const s=setup({readError:true}); assert.equal((await s.run()).status,500);
  assert.ok(!s.calls.some(([op])=>op==="send"));
});
