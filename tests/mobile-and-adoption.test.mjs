import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
const read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
const {outputText}=ts.transpileModule(read("src/lib/notifications/push-policy.ts"),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});
const {validPushEndpoint,normalizePushProvince,parsePushPreferences}=await import("data:text/javascript;base64,"+Buffer.from(outputText).toString("base64"));
test("push endpoints allow only known HTTPS provider hosts",()=>{
 for(const value of ["https://fcm.googleapis.com/fcm/send/a","https://updates.push.services.mozilla.com/wpush/v2/x","https://web.push.apple.com/Q"])assert.equal(validPushEndpoint(value),true);
 for(const value of ["http://fcm.googleapis.com/fcm/send/a","https://127.0.0.1/a","https://fcm.googleapis.com.evil.example/a","https://fcm.googleapis.com:444/a","https://evil.example","https://user@fcm.googleapis.com/a","https://push.apple.com.evil.example/a"])assert.equal(validPushEndpoint(value),false);
});
test("worker does not cache or render push payload",()=>{const sw=read("public/unimalia-sw.js");assert.ok(!/event\.data|caches\.open|addEventListener\(["']fetch/.test(sw));assert.match(sw,/showNotification\("UNIMALIA"/);});
test("push opt-in and withdrawal remain account scoped",()=>{const api=read("src/app/api/push/route.ts");assert.match(api,/body\.optIn!==true/);assert.match(api,/sameOrigin\(req\)/);assert.match(api,/eq\("user_id",user\.id\)/);assert.match(read("src/lib/notifications/web-push.ts"),/UNIMALIA_WEB_PUSH_ENABLED!=="true"/);});
test("adoption favorites remain local and are explicitly not applications",()=>{assert.match(read("src/app/adotta/_components/save-adoption.tsx"),/localStorage\.setItem/);assert.match(read("src/app/adotta/percorso/space.tsx"),/non è una candidatura/);});

test("local-only and account-only choices are independent and fail closed",()=>{
 assert.deepEqual(parsePushPreferences({accountUpdates:false,localAlerts:true,province:" Firenze "}),{accountUpdates:false,localProvince:"firenze"});
 assert.deepEqual(parsePushPreferences({accountUpdates:true,localAlerts:false,province:"Roma"}),{accountUpdates:true,localProvince:null});
 assert.equal(parsePushPreferences({accountUpdates:false,localAlerts:false}),null);
 assert.equal(parsePushPreferences({accountUpdates:false,localAlerts:true,province:"../private"}),null);
 assert.equal(normalizePushProvince("  Reggio   Emilia "), "reggio emilia");
});
test("local digest uses verified active reports, explicit province and atomic bounded claims",()=>{
 const sql=read("scripts/web-push-staging.sql");
 assert.match(sql,/public\.reports_public p/);assert.match(sql,/r\.email_verified is true/);assert.match(sql,/d\.local_province is not null/);assert.match(sql,/for update of d skip locked/);assert.match(sql,/interval '30 minutes'/);assert.match(sql,/least\(greatest\(coalesce\(p_limit,0\),0\),30\)/);
 const sender=read("src/lib/notifications/web-push.ts");assert.match(sender,/eq\("account_updates",true\)/);assert.match(sender,/eq\("local_province",row\.local_province\)/);assert.match(sender,/eq\("consented_at",row\.consented_at\)/);
});
test("cron requires secret and only sends existing reminder to verified owner recipient",()=>{
 const cron=read("src/app/api/cron/push/route.ts");assert.match(cron,/if\(!authorized\(req\)\)/);assert.match(cron,/timingSafeEqual/);assert.match(cron,/if\(!pushPublicKey\(\)\)/);assert.match(cron,/lte\("expires_at"/);
 const reminders=read("src/app/api/cron/daily/route.ts");assert.match(reminders,/email_confirmed_at/);assert.match(reminders,/r\.recipient_email\.trim\(\)\.toLowerCase\(\)/);assert.match(reminders,/notifyOwnerDevice\(animal\.owner_id\)/);
});
