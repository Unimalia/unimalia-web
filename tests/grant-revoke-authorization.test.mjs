import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInThisContext} from 'node:vm';
import ts from 'typescript';
const load=p=>runInThisContext('(function(exports,require){'+ts.transpileModule(readFileSync(new URL('../'+p,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText+'\n})');
const validators={};load('src/lib/server/validators.ts')(validators,()=>{throw Error('unexpected import')});
const grantId='11111111-1111-4111-8111-111111111111',animalId='22222222-2222-4222-8222-222222222222';
function setup(config={}){
 const calls=[], actor=config.actor??'owner', owner='owner';
 const grant={id:grantId,animal_id:animalId,grantee_type:config.type??'organization',grantee_id:'synthetic-org',revoked_at:config.revoked?'2026-01-01':null,status:config.revoked?'revoked':'active'};
 const admin={from(table){assert.equal(table,'animal_access_grants');let mode='lookup';const q={select(){return q},eq(k,v){calls.push([mode,k,v]);return q},is(k,v){calls.push([mode,k,v]);return q},update(data){mode='update';calls.push(['update',data]);return q},async maybeSingle(){return {data:config.missing?null:grant,error:null}},then(resolve){resolve({error:null})}};return q}};
 const session={auth:{async getUser(){return {data:{user:config.anon?null:{id:actor}},error:null}}},from(table){assert.equal(table,'animals');const q={select(){return q},eq(k,v){calls.push(['animal',k,v]);return q},async maybeSingle(){return {data:{id:animalId,owner_id:owner},error:null}}};return q}};
 const route={};const deps={'next/server':{NextResponse:{json:(body,options)=>Response.json(body,options)}},'@/lib/supabase/server':{createServerSupabaseClient:async()=>session,supabaseAdmin:()=>{calls.push(['admin']);return admin}},'@/lib/server/validators':validators};
 load('src/app/api/owner/grants/[grantId]/revoke/route.ts')(route,name=>{assert.ok(Object.hasOwn(deps,name));return deps[name]});
 return {calls,run:()=>route.POST(new Request('http://127.0.0.1/synthetic',{method:'POST'}),{params:Promise.resolve({grantId})})};
}
for(const config of [{actor:'other'},{actor:'other',revoked:true},{actor:'other',type:'user'},{missing:true}]){
 test('unauthorized or missing grant cannot disclose state: '+JSON.stringify(config),async()=>{const s=setup(config),r=await s.run();assert.equal(r.status,404);assert.deepEqual(await r.json(),{error:'Grant not found'});assert.ok(!s.calls.some(c=>c[0]==='update'))});
}
test('anonymous grant revoke does not initialize privileged client',async()=>{const s=setup({anon:true});assert.equal((await s.run()).status,401);assert.deepEqual(s.calls,[])});
test('owner can revoke exact organization grant',async()=>{const s=setup();assert.equal((await s.run()).status,200);assert.ok(s.calls.some(c=>c[0]==='update'&&c[1].revoked_by_user_id==='owner'));assert.ok(s.calls.some(c=>c[0]==='update'&&c[1]==='animal_id'&&c[2]===animalId));assert.ok(s.calls.some(c=>c[0]==='update'&&c[1]==='grantee_type'&&c[2]==='organization'))});
test('owner can repeat revocation without a second write',async()=>{const s=setup({revoked:true});assert.equal((await s.run()).status,200);assert.ok(s.calls.some(c=>c[0]==='animal'));assert.ok(!s.calls.some(c=>c[0]==='update'))});
test('owner cannot revoke unsupported grant type on this endpoint',async()=>{const s=setup({type:'user'});assert.equal((await s.run()).status,400);assert.ok(s.calls.some(c=>c[0]==='animal'));assert.ok(!s.calls.some(c=>c[0]==='update'))});
