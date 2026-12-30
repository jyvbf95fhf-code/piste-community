// Full app, two installations, authenticated local HTTP handler and isolated memory repository.
import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import path from 'node:path';
import {projectVerifiedCapabilities} from '../src/server/account-capabilities.mjs';
import {chromium} from '@playwright/test';import {createMemoryPersistenceServer} from './helpers/persistence-memory-repository.mjs';import {createPersonalDataHandler} from '../src/server/personal-data-http.mjs';
const root=path.resolve(new URL('..',import.meta.url).pathname),uid='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',origin='https://piste-community-v2-premium.vercel.app',server=createMemoryPersistenceServer(),errors=[];let uploads=0;
const handler=createPersonalDataHandler({authenticate:async token=>[uid,other].includes(token)?{id:token}:null,enabled:async()=>true,repositoryFor:owner=>{const r=server.client(owner);return {...r,put:async c=>{uploads++;return r.put(c);}};}});
const pages=[],debug=[];
const browser=await chromium.launch({executablePath:process.env.PISTE_CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
async function device(ownerId,initialOnline=true){
 // Synthetic real-origin fixtures must not load production assets through a worker after reload.
 const context=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844}}),page=await context.newPage(),control={online:initialOnline};pages.push(page);page.setDefaultTimeout(20000);page.on('pageerror',e=>errors.push(e.message));
 await context.addInitScript(value=>{window.__pisteOnline=value;Object.defineProperty(navigator,'onLine',{get:()=>window.__pisteOnline});},initialOnline);
 await page.route('**/*',async route=>{const req=route.request(),u=new URL(req.url());
  if(u.hostname==='shnwqdkiapgcftbnhilh.supabase.co'){
   if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'POST,OPTIONS'}});
   const b=req.postDataJSON()||{};
   if(u.pathname.endsWith('/personal-data')){if(!control.online)return route.abort();const response=await handler(new Request(req.url(),{method:'POST',headers:{authorization:'Bearer '+ownerId,origin,'content-type':'application/json'},body:JSON.stringify(b)}));const text=await response.text();debug.push({operation:b.operation,kind:b.kind,status:response.status,body:response.status>=400?text:undefined});return route.fulfill({status:response.status,body:text,headers:Object.fromEntries(response.headers)});}
   if(u.pathname.endsWith('/ops-live'))return route.fulfill({json:[]});if(u.pathname.endsWith('/piste-history'))return route.fulfill({json:{sessions:[],hidden:[],records:[],cursor:null}});
   if(b.operation==='profile'&&control.failOpsProfile)return route.abort();
   let json={};if(b.operation==='profile')json={id:ownerId,name:'Compte QA',qa:false,...projectVerifiedCapabilities({id:ownerId,app_metadata:{permissions:{research:true},premium_entitlement:{entitlement:'premium',source:'admin_grant',source_id:'qa',granted_at:'2026-01-01T00:00:00.000Z',expires_at:null,revoked_at:null}}},{id:ownerId,enabled:true})};
   else if(b.operation==='community-friendship-snapshot')json={version:1,socialVersion:1,ownerId,contacts:[],received:[],sent:[],following:[],relations:[],livePermissions:[]};
   else if(b.operation==='community-live-list')json={version:1,sessions:[]};else if(b.operation==='coaching-inbox')json={version:1,invitations:[]};else if(b.operation==='list')json={sessions:[]};else if(b.operation==='authorize-feature')json={allowed:true};
   return route.fulfill({json});
  }
  if(u.origin!==origin)return route.abort();
  if(u.pathname==='/src/vendor/supabase-client.mjs')return route.fulfill({contentType:'text/javascript',body:`export function createClient(url){const user={id:'${ownerId}'};return {supabaseUrl:url,rpc:async (name,args)=>{if(name!=='v2_beta_welcome'||args.p_owner!==user.id)throw Error('Unexpected RPC');return {data:!args.p_dismiss};},auth:{getUser:async()=>({data:{user}}),getSession:async()=>({data:{session:{user,access_token:user.id}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>({})},channel:()=>({on(){return this},subscribe(){return this}}),removeChannel:async()=>{}};}`});
  const file=/\.(mjs|js|css|png|svg|html|webmanifest|json)$/.test(u.pathname)?u.pathname:'/index.html';try{return route.fulfill({body:await readFile(path.join(root,file)),contentType:/\.(mjs|js)$/.test(file)?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.html')?'text/html':file.endsWith('.svg')?'image/svg+xml':'application/json'});}catch{return route.fulfill({status:404,body:''});}
 });
 return {context,page,control,async online(value){control.online=value;await page.evaluate(v=>{window.__pisteOnline=v;window.dispatchEvent(new Event(v?'online':'offline'));},value);}};
}
async function verifyOfflineOps(){
 const a=await device(uid,false);
 await a.page.goto(origin+'/dogs/new');
 await a.page.locator('.dog-form-field input[name=name]').waitFor();
 const id=await a.page.evaluate(async ownerId=>{
  const {createOperationalMissionStore}=await import('/src/operational-missions.mjs');
  const {openOpsRescue}=await import('/src/ops-rescue.mjs');
  const rescue=await openOpsRescue(ownerId,indexedDB);
  let now=Date.now()-4000,fail=false;
  const storage={getItem:k=>localStorage.getItem(k),setItem(k,v){if(fail)throw Error('quota');localStorage.setItem(k,v)}};
  const store=createOperationalMissionStore({storage,ownerId,clock:()=>now,rescue});
  const m=store.createDraft({dog:{name:'RescueQA',id:crypto.randomUUID()},handler:{id:ownerId,name:'QA'}});
  store.enableGps(m.id,ownerId);store.startTracking(m.id);
  fail=true;
  for(let i=0;i<3;i++){now+=1000;store.appendGpsPoint(m.id,{timestamp:now,coords:{latitude:48,longitude:7,accuracy:4}})}
  if(!await rescue.settled())throw Error('commit failed');
  return m.id;
 },uid);
 await a.page.goto(origin+'/operational/missions/'+id);
 const wait=a.page.locator('[data-ops-wait]');
 await wait.waitFor();
 assert.equal(await wait.getByRole('button').isDisabled(),true);
 assert.doesNotMatch(await a.page.locator('body').innerText(),/RescueQA/);
 assert.equal(new URL(a.page.url()).pathname,'/operational/missions/'+id);
 // A network interface can be online before the service is reachable.
 a.control.failOpsProfile=true;
 await a.online(true);
 await wait.getByRole('button',{name:'Réessayer'}).waitFor();
 await a.page.waitForFunction(()=>document.querySelector('[data-ops-wait] button')?.disabled===false);
 assert.doesNotMatch(await a.page.locator('body').innerText(),/RescueQA/);
 a.control.failOpsProfile=false;
 await wait.getByRole('button').click();
 await a.page.getByText('Reprendre le GPS',{exact:true}).first().waitFor({state:'visible',timeout:20000});
 const state=await a.page.evaluate(async ownerId=>{
  const {openOpsRescue}=await import('/src/ops-rescue.mjs');
  const rescue=await openOpsRescue(ownerId,indexedDB);
  const m=JSON.parse(localStorage.getItem('piste-v2-ops-gps:'+ownerId)).missions[0];
  return [m.gpsTrack.segments.flat().length,m.gpsNeedsResume,!rescue.take()];
 },uid);
 assert.deepEqual(state,[3,true,true]);assert.deepEqual(errors,[]);
 await a.online(false);
 const status=a.page.locator('[data-ops-gps-status]');
 assert.match(await status.innerText(),/Hors réseau/);
 assert.match(await status.innerText(),/reprise explicite/);
 await a.online(true);
 assert.doesNotMatch(await status.innerText(),/Hors réseau/);
 assert.match(await status.innerText(),/reprise explicite/);
 await a.context.close();
}
try{
 const a=await device(uid,false);await a.page.goto(origin+'/dogs/new');
 // The initial account check and emergency storage read finish asynchronously.
 await a.page.locator('.dog-form-field input[name=name]').waitFor();
 assert.equal(await a.page.locator('[name=disciplines]').count(),2);assert.equal(await a.page.locator('.screen-header').isVisible(),false);assert.doesNotMatch(await a.page.locator('main').innerText(),/mock|démonstration/i);for(const width of [320,390,430]){await a.page.setViewportSize({width,height:844});const fields=await a.page.locator('.dog-form-field input,.dog-form-field select').evaluateAll(els=>els.map(e=>{const r=e.getBoundingClientRect();return {x:r.x,right:r.right};}));assert.ok(fields.every(r=>r.x>=0&&r.right<=width));assert.ok(await a.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}await a.page.screenshot({path:'/tmp/piste-dogs-premium.png',fullPage:true});await a.page.locator('[name=name]').fill('Nox synchronisé');await a.page.locator('[name=breed]').fill('Malinois');await a.page.locator('[name=disciplines][value=tracking]').check();await a.page.getByRole('button',{name:'Ajouter le chien',exact:true}).click();await a.page.waitForURL('**/dogs/**');
 const dogId=await a.page.evaluate(owner=>JSON.parse(localStorage.getItem('piste-v2-dogs:'+owner)).dogs.find(d=>d.name==='Nox synchronisé').id,uid);
 await a.page.evaluate(async({owner,dogId})=>{const {createTrackLibrary}=await import('/src/track-library.mjs');createTrackLibrary({ownerId:owner,storage:localStorage}).createPrepared({name:'Piste hors réseau',dogId,notes:'Notes conservées',geometry:{points:[{x:7,y:48,space:'wgs84'},{x:7.001,y:48.001,space:'wgs84'}]}});},{owner:uid,dogId});
 await a.page.reload();await a.page.goto(origin+'/profile/sync');await a.page.locator('[data-account-sync-status][data-sync-state=offline]').waitFor();assert.equal(uploads,0);
 await a.online(true);await a.page.locator('[data-account-sync-indicator=online]').waitFor();assert.equal((await server.client(uid).list({kind:'track'})).records.length,1);
 const b=await device(uid);await b.page.goto(origin+'/tracks');await b.page.getByRole('link',{name:/^Préparées/}).click();await b.page.getByText('Piste hors réseau',{exact:true}).waitFor();await b.page.locator('[data-account-sync-indicator=online]').waitFor();
 const bDogs=await b.page.evaluate(owner=>JSON.parse(localStorage.getItem('piste-v2-dogs:'+owner)).dogs.filter(d=>!d.isDemonstration),uid);assert.equal(bDogs.length,1);assert.equal(bDogs[0].name,'Nox synchronisé');
 const track=await b.page.evaluate(owner=>JSON.parse(localStorage.getItem('piste-v2-prepared-tracks:'+owner)).items.find(t=>t.name==='Piste hors réseau'),uid);assert.equal(track.dogId,bDogs[0].id);assert.equal(track.notes,'Notes conservées');
 const remoteTrack=(await server.client(uid).list({kind:'track'})).records[0];await b.page.reload();await b.page.locator('[data-account-sync-indicator=online]').waitFor();assert.equal((await server.client(uid).read({kind:'track',id:remoteTrack.id})).revision,remoteTrack.revision);
 const c=await device(other);await c.page.goto(origin+'/tracks');await c.page.locator('[data-account-sync-indicator=online]').waitFor();assert.equal(await c.page.getByText('Piste hors réseau',{exact:true}).count(),0);
 for(const width of [320,390,430]){await b.page.setViewportSize({width,height:844});assert.ok(await b.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
 assert.equal(await b.page.locator('[data-account-sync-status]').count(),0,'healthy account has no banner');
 await b.page.goto(origin+'/');await b.page.getByText('Prêts pour le terrain ?',{exact:true}).waitFor();await b.page.locator('[data-account-sync-indicator=online]').waitFor();assert.equal(await b.page.locator('[data-account-sync-status]').count(),0,'healthy home has no banner');
 await b.online(false);await b.page.locator('[data-account-sync-status][data-sync-state=offline]').waitFor();
 await b.online(true);await b.page.locator('[data-account-sync-indicator=online]').waitFor();assert.equal(await b.page.locator('[data-account-sync-status]').count(),0,'recovery removes warning');
 await b.page.goto(origin+'/profile/sync');await b.page.locator('[data-account-sync-panel]').waitFor();await b.page.locator('[data-account-sync-indicator=online]').waitFor();
 await b.page.evaluate(()=>{window.qaTransaction=IDBDatabase.prototype.transaction;IDBDatabase.prototype.transaction=function(...args){if(this.name==='piste-v2-persistence-v1')throw Error('Journal temporairement bloqué');return window.qaTransaction.apply(this,args);};window.dispatchEvent(new Event('online'));});await b.page.locator('[data-account-sync-status][data-sync-state=error]').waitFor();await b.page.getByText('Journal temporairement bloqué',{exact:true}).waitFor();await b.page.evaluate(()=>{IDBDatabase.prototype.transaction=window.qaTransaction;window.dispatchEvent(new Event('online'));});await b.page.locator('[data-account-sync-indicator=online]').waitFor();
 await b.page.goto(origin+'/profile');await b.page.getByRole('heading',{name:'Profil',exact:true}).waitFor();assert.doesNotMatch(await b.page.locator('main').innerText(),/Profil de démonstration|données locales à cette visite/);await b.page.getByRole('link',{name:/Mon compte en ligne/}).last().click();await b.page.locator('[data-account-sync-panel]').waitFor();assert.equal(await b.page.locator('[data-cloud-manual]').evaluate(e=>e.open),false);assert.equal(await b.page.getByRole('button',{name:'Sauvegarder la sélection',exact:true}).isVisible(),false);await b.page.locator('[data-cloud-manual] summary').click();await b.page.getByRole('button',{name:'Sauvegarder la sélection',exact:true}).click();await b.page.getByText('Sélectionnez au moins un élément pour une sauvegarde manuelle. La synchronisation automatique reste active.',{exact:true}).waitFor();assert.equal(await b.page.locator('[data-cloud-manual]').evaluate(e=>e.open),true);await b.page.getByRole('button',{name:'Charger mes sauvegardes',exact:true}).click();await b.page.getByText('Données en ligne chargées. Choisissez les éléments à restaurer.',{exact:true}).waitFor();assert.ok(await b.page.locator('[data-personal-cloud-form=restore] input').count()>=2);for(const width of [320,390,430]){await b.page.setViewportSize({width,height:844});assert.ok(await b.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
 const reopen=await b.page.evaluate(async()=>{const {createPersistenceJournal}=await import('/src/persistence-journal.mjs');let attempts=0;const journal=createPersistenceJournal({ownerId:'temporary-open-qa',indexedDB:{open(...args){if(++attempts===1)throw Error('Ouverture refusée temporairement');return indexedDB.open(...args);}}});let first;try{await journal.snapshot();}catch(e){first=e.message;}try{const recovered=await journal.snapshot();return {first,attempts,empty:Object.keys(recovered.records).length===0};}finally{journal.dispose();}});assert.match(reopen.first,/temporairement/);assert.equal(reopen.attempts,2);assert.equal(reopen.empty,true);
 // Beta introduction is scoped to the signed-in account and never intercepts a deep link.
 assert.equal(new URL(c.page.url()).pathname,'/tracks');assert.equal(await c.page.locator('[data-beta-guide]').count(),0);
 await b.page.goto(origin+'/');await b.page.locator('[data-beta-guide]').waitFor();assert.equal(await b.page.locator('[data-beta-notice]').count(),1);assert.equal(await b.page.locator('.beta-feature-grid>li').count(),9);
 for(const width of [320,390,430]){await b.page.setViewportSize({width,height:844});assert.ok(await b.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
 await b.page.getByRole('button',{name:'Commencer',exact:true}).click();assert.equal(await b.page.evaluate(()=>document.activeElement.tagName),'MAIN');assert.equal(await b.page.locator('[data-beta-guide]').count(),0);await b.page.reload();await b.page.getByRole('heading',{name:'Prêts pour le terrain ?',exact:true}).waitFor();assert.equal(await b.page.locator('[data-beta-guide]').count(),0);assert.equal(await b.page.locator('[data-beta-notice]').count(),1);
 await c.page.goto(origin+'/');await c.page.locator('[data-beta-guide]').waitFor();await b.page.goto(origin+'/profile');await b.page.getByRole('link',{name:/Découvrir l’application/}).click();await b.page.getByRole('heading',{name:'Votre première piste',exact:true}).waitFor();assert.equal(new URL(b.page.url()).pathname,'/profile/discover');assert.equal(await b.page.locator('.beta-feature-grid>li').count(),9);assert.equal(await b.page.locator('[data-beta-dismiss]').count(),0);
 for(const width of [320,390,430]){await b.page.setViewportSize({width,height:844});assert.ok(await b.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
 await b.page.screenshot({path:'/tmp/piste-beta-guide.png',fullPage:true});
 await verifyOfflineOps();
 assert.deepEqual(errors,[]);console.log('PASS automatic account sync: real app save offline/reload/reconnect, second-device hydration without duplicates, third-account isolation, mobile widths; synthetic HTTP/repository only.');
}catch(e){console.log(JSON.stringify({errors,debug:debug.slice(-20),screens:await Promise.all(pages.map(async p=>({url:p.url(),text:(await p.locator('body').innerText()).slice(-4000)})))}));throw e;}finally{await browser.close();}
