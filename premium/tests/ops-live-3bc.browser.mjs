// Actual Premium app, three browser accounts; isolated PostgreSQL and simulated
// verified identity transport. No real Auth, email, deployment or external GPS.
import {chromium} from '@playwright/test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import path from 'node:path';
import {projectVerifiedCapabilities} from '../src/server/account-capabilities.mjs';
import {PGlite} from '@electric-sql/pglite';import {createOpsLiveProposedHandler} from '../src/server/ops-live-http.mjs';
const root=path.resolve(new URL('..',import.meta.url).pathname),db=new PGlite(),ids=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333'];
await db.exec('create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create table auth.sessions(id uuid,user_id uuid,not_after timestamptz);create function auth.uid() returns uuid language sql as $$select null::uuid$$;create schema realtime;create table realtime.messages(extension text);create function realtime.topic() returns text language sql as $$select \'\'::text$$;');
for(const id of ids)await db.query('insert into auth.users values($1)',[id]);for(const f of ['01-schema-rls.proposed.sql','02-realtime-retention.proposed.sql','04-api-transactions.proposed.sql'])await db.exec(await readFile(path.join(root,'docs/ops-live-3b-proposal',f),'utf8'));await db.exec(await readFile(path.join(root,'supabase/migrations/20261016120231_ops_live_invitations_index.sql'),'utf8'));
const admin={rpc:async(name,args)=>{try{const keys=Object.keys(args);return {data:(await db.query(`select public.${name}(${keys.map((k,i)=>k+'=>$'+(i+1)).join(',')}) as v`,keys.map(k=>args[k]!==null&&typeof args[k]==='object'?JSON.stringify(args[k]):args[k]))).rows[0].v};}catch(error){return {error};}},from:()=>({select(){return this;},eq(){return this;},neq(_k,actor){this.actor=actor;return this;},limit:async function(){return {data:ids.filter(id=>id!==this.actor).map((id,i)=>({id,display_name:'Compte QA '+(i+1)}))};}})};
const browser=await chromium.launch({executablePath:process.env.PISTE_CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-zygote'],headless:true}),errors=[],apiErrors=[],apiCalls=[];let realNetwork=0;
try{
 const pages=[];for(const user of ids){const context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage();pages.push(page);page.on('pageerror',e=>errors.push(e.message));
 await context.addInitScript(user=>{window.__qaUser=user;Object.defineProperty(document,'visibilityState',{get:()=> 'visible'});},user);
 const handler=createOpsLiveProposedHandler({enabled:true,admin,authClient:{auth:{getUser:async()=>({data:{user:{id:user}}})}},isAccountEnabled:async()=>true,invitationKey:'q'.repeat(64),allowedOrigins:['https://ops3bc.test']});
 await context.route('**/*',async route=>{const req=route.request(),url=new URL(req.url());
  if(url.hostname==='shnwqdkiapgcftbnhilh.supabase.co'){
   if(url.pathname.endsWith('/coaching')){const b=req.postDataJSON();if(b.operation==='community-friendship-snapshot')return route.fulfill({json:{version:1,ownerId:user,contacts:user===ids[0]?[{id:ids[1],displayName:'Observateur QA',quick_coaching_invite_authorized:false}]:[],received:[],sent:[],relations:[]}});return route.fulfill({json:b.operation==='profile'?{id:user,name:'QA '+ids.indexOf(user),qa:true,...projectVerifiedCapabilities({id:user,app_metadata:{premium_entitlement:{entitlement:'premium',source:'admin_grant',granted_at:'2026-01-01T00:00:00Z'}}},{id:user,enabled:true})}:b.operation==='coaching-inbox'?{invitations:[],notifications:[]}:{sessions:[]}});}
   if(url.pathname.endsWith('/ops-live')){apiCalls.push({user,operation:req.postDataJSON()?.operation,type:req.postDataJSON()?.type});const response=await handler(new Request(req.url(),{method:req.method(),headers:req.headers(),body:req.method()==='POST'?req.postData():undefined}));const body=await response.text();if(response.status>=400)apiErrors.push({operation:req.postDataJSON()?.operation,type:req.postDataJSON()?.type,status:response.status,error:JSON.parse(body).error});return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body});}
   return route.fulfill({json:{records:[]}});
  }
  if(url.origin!=='https://ops3bc.test'){realNetwork++;return route.abort();}
  if(url.pathname==='/src/vendor/supabase-client.mjs')return route.fulfill({contentType:'text/javascript',body:`export function createClient(url){const user={id:window.__qaUser};return {supabaseUrl:url,auth:{getUser:async()=>({data:{user}}),getSession:async()=>({data:{session:{user,access_token:'simulated-qa'}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>({})}};}`});
  if(url.pathname==='/qa-bootstrap.html')return route.fulfill({contentType:'text/html',body:'<!doctype html><div>QA</div>'});
  const file=path.resolve(root,'.'+url.pathname);if(!file.startsWith(root+path.sep))return route.abort();
  try{const body=await readFile(file);return route.fulfill({body,contentType:/\.(js|mjs)$/.test(file)?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':undefined});}catch{return route.fulfill({body:await readFile(path.join(root,'index.html')),contentType:'text/html'});}
 });}
 const [owner,observer,stranger]=pages;
 // A returning user may see release notes after the first page load.
 for(const page of pages){
  const notice=page.locator('[data-offline-shell-update]');
  await page.addLocatorHandler(notice,async()=>{
   await notice.getByRole('button',{name:/^(Fermer|Plus tard)$/}).click();
  });
 }
 await owner.goto('https://ops3bc.test/qa-bootstrap.html');await owner.evaluate(async owner=>{const {createOperationalMissionStore}=await import('/src/operational-missions.mjs');let now=Date.now()-6000;const store=createOperationalMissionStore({storage:localStorage,ownerId:owner,idFactory:()=> 'qa-mission',clock:()=>now});store.createDraft({dog:{id:'qa-dog',name:'QA Dog'},handler:{id:owner,name:'QA Owner'},person:{identity:'SECRET DOSSIER'}});store.setLiveSharing('qa-mission',false);store.enableGps('qa-mission',owner);store.startTracking('qa-mission');for(const [i,lat]of [48,48.0001,49].entries()){now+=1000;if(i===2)store.gapGpsTrack('qa-mission');store.appendGpsPoint('qa-mission',{timestamp:now,coords:{latitude:lat,longitude:7,accuracy:5}});}},ids[0]);
 await owner.goto('https://ops3bc.test/operational/missions/qa-mission');await owner.locator('.session-exit-menu > summary').filter({hasText:'Mission'}).click();await owner.getByRole('button',{name:'Fiche mission',exact:true}).click();await owner.locator('[data-live-policy="share_live"]').waitFor();assert.equal(await owner.locator('[data-live-policy="share_live"]').isChecked(),false);assert.equal((await db.query('select count(*)::int n from public.ops_live_publications')).rows[0].n,0);
 await owner.goto('https://ops3bc.test/community/profile/'+ids[1]);await owner.locator('.community-profile-settings > summary').click();await owner.locator('[data-community-permission="live_access_authorized"]').waitFor();assert.equal(await owner.locator('[data-ops-account-link]').count(),0,'Canonical real friendship needs no alias binding UI');const permitted=owner.waitForResponse(r=>r.url().endsWith('/ops-live')&&r.request().postDataJSON()?.operation==='habitual'&&r.request().postDataJSON()?.enabled===true);await owner.locator('[data-community-permission="live_access_authorized"]').check();await permitted;

 await owner.goto('https://ops3bc.test/operational/missions/qa-mission');await owner.locator('.session-exit-menu > summary').filter({hasText:'Mission'}).click();await owner.getByRole('button',{name:'Fiche mission',exact:true}).click();await owner.locator('[data-live-policy="share_live"]').check();
 await assertPoll(async()=>Number((await db.query('select count(*)::int n from public.ops_live_points')).rows[0].n)===3);
 const pub=(await db.query('select id from public.ops_live_publications')).rows[0].id;
 await observer.goto('https://ops3bc.test/live/ops/'+pub);await observer.locator('[data-live-role="ops_trace_observer"]').waitFor();assert.ok(!(await observer.locator('body').innerText()).includes('SECRET DOSSIER'));assert.equal(await observer.locator('[data-operational-action]').count(),0);
 // A deliberate in-app exit closes the broadcast, then the same mission can publish again.
 await owner.evaluate(()=>{const a=document.createElement('a');a.href='/sessions';document.body.append(a);a.click();});
 await assertPoll(async()=>(await db.query('select closed_at is not null closed from ops_live_publications where id=$1',[pub])).rows[0].closed);
 await observer.getByRole('heading',{name:'Live terminé',exact:true}).waitFor({timeout:15000});
 await owner.goto('https://ops3bc.test/operational/missions/qa-mission');await owner.locator('.session-exit-menu > summary').filter({hasText:'Mission'}).click();await owner.getByRole('button',{name:'Fiche mission',exact:true}).click();await owner.getByRole('button',{name:'Reprendre le Live',exact:true}).click();
 await assertPoll(async()=>(await db.query('select count(*)::int n from ops_live_publications where closed_at is null')).rows[0].n===1);
 const resumed=(await db.query('select id from ops_live_publications where closed_at is null')).rows[0].id;assert.notEqual(resumed,pub);
 await assertPoll(async()=>(await db.query('select count(*)::int n from ops_live_points where publication_id=$1',[resumed])).rows[0].n===3);
 await observer.goto('https://ops3bc.test/live/ops/'+resumed);await observer.locator('[data-live-role="ops_trace_observer"]').waitFor();
 await stranger.goto('https://ops3bc.test/live/ops/'+pub);await stranger.getByText('Live indisponible',{exact:true}).waitFor();
 await owner.goto('https://ops3bc.test/community/profile/'+ids[1]);await owner.locator('.community-profile-settings > summary').click();const revoked=owner.waitForResponse(r=>r.url().endsWith('/ops-live')&&r.request().postDataJSON()?.operation==='habitual'&&r.request().postDataJSON()?.enabled===false);await owner.locator('[data-community-permission="live_access_authorized"]').uncheck();await revoked;await observer.getByText('Live indisponible',{exact:true}).waitFor({timeout:15000});

 assert.deepEqual(errors,[]);console.log(JSON.stringify({status:'PASS',contexts:3,actualApp:true,externalRequestsMade:0,blockedMapRequests:realNetwork,scenarios:['explicit-opt-out','verified-real-friendship','habitual-observer','real-gps-segments','no-dossier','read-only','unauthorized-third-party','existing-permission-revocation']}));
}catch(error){console.error(JSON.stringify({errors,apiErrors,apiCalls,environment:await browser.contexts()[0].pages()[0].evaluate(()=>({secure:isSecureContext,locks:!!navigator.locks,keys:Object.keys(localStorage)})),publications:(await db.query('select id,version,last_sequence,sharing from public.ops_live_publications')).rows}));throw error;}finally{await browser.close();await db.close();}
async function assertPoll(fn){for(let i=0;i<80;i++){if(await fn())return;await new Promise(r=>setTimeout(r,250));}throw Error('Expected OPS state not reached');}
