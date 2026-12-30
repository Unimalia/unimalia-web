import { test, expect, request, type APIRequestContext } from '@playwright/test';
import { createServerClient } from '@supabase/ssr';
import { isolatedE2ETarget } from './helpers/staging-target';

const target = isolatedE2ETarget(process.env);
const db = 'http://127.0.0.1:54321';
test.beforeEach(() => {
  if (!target.local || target.baseURL !== 'http://127.0.0.1:3101' ||
      process.env.E2E_STAGING_SUPABASE_URL !== db ||
      process.env.UNIMALIA_DEPLOYMENT_MODE !== 'staging') {
    throw new Error('Permission suite requires isolated GEM');
  }
});
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const animal = process.env.E2E_SCANNER_ANIMAL_ID ?? '';
const org = process.env.E2E_SCANNER_ORG_ID ?? '';
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
const users = {
  owner:{email:process.env.E2E_OWNER_EMAIL ?? '',password:process.env.E2E_OWNER_PASSWORD ?? '',id:process.env.E2E_OWNER_ID ?? ''},
  vet:{email:process.env.E2E_PROFESSIONAL_EMAIL ?? '',password:process.env.E2E_PROFESSIONAL_PASSWORD ?? '',id:process.env.E2E_PROFESSIONAL_ID ?? ''}
};
test.describe.configure({retries:0});
test.use({trace:'off', screenshot:'off', video:'off'});
const opts={maxRedirects:0,failOnStatusCode:false} as const;
function fixture() {
  if(!uuid.test(animal)||!uuid.test(org)||!anon||users.owner.id===users.vet.id) throw new Error('Synthetic fixture missing');
}
async function auth(role:'owner'|'vet'): Promise<APIRequestContext> {
  fixture();
  const u=users[role];
  if(!u.email.startsWith('gem-scanner-'+role+'-')||!u.email.endsWith('@example.test')||!u.password||!uuid.test(u.id)) throw new Error('Synthetic credentials missing');
  // Real Supabase Auth password exchange with the public key. No service key,
  // no forged token, no direct database read or write.
  const cookies=new Map<string,string>();
  const supabase=createServerClient(db,anon,{
    auth:{autoRefreshToken:false,detectSessionInUrl:false},
    cookies:{getAll:()=>Array.from(cookies,([name,value])=>({name,value})),setAll:values=>{
      for(const {name,value} of values) {if(value)cookies.set(name,value);else cookies.delete(name);}
    }}
  });
  const result=await supabase.auth.signInWithPassword({email:u.email,password:u.password});
  if(result.error||result.data.user?.id!==u.id||!cookies.size) throw new Error('Synthetic login or session cookie failed');
  const cookie=Array.from(cookies,([name,value])=>name+'='+encodeURIComponent(value)).join('; ');
  return request.newContext({baseURL:target.baseURL,extraHTTPHeaders:{Cookie:cookie}});
}
const ownerPath=()=>'/api/owner/animals/'+animal+'/access';
const grantPath=()=>'/api/professionisti/grants/check?animal_id='+animal;
test('owner sees their existing active organization grant',async()=>{
  const api=await auth('owner');
  try{
    const r=await api.get(ownerPath(),opts);expect(r.status()).toBe(200);
    const data=await r.json();
    expect(Array.isArray(data.grants)).toBe(true);
    expect(data.grants.some((g:{grantee_id:string,status:string,scope_read:boolean})=>g.grantee_id===org&&g.status==='active'&&g.scope_read)).toBe(true);
  } finally {await api.dispose();}
});
test('authorized vet has real clinic grant',async()=>{
  const api=await auth('vet');
  try{const r=await api.get(grantPath(),opts);expect(r.status()).toBe(200);
    const data=await r.json();expect(data.hasGrant).toBe(true);expect(data.matchedGranteeId===org).toBe(true);
  }finally{await api.dispose();}
});
test('vet cannot read owner-only access management even with clinic grant',async()=>{
  const api=await auth('vet');
  try{const r=await api.get(ownerPath(),opts);expect(r.status()).toBe(404);expect((await r.json()).grants).toBeUndefined();}
  finally{await api.dispose();}
});
test('owner cannot acquire veterinary grant by calling professional API',async()=>{
  const api=await auth('owner');
  try{const r=await api.get(grantPath(),opts);expect([200,401,403]).toContain(r.status());expect((await r.json()).hasGrant).not.toBe(true);}
  finally{await api.dispose();}
});
test('anonymous access management is hidden',async({request:api})=>{
  fixture(); const r=await api.get(ownerPath(),opts);expect(r.status()).toBe(404);expect((await r.json()).grants).toBeUndefined();
});
