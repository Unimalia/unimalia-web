import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInThisContext } from "node:vm";
import ts from "typescript";
const { outputText } = ts.transpileModule(readFileSync(new URL("../middleware.ts",import.meta.url),"utf8"),
  {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
const load=runInThisContext(`(function(exports,require,process,crypto){${outputText}\n})`);
const boundary = {};
const boundaryText = ts.transpileModule(readFileSync(new URL("../src/lib/security/request-boundary.ts", import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
new Function("exports",boundaryText)(boundary);
const local="http://127.0.0.1:54321";
const staging={UNIMALIA_DEPLOYMENT_MODE:"staging",NEXT_PUBLIC_SUPABASE_URL:local,SUPABASE_URL:local};
function csp(url,env) {
  const exports={};
  load(exports,name=>{
    if(name==="./src/lib/security/request-boundary")return boundary;
    assert.equal(name,"next/server");
    return {NextResponse:{next:()=>new Response(null),json:(data,options)=>Response.json(data,options)}};
  },{env},{getRandomValues:b=>b.fill(0)});
  return exports.middleware({nextUrl:new URL(url),headers:new Headers()}).headers.get("content-security-policy");
}
function checkStrict(h) {
  assert.ok(h.includes("default-src 'none'"));
  assert.ok(h.includes("script-src-attr 'none'"));
  assert.ok(h.includes("frame-ancestors 'none'"));
  assert.ok(h.includes("object-src 'none'"));
}
for(const port of [3100,3101]) {
  test("explicit local staging allows only configured local Supabase on "+port,()=>{
    const h=csp("http://127.0.0.1:"+port+"/professionisti/login",staging);
    checkStrict(h);
    const connect=h.split(";").find(x=>x.trim().startsWith("connect-src")).trim().split(/\s+/);
    assert.deepEqual(connect.filter(x=>x.includes("127.0.0.1")), [local,"ws://127.0.0.1:54321"]);
    assert.ok(!h.includes("upgrade-insecure-requests"));
  });
}
const scenarios=[
  ["production host","https://unimalia.it/login",staging],
  ["public deployment","http://127.0.0.1:3100/login",{...staging,UNIMALIA_DEPLOYMENT_MODE:"production"}],
  ["missing staging marker","http://127.0.0.1:3100/login",{...staging,UNIMALIA_DEPLOYMENT_MODE:undefined}],
  ["cloud preview","http://127.0.0.1:3100/login",{...staging,VERCEL_ENV:"preview"}],
  ["cloud marker","http://127.0.0.1:3100/login",{...staging,VERCEL:"1"}],
  ["cloud target","http://127.0.0.1:3100/login",{...staging,VERCEL_TARGET_ENV:"staging"}],
  ["different public URL","http://127.0.0.1:3100/login",{...staging,NEXT_PUBLIC_SUPABASE_URL:"https://synthetic.supabase.co"}],
  ["different server URL","http://127.0.0.1:3100/login",{...staging,SUPABASE_URL:"https://synthetic.supabase.co"}],
  ["other local port","http://127.0.0.1:3200/login",staging],
  ["other host","http://localhost:3100/login",staging],
  ["https local","https://127.0.0.1:3100/login",staging],
  ["missing config","http://127.0.0.1:3100/login",{}]
];
for(const [name,url,env] of scenarios) {
  test(name+" preserves normal CSP",()=>{
    const h=csp(url,env);
    assert.equal(h,csp("https://unimalia.it/login",{}));
    checkStrict(h); assert.ok(!h.includes("127.0.0.1")); assert.ok(h.includes("upgrade-insecure-requests"));
  });
}
