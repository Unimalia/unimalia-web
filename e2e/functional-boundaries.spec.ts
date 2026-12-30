import { test, expect, request, type APIRequestContext } from '@playwright/test';
import { createServerClient } from '@supabase/ssr';
import { isolatedE2ETarget } from './helpers/staging-target';

const target = isolatedE2ETarget(process.env);
const db = 'http://127.0.0.1:54321';
test.beforeEach(() => {
  if (!target.local || target.baseURL !== 'http://127.0.0.1:3101' ||
      process.env.E2E_STAGING_SUPABASE_URL !== db ||
      process.env.UNIMALIA_DEPLOYMENT_MODE !== 'staging') {
    throw new Error('Functional boundary suite requires isolated GEM');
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

// Read-only checks against actual application API; no billing, email, R2 or mutations.
const routes: [string,()=>string,number][] = [
 ["ANON_NONCLINICAL",()=>'/api/professionisti/animal-history?animalId='+animal,401],
 ["ANON_NOTIFICATIONS",()=>'/api/owner/notifications',401],
 ["ANON_ACCESS_REQUESTS",()=>'/api/owner/access-requests?animalId='+animal,404],
 ["ANON_DICOM_STATUS",()=>'/api/clinic/imaging/multipart/status?uploadId=synthetic-unassigned',401],
 ["ANON_SCANNER_SEARCH",()=>'/api/professionisti/animals/find?q='+animal,401]
];
for(const [id,url,status] of routes){
 test(id,async({request:api})=>{
  fixture(); const r=await api.get(url(),opts); expect(r.status()).toBe(status);
  expect((await r.json()).error).toBeTruthy();
 });
}
test('OWNER_NOTIFICATIONS_SCOPE',async()=>{
 const api=await auth('owner');
 try{
  const r=await api.get('/api/owner/notifications',opts);expect(r.status()).toBe(200);
  const x=await r.json();expect(Array.isArray(x.notifications)).toBe(true);
  expect(x.notifications.every((n:{owner_id:string})=>n.owner_id===users.owner.id)).toBe(true);
 }finally{await api.dispose();}
});
test('OWNER_ACCESS_REQUEST_SCOPE',async()=>{
 const api=await auth('owner');
 try{
  const r=await api.get('/api/owner/access-requests?animalId='+animal,opts);expect(r.status()).toBe(200);
  const x=await r.json();expect(Array.isArray(x.rows)).toBe(true);
  expect(x.rows.every((n:{owner_id:string,animal_id:string})=>n.owner_id===users.owner.id&&n.animal_id===animal)).toBe(true);
 }finally{await api.dispose();}
});
test('OWNER_NOT_PROFESSIONAL_SCANNER',async()=>{
 const api=await auth('owner');
 try{
  const r=await api.get('/api/professionisti/animals/find?q='+animal,opts);expect(r.status()).toBe(403);
  expect((await r.json()).animal).toBeUndefined();
 }finally{await api.dispose();}
});
test('VET_NONCLINICAL_ANIMAL_SCOPE',async()=>{
 const api=await auth('vet');
 try{
  const r=await api.get('/api/professionisti/animal-history?animalId='+animal,opts);expect(r.status()).toBe(200);
  const x=await r.json();expect(Array.isArray(x.events)).toBe(true);
  expect(x.events.every((n:{animal_id:string})=>n.animal_id===animal)).toBe(true);
 }finally{await api.dispose();}
});
