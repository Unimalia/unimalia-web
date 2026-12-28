import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
const read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
const {outputText}=ts.transpileModule(read("src/lib/notifications/push-policy.ts"),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});
const {validPushEndpoint}=await import("data:text/javascript;base64,"+Buffer.from(outputText).toString("base64"));
test("push endpoints allow only known HTTPS provider hosts",()=>{
 for(const value of ["https://fcm.googleapis.com/fcm/send/a","https://updates.push.services.mozilla.com/wpush/v2/x","https://web.push.apple.com/Q"])assert.equal(validPushEndpoint(value),true);
 for(const value of ["http://fcm.googleapis.com/fcm/send/a","https://127.0.0.1/a","https://fcm.googleapis.com.evil.example/a","https://fcm.googleapis.com:444/a","https://evil.example","https://user@fcm.googleapis.com/a","https://push.apple.com.evil.example/a"])assert.equal(validPushEndpoint(value),false);
});
test("worker does not cache or render push payload",()=>{const sw=read("public/unimalia-sw.js");assert.ok(!/event\.data|caches\.open|addEventListener\(["']fetch/.test(sw));assert.match(sw,/showNotification\("UNIMALIA"/);});
test("push opt-in and withdrawal remain account scoped",()=>{const api=read("src/app/api/push/route.ts");assert.match(api,/body\.optIn!==true/);assert.match(api,/sameOrigin\(req\)/);assert.match(api,/eq\("user_id",user\.id\)/);assert.match(read("src/lib/notifications/web-push.ts"),/UNIMALIA_WEB_PUSH_ENABLED!=="true"/);});
test("adoption favorites remain local and are explicitly not applications",()=>{assert.match(read("src/app/adotta/_components/save-adoption.tsx"),/localStorage\.setItem/);assert.match(read("src/app/adotta/percorso/space.tsx"),/non è una candidatura/);});
