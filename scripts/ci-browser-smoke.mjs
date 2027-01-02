// Anonymous, disposable UI verification only. No auth, no staging bypass, no real data.
import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {chromium,expect} from '@playwright/test';
const origin='http://127.0.0.1:3199';
const deadDb='http://127.0.0.1:1';
if(process.env.UNIMALIA_DEPLOYMENT_MODE!=='staging'||process.env.NEXT_PUBLIC_SUPABASE_URL!==deadDb||process.env.SUPABASE_URL!==deadDb)throw new Error('BLOCKED: isolated browser build required');
for(const key of ['SUPABASE_SERVICE_ROLE_KEY','RESEND_API_KEY','STRIPE_SECRET_KEY','STRIPE_WEBHOOK_SECRET','NEXT_PUBLIC_SENTRY_DSN','SENTRY_DSN'])if(process.env[key])throw new Error('BLOCKED: privileged integration is configured');
let browser;
before(async()=>{browser=await chromium.launch({headless:true})});
after(async()=>{await browser?.close()});
async function isolated(t,mobile=false){
 const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:900},isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'});
 t.after(()=>context.close());
 let analytics=0,mutations=0;
 await context.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());
  if(/(^|\.)(googletagmanager\.com|google-analytics\.com)$/.test(u.hostname))analytics++;
  if(!['GET','HEAD'].includes(req.method())){mutations++;await route.abort();return;}
  if(u.origin!==origin){await route.abort();return;}
  await route.continue();
 });
 const page=await context.newPage();page.setDefaultTimeout(10000);
 const errors=[];page.on('pageerror',()=>errors.push('uncaught-page-error'));
 async function open(path){const r=await page.goto(origin+path,{waitUntil:'domcontentloaded'});assert.equal(r?.status(),200);assert.match(r.headers()['x-robots-tag']??'',/noindex/i)}
 function guarded(){assert.equal(analytics,0,'No production analytics request in staging');assert.equal(mutations,0,'No browser mutation attempted');assert.deepEqual(errors,[],'No uncaught page error');}
 return {page,context,open,guarded};
}
test('desktop language selector changes navigation and persists, document remains Italian',async t=>{
 const {page,open,guarded}=await isolated(t);await open('/chi-siamo');
 const select=page.locator('footer').getByRole('combobox');await expect(select).toHaveValue('it');
 await select.selectOption('en');
 await expect(page.getByRole('navigation').getByRole('link',{name:'Lost pets',exact:true})).toBeVisible();
 await expect(page.locator('footer').getByText('Navigation is translated. Other sections are in Italian.')).toBeVisible();
 await page.reload({waitUntil:'domcontentloaded'});await expect(select).toHaveValue('en');await expect(page.locator('html')).toHaveAttribute('lang','it');guarded();
});
test('mobile navigation opens, changes language and closes with Escape',async t=>{
 const {page,open,guarded}=await isolated(t,true);await open('/chi-siamo');
 await page.getByRole('button',{name:'Apri menu',exact:true}).click();
 await expect(page.getByRole('button',{name:'Chiudi menu',exact:true})).toHaveCount(2);
 const drawer=page.locator('body > div.fixed');await drawer.getByRole('combobox').selectOption('en');
 await expect(drawer.getByRole('link',{name:'Lost pets',exact:true})).toBeVisible();await page.keyboard.press('Escape');
 await expect(drawer).toHaveCount(0);await expect(page.getByRole('button',{name:'Open menu',exact:true})).toBeVisible();guarded();
});
test('adopter space mobile checklist works and disabled applications cannot be sent',async t=>{
 const {page,open,guarded}=await isolated(t,true);await open('/adotta/percorso');
 await expect(page.getByRole('heading',{name:'Il mio percorso di adozione'})).toBeVisible();
 await expect(page.getByText('Le candidature online non sono ancora abilitate.')).toBeVisible();
 const first=page.getByRole('checkbox').first();await first.check();await expect(first).toBeChecked();await first.uncheck();await expect(first).not.toBeChecked();
 await expect(page.getByRole('button',{name:'Invia messaggio'})).toHaveCount(0);
 const widths=await page.evaluate(()=>({document:document.documentElement.scrollWidth,viewport:window.innerWidth}));assert.ok(widths.document<=widths.viewport+2,'Mobile page should not scroll horizontally');guarded();
});
test('synthetic local favourite can be removed and stays removed after refresh',async t=>{
 const {page,context,open,guarded}=await isolated(t,true);await context.addInitScript(()=>{const key='unimalia:adoption-saved:v1';if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify([{id:'synthetic-favourite',name:'Synthetic Favourite'},{id:'invalid/id',name:'Invalid Favourite'}]))});await open('/adotta/percorso');
 await expect(page.getByText('Synthetic Favourite',{exact:true})).toBeVisible();await expect(page.getByText('Invalid Favourite',{exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Rimuovi',exact:true}).click();await expect(page.getByText('Non hai ancora salvato animali.')).toBeVisible();
 await page.reload({waitUntil:'domcontentloaded'});await expect(page.getByText('Non hai ancora salvato animali.')).toBeVisible();guarded();
});
test('association area shows disabled application flag and no message action',async t=>{
 const {page,open,guarded}=await isolated(t);await open('/adotta/associazioni');
 await expect(page.getByRole('heading',{name:'Area associazioni'})).toBeVisible();await expect(page.getByText('Le candidature online non sono ancora abilitate.')).toBeVisible();await expect(page.getByRole('button',{name:'Invia messaggio'})).toHaveCount(0);guarded();
});
test('document has strict CSP, fresh nonces and no production analytics scripts',async t=>{
 const {page,open,guarded}=await isolated(t);
 // open() also asserts noindex; capture the actual document response independently.
 const first=page.waitForResponse(r=>r.url()===origin+'/chi-siamo'&&r.request().isNavigationRequest());
 await open('/chi-siamo');const response=await first;
 const policy=response.headers()['content-security-policy']??'';
 for(const directive of ["default-src 'none'","script-src-attr 'none'","object-src 'none'","frame-ancestors 'none'","'strict-dynamic'"])assert.ok(policy.includes(directive),'Missing strict CSP directive');
 const nonce=policy.match(/'nonce-([A-Za-z0-9+/_=-]+)'/)?.[1];assert.ok(nonce,'Missing CSP nonce');
 const scripts=await page.locator('script').evaluateAll(elements=>elements.filter(e=>e.type!=='application/ld+json').map(e=>({nonce:e.nonce,src:e.getAttribute('src')??''})));
 assert.ok(scripts.length>0,'Expected application scripts');
 assert.ok(scripts.every(script=>script.nonce===nonce),'Application scripts must match generated CSP nonce');
 assert.ok(!scripts.some(script=>/googletagmanager|google-analytics/.test(script.src)));
 const second=await page.reload({waitUntil:'domcontentloaded'});
 assert.notEqual(second?.headers()['content-security-policy'],policy,'CSP nonce must change after reload');
 guarded();
});

const syntheticAnimal='11111111-1111-4111-8111-111111111111';
test('reminder screen shows access denial, not an empty list',async t=>{
 const {page,open,guarded}=await isolated(t,true);
 const calls=[];
 await page.route(origin+'/api/reminders/list',async route=>{
  const req=route.request();calls.push({method:req.method(),body:req.postDataJSON()});
  await route.fulfill({status:401,json:{error:'Non autorizzato'}});
 });
 await open('/scansiona/animali/'+syntheticAnimal);
 await expect(page.getByRole('alert').filter({hasText:'Accesso ai promemoria non autorizzato.'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Aggiungi',exact:true})).toBeDisabled();
 await expect(page.getByText('Nessun promemoria attivo.')).toHaveCount(0);
 assert.ok(calls.length>0);assert.ok(calls.every(c=>c.method==='POST'&&c.body.animalId===syntheticAnimal));
 guarded();
});
test('reminder form preserves date and removes cancelled item using simulated API only',async t=>{
 const {page,open,guarded}=await isolated(t,true);let items=[],createBody,cancelBody;
 const syntheticReminder='22222222-2222-4222-8222-222222222222';
 await page.route(origin+'/api/reminders/*',async route=>{
  const req=route.request(),action=new URL(req.url()).pathname.split('/').at(-1);
  if(req.method()!=='POST'){await route.fulfill({status:405,json:{error:'wrong method'}});return}
  if(action==='list'){await route.fulfill({json:{ok:true,reminders:items}});return}
  if(action==='create'){createBody=req.postDataJSON();items=[{...createBody,id:syntheticReminder,animal_id:syntheticAnimal,status:'active'}];await route.fulfill({json:{ok:true,reminder:items[0]}});return}
  if(action==='cancel'){cancelBody=req.postDataJSON();items=[];await route.fulfill({json:{ok:true}});return}
  await route.abort();
 });
 await open('/scansiona/animali/'+syntheticAnimal);
 await expect(page.getByText('Nessun promemoria attivo.')).toBeVisible();
 await page.getByPlaceholder('Titolo (es. Richiamo trivalente)').fill('Promemoria sintetico');
 await page.locator('input[type=date]').fill('2027-01-15');
 await page.getByRole('button',{name:'Aggiungi',exact:true}).click();
 await expect(page.getByText('VACCINO — Promemoria sintetico',{exact:true})).toBeVisible();
 assert.deepEqual(createBody,{animalId:syntheticAnimal,type:'vaccino',title:'Promemoria sintetico',due_date:'2027-01-15'});
 await expect(page.getByText('Scadenza: 2027-01-15')).toBeVisible();
 await page.getByRole('button',{name:'Annulla',exact:true}).click();
 await expect(page.getByText('Nessun promemoria attivo.')).toBeVisible();
 assert.deepEqual(cancelBody,{id:syntheticReminder});guarded();
});

