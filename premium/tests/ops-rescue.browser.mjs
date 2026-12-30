import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const profile=await mkdtemp(join(tmpdir(),'ops-rescue-'));
const ownerId=crypto.randomUUID();
let context;
async function launch(){
 context=await chromium.launchPersistentContext(profile,{executablePath:process.env.PISTE_CHROMIUM_PATH,args:['--no-sandbox'],headless:true});
 const page=await context.newPage();
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.origin!=='https://piste.test')return route.abort();
  if(url.pathname==='/')return route.fulfill({body:'<!doctype html>',contentType:'text/html'});
  if(!url.pathname.startsWith('/src/'))return route.abort();
  const body=await readFile(new URL('..'+url.pathname,import.meta.url));
  return route.fulfill({body,contentType:'text/javascript'});
 });
 await page.goto('https://piste.test/');
 await page.evaluate(async()=>{
  const {openOpsRescue}=await import('/src/ops-rescue.mjs');
  const {createOperationalMissionStore}=await import('/src/operational-missions.mjs');
  window.start=async(ownerId,clock=Date.now)=>{
   const rescue=await openOpsRescue(ownerId,indexedDB);
   const store=createOperationalMissionStore({ownerId,storage:localStorage,clock,rescue});
   return {rescue,store};
  };
 });
 await context.setOffline(true);
 return page;
}
try{
 let page=await launch();
 const saved=await page.evaluate(async owner=>{
  let now=1760000000000;
  const {store,rescue}=await start(owner,()=>now);
  const {id}=store.createDraft({dog:{name:'QA',id:'dog'},handler:{name:'QA',id:owner}});
  store.enableGps(id,owner);store.startTracking(id);
  const fix=()=>{now+=1000;store.appendGpsPoint(id,{timestamp:now,coords:{latitude:48,longitude:7,accuracy:4}});};
  fix();
  const key='piste-v2-ops-gps:'+owner;
  // Exhaust the emergency reserve too, otherwise a first quota error is transparently retried.
  localStorage.removeItem('piste-v2-ops-padding-v1');
  let fill='a'.repeat(1024*1024);
  while(fill.length>200){
   try{localStorage.setItem('filler',(localStorage.getItem('filler')||'')+fill);}
   catch{fill=fill.slice(0,fill.length/2);}
  }
  for(let i=0;i<30;i++)fix();
  store.pauseTracking(id);now+=60000;store.resumeTracking(id);fix();fix();
  if(!await rescue.settled())throw Error('Rescue not committed');
  return {id,now,warning:store.persistenceWarning(),primary:JSON.parse(localStorage.getItem(key)).missions[0].gpsTrack.segments.flat().length};
 },ownerId);
 assert.ok(saved.primary<33);assert.match(saved.warning,/secours OPS enregistrée/);
 await page.close({runBeforeUnload:false});await context.close();
 page=await launch();
 const restored=await page.evaluate(async({id,owner,now})=>{
  const other=await start(crypto.randomUUID());
  if(other.store.list().length)throw Error('Other account');
  // A killed browser may retain the committed IDB record but lose localStorage.
  const key='piste-v2-ops-gps:'+owner,raw=localStorage.getItem(key);
  localStorage.removeItem(key);
  const missing=await start(owner,()=>now);
  if(!missing.store.recoveredFromRescue()||missing.store.get(id).gpsTrack.segments.flat().length!==33)
   throw Error('Missing primary snapshot must not hide a committed rescue');
  missing.rescue.close();
  localStorage.setItem(key,raw);
  const {store,rescue}=await start(owner,()=>now);
  const track=store.get(id);
  if(!store.recoveredFromRescue()||!track.gpsNeedsResume)throw Error('Recovery missing');
  store.retryLocalSave();await rescue.settled();
  now+=120000;store.resumeGps(id,owner);
  store.appendGpsPoint(id,{timestamp:now,coords:{latitude:48,longitude:7,accuracy:4}});
  store.stopTracking(id);
  if(!await rescue.settled())throw Error('Offline stop not saved');
  return [track.gpsTrack.segments.map(s=>s.length),track.trackingPausedMs];
 },{...saved,owner:ownerId});
 assert.deepEqual(restored,[[31,2],60000]);
 await context.close();page=await launch();
 const final=await page.evaluate(async({id,owner})=>{
  const {store,rescue}=await start(owner);
  if(!store.recoveredFromRescue())throw Error('Missing stop');
  localStorage.removeItem('filler');store.retryLocalSave();
  if(!await rescue.settled())throw Error('Cleanup failed');
  const fresh=await start(owner),mission=fresh.store.get(id);
  return [fresh.store.recoveredFromRescue(),mission.trackingState,mission.gpsTrack.segments.map(s=>s.length),mission.trackingPausedMs,store.persistenceWarning()];
 },{id:saved.id,owner:ownerId});
 assert.deepEqual(final,[false,'stopped',[31,2,1],60000,'']);
 const isolation=await page.evaluate(async()=>{
  const {openOpsRescue}=await import('/src/ops-rescue.mjs');
  const {inventoryAccountTestData,resetAccountTestData,ACCOUNT_TEST_RESET_TARGET}=await import('/src/account-test-data-reset.mjs');
  const options={...ACCOUNT_TEST_RESET_TARGET,ownerVerified:true,storage:localStorage,indexedDB};
  const open=()=>openOpsRescue(options.ownerId,indexedDB);
  const a=await open(),b=await open();
  if(!await a.save(null,'first')||await b.save(null,'stale'))throw Error('Concurrent overwrite');
  const inventory=await inventoryAccountTestData(options);
  if(JSON.parse(inventory.backupJson).opsRescue.json!=='first')throw Error('Incomplete export');
  await a.save(null,'second');
  const stale=await resetAccountTestData({...options,inventory,discardConfirmed:true});
  if(stale.ok)throw Error('Changed rescue must invalidate reset');
  const fresh=await inventoryAccountTestData(options);
  const result=await resetAccountTestData({...options,inventory:fresh,discardConfirmed:true});
  return result.ok&&(await open()).take()===undefined;
 });
 assert.equal(isolation,true);
 console.log('OPS rescue: 34 fixes, pause, offline stop, isolation and two browser restarts OK');
}finally{await context?.close();await rm(profile,{recursive:true,force:true});}
