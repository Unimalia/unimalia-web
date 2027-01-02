import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInThisContext} from 'node:vm';
import ts from 'typescript';
import {NextResponse,NextRequest} from 'next/server.js';
const compile=path=>runInThisContext('(function(exports,require,process){'+ts.transpileModule(readFileSync(new URL('../'+path,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText+'\n})');
const validators={};compile('src/lib/server/validators.ts')(validators,()=>{throw new Error('unexpected import')});
const roles={},historyAccess={};compile('src/lib/authRoles.ts')(roles,()=>{throw new Error('unexpected import')});compile('src/lib/professionisti/historyAccess.ts')(historyAccess,()=>{throw new Error('unexpected import')});
const animal='11111111-1111-4111-8111-111111111111';
const cases=[['professional-history','GET','src/app/api/professionisti/animal-history/route.ts','/api/professionisti/animal-history?animalId='+animal,401],['professional-history','POST','src/app/api/professionisti/animal-history/route.ts','/api/professionisti/animal-history',401],['owner-access-requests','GET','src/app/api/owner/access-requests/route.ts','/api/owner/access-requests?animalId='+animal,404],['owner-access-requests','POST','src/app/api/owner/access-requests/route.ts','/api/owner/access-requests',404],['imaging-status','GET','src/app/api/clinic/imaging/multipart/status/route.ts','/api/clinic/imaging/multipart/status?uploadId=synthetic',401]];
for(const [name,method,path,url,status] of cases){
 for(const authError of [false,true]) test(`${name} ${method} ${authError?'auth error':'anonymous'} denied without privileged configuration`,async t=>{
  const auth=t.mock.fn(async()=>({data:{user:null},error:authError?new Error('synthetic auth error'):null}));
  const noAccess=()=>{throw new Error('unexpected pre-auth access')};
  const admin=t.mock.fn(()=>{throw new Error('missing privileged config')});
  const client={auth:{getUser:auth}};
  const imports={'next/server':{NextResponse,NextRequest},'@/lib/supabase/server':{createClient:async()=>client,createServerSupabaseClient:async()=>client,supabaseAdmin:admin},'@supabase/supabase-js':{createClient:()=>client},'@/lib/professionisti/org':{getProfessionalOrgId:noAccess},'@/lib/professionisti/history':{parseProfessionalHistoryCreateInput:noAccess},'@/lib/server/validators':validators,'@/lib/authRoles':roles,'@/lib/professionisti/historyAccess':historyAccess,'@/lib/server/bearer':{getBearerToken:()=> 'synthetic-invalid-token'}};
  const exports={};compile(path)(exports,n=>{assert.ok(Object.hasOwn(imports,n));return imports[n]},{env:{NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:1',NEXT_PUBLIC_SUPABASE_ANON_KEY:'test-placeholder'}});
  const r=await exports[method](new NextRequest('http://127.0.0.1'+url,{method,headers:{Authorization:'Bearer synthetic-invalid-token'},...(method==='POST'?{body:'{}'}:{})}));
  assert.equal(r.status,status);assert.equal(auth.mock.callCount(),1);assert.equal(admin.mock.callCount(),0);assert.ok((await r.json()).error);
 });
}
