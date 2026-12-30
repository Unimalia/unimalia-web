import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
async function load(path) {
  const source = readFileSync(new URL("../" + path, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } });
  return import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"));
}
const { verifyChallenge, TURNSTILE_ACTIONS } = await load("src/lib/security/turnstile.ts");
const { findProtectedConversation } = await load("src/lib/security/protected-conversation.ts");
const { isSameOriginMutation, isSensitiveMutationPath } = await load("src/lib/security/request-boundary.ts");
const { minimalDataCollection, minimalErrorEvent } = await load("src/lib/security/sentry-minimal.ts");
const { isAdminUser } = await load("src/lib/adminAccess.ts");
const url = "https://example.test/api/reports/message";
const challenge = { success: true, action: TURNSTILE_ACTIONS.message, hostname: "example.test" };
test("challenge accepts only verified exact action and hostname", async () => {
  for (const [result, expected] of [[challenge,true], [{...challenge, success:"true"},false], [{...challenge, action:TURNSTILE_ACTIONS.photo},false], [{...challenge,hostname:"other.test"},false], [{success:true},false]]) {
    assert.equal(await verifyChallenge("test-token", TURNSTILE_ACTIONS.message, url, "test-secret", async (endpoint, opts) => {
      assert.equal(endpoint, "https://challenges.cloudflare.com/turnstile/v0/siteverify");
      assert.equal(opts.redirect,"error"); assert.equal(opts.body.get("response"),"test-token");
      return Response.json(result);
    }),expected);
  }
});
test("challenge fails closed for missing secret, malformed input, outage, HTTP error", async () => {
  for (const token of [null, {}, "", "x y", "x".repeat(2049)]) assert.equal(await verifyChallenge(token,TURNSTILE_ACTIONS.message,url,"test",()=>{throw new Error("unexpected network");}),false);
  assert.equal(await verifyChallenge("token",TURNSTILE_ACTIONS.message,url,undefined),false);
  assert.equal(await verifyChallenge("token",TURNSTILE_ACTIONS.message,url,"test",async()=>{throw new Error("network");}),false);
  assert.equal(await verifyChallenge("token",TURNSTILE_ACTIONS.message,url,"test",async()=>Response.json(challenge,{status:503})),false);
});
const owner = "owner_token_1234567890", requester = "requester_token_123456";
const row = { owner_token:owner,requester_token:requester,id:"conversation" };
function db(responses, calls = []) {
  return { from(table) { assert.equal(table,"report_conversations"); return { select() { return { eq(field,value) { calls.push([field,value]); return { maybeSingle:async()=>responses[field]||{data:null,error:null} }; } }; } }; } };
}
test("conversation requires a single exact role match", async()=>{
  const calls=[];
  assert.equal((await findProtectedConversation(db({owner_token:{data:row}},calls),owner)).role,"owner");
  assert.deepEqual(calls,[["owner_token",owner],["requester_token",owner]]);
  assert.equal((await findProtectedConversation(db({requester_token:{data:row}}),requester)).role,"requester");
  assert.equal(await findProtectedConversation(db({owner_token:{data:row},requester_token:{data:row}}),owner),null);
  assert.equal(await findProtectedConversation(db({owner_token:{data:row},requester_token:{error:{}}}),owner),null);
  assert.equal(await findProtectedConversation(db({owner_token:{data:row}}),requester),null);
  assert.equal(await findProtectedConversation(db({owner_token:{data:{...row,requester_token:owner}}}),owner),null);
  assert.equal(await findProtectedConversation({from(){throw new Error("must not query")}}, "invalid,filter"),null);
});
test("sensitive mutation boundary rejects cross-origin and missing browser evidence",()=>{
  const make=(headers,method="POST")=>new Request("https://example.test/api/superadmin/action",{method,headers});
  for (const [headers, expected] of [[{origin:"https://example.test"},true],[{origin:"https://evil.test"},false],[{"sec-fetch-site":"same-origin"},true],[{"sec-fetch-site":"same-site"},false],[{"sec-fetch-site":"cross-site",origin:"https://example.test"},false],[{},false],[{origin:"null"},false]]) assert.equal(isSameOriginMutation(make(headers)),expected);
  assert.equal(isSameOriginMutation(make({},"GET")),true);
  assert.equal(isSensitiveMutationPath("/api/superadmin/approve"),true);
  assert.equal(isSensitiveMutationPath("/api/profile"),true);
  assert.equal(isSensitiveMutationPath("/api/profile-public"),false);
});
test("disabled or deleted accounts cannot use trusted admin role",()=>{
  assert.equal(isAdminUser({app_metadata:{is_admin:true}}),true);
  assert.equal(isAdminUser({app_metadata:{is_admin:true,account_disabled:true}}),false);
  assert.equal(isAdminUser({app_metadata:{is_admin:true,account_deleted:true}}),false);
  assert.equal(isAdminUser({user_metadata:{is_admin:true}}),false);
});
test("telemetry only retains technical fields, not private values",()=>{
  const privateValue="secret-patient-url";
  const event={event_id:"id",request:{url:privateValue},user:{email:privateValue},extra:{token:privateValue},breadcrumbs:[{message:privateValue}],message:privateValue,exception:{values:[{type:privateValue,value:privateValue,stacktrace:{frames:[{filename:"https://example.test/"+privateValue+"/app.js",lineno:2,vars:{secret:privateValue}}]}}]}};
  const sanitized=minimalErrorEvent(event);
  assert.equal(sanitized.event_id,"id"); assert.equal(sanitized.exception.values[0].stacktrace.frames[0].filename,"app.js");
  assert.ok(!JSON.stringify(sanitized).includes(privateValue));
});
test("all report write endpoints require their own server-side challenge",()=>{
  for (const [name,action] of [["create","report"],["message","message"],["conversation-reply","reply"],["upload-photo","photo"]]) {
    const source=readFileSync(new URL("../src/app/api/reports/"+name+"/route.ts",import.meta.url),"utf8");
    assert.ok(source.includes("verifyChallenge(")); assert.ok(source.includes("TURNSTILE_ACTIONS."+action));
  }
});

test("Sentry 11 disables rich data collection explicitly in every runtime", () => {
  assert.deepEqual(minimalDataCollection, {
    userInfo: false, cookies: false, httpHeaders: false, httpBodies: [],
    urlQueryParams: false, graphQL: { document: false, variables: false },
    genAI: { inputs: false, outputs: false }, mcp: { inputs: false, outputs: false },
    databaseQueryData: false, queues: false, stackFrameVariables: false, frameContextLines: 0,
  });
  for (const path of ["sentry.edge.config.ts","sentry.server.config.ts","src/instrumentation-client.ts","src/sentry.edge.config.ts","src/sentry.server.config.ts"]) {
    const source = readFileSync(new URL("../" + path, import.meta.url), "utf8");
    assert.match(source, /dataCollection: minimalDataCollection/);
    assert.match(source, /beforeSend: minimalErrorEvent/);
    assert.match(source, /beforeBreadcrumb: \(\) => null/);
    assert.match(source, /tracesSampleRate: 0/);
    assert.doesNotMatch(source, /sendDefaultPii\s*:/);
    if (path !== "src/instrumentation-client.ts") {
      assert.match(source, /enabled: !isNonPublicDeployment\(\)/);
    }
  }
});
