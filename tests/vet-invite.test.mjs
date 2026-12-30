import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { VET_INVITE_URL,VET_INVITE_TEXT } from "../src/lib/growth/vet-invite.ts";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("invite contains a fixed public URL without identifiers, query or hash",()=>{
 const urls=VET_INVITE_TEXT.match(/https?:\/\/[^\s]+/g);
 assert.deepEqual(urls,[VET_INVITE_URL]);
 const u=new URL(VET_INVITE_URL);
 assert.equal(u.origin,"https://unimalia.it");assert.equal(u.pathname,"/rete/veterinari");
 assert.equal(u.search,"");assert.equal(u.hash,"");
});
test("invitation UI is generic and requires user action",()=>{
 const s=read("src/_components/animal/VetInviteCard.tsx");
 assert.match(s,/export default function VetInviteCard\(\)/);
 assert.match(s,/navigator\.share\(\{ text: VET_INVITE_TEXT \}\)/);
 assert.match(s,/navigator\.clipboard\.writeText\(VET_INVITE_TEXT\)/);
 assert.match(s,/readOnly value=\{VET_INVITE_TEXT\}/);
 assert.doesNotMatch(s,/fetch\(|supabase|window\.location|localStorage|sendBeacon/);
 assert.match(s,/non concede accesso alla cartella/);
 assert.match(s,/aria-live="polite"/);
});
test("owner profile shows invitation after existing owner check, with grant management preserved",()=>{
 const s=read("src/app/identita/[id]/page.tsx");
 assert.match(s,/data\.owner_id !== user\.id/);
 assert.match(s,/<VetInviteCard\s*\/>/);
 assert.ok(s.indexOf("data.owner_id !== user.id")<s.indexOf("<VetInviteCard"));
 assert.match(s,/Gestisci accessi professionisti/);
 assert.doesNotMatch(s,/Veterinario di fiducia: non ancora impostato|flusso in definizione|setShareOpen/);
});

test("invitation renders on server without browser API calls",async()=>{
 const ts=(await import("typescript")).default;
 const React=(await import("react")).default;
 const jsxRuntime=await import("react/jsx-runtime");
 const {renderToStaticMarkup}=await import("react-dom/server");
 const {runInThisContext}=await import("node:vm");
 const src=read("src/_components/animal/VetInviteCard.tsx");
 const {outputText,diagnostics}=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX},reportDiagnostics:true});
 assert.equal(diagnostics.length,0);
 const exports={};
 const imports={react:React,"react/jsx-runtime":jsxRuntime,"next/link":{default:({children,...props})=>React.createElement("a",props,children)},"@/lib/growth/vet-invite":{VET_INVITE_TEXT}};
 runInThisContext("(function(exports,require){"+outputText+"\n})")(exports,name=>{assert.ok(Object.hasOwn(imports,name));return imports[name]});
 const html=renderToStaticMarkup(React.createElement(exports.default));
 assert.match(html,/Invita il tuo veterinario/);assert.match(html,/Copia invito/);assert.match(html,/readonly=""/i);assert.match(html,/https:\/\/unimalia.it\/rete\/veterinari/);
});
