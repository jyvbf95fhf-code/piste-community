import test from 'node:test';
import assert from 'node:assert/strict';
import {createCoachingRemoteController} from '../src/coaching-remote-controller.mjs';
import {createOperationalMissionStore} from '../src/operational-missions.mjs';
import {createOperationalGpsController} from '../src/operational-gps-controller.mjs';
import {createOpsLiveRemote} from '../src/ops-live-remote.mjs';

const settle=()=>new Promise(r=>setImmediate(r));
const fix=timestamp=>({timestamp,coords:{latitude:48,longitude:7,accuracy:4}});
const ownerId='11111111-1111-4111-8111-111111111111';
function shared(t){
 let now=Date.now(),watch,version=1,failed=false,lost=false,phase='LAYING';
 const disk=new Map(),commands=new Map(),calls=[],points=[];
 const user={id:ownerId},client={auth:{getUser:async()=>({data:{user}}),getSession:async()=>({data:{session:{user}}})},
  channel:()=>({on(){return this;},subscribe(){}}),removeChannel(){}};
 const navigator={onLine:true,geolocation:{watchPosition(cb){watch=cb;return 0;},clearWatch(){}}};
 const storage={async update(k,f){const list=disk.get(k)||[],next=f(list);if(failed&&next!==list)throw Error('quota');disk.set(k,next);return next;}};
 t.mock.method(Date,'now',()=>now);
 t.mock.method(globalThis,'fetch',async(_,init)=>{
  const b=JSON.parse(init.body);calls.push(b);
  if(!navigator.onLine)throw Error('offline');
  if(b.type&&!commands.has(b.commandId)){
   version++;commands.set(b.commandId,version);
   if(b.type==='gps-batch')points.push(...b.payload.points);
   if(b.type==='finish-pose')phase='TRACK_FINISHED';
   if(lost){lost=false;throw Error('lost response');}
  }
  return Response.json({projection:{id:b.sessionId,version,phase,role:'traceur',recorderSequence:points.at(-1)?.sequence||0},acknowledgedVersion:commands.get(b.commandId)});
 });
 async function open(id='s'){
  const c=createCoachingRemoteController({client,storage,navigator});
  t.after(()=>c.destroy());await c.connect(id);c.resumeGps();return c;
 }
 return {open,calls,points,navigator,rows:(id='s')=>disk.get(JSON.stringify([ownerId,id]))||[],
  fail:v=>{failed=v;},lose:()=>{lost=true;},push(){now+=1000;watch(fix(now));}};
}
test('An accepted fix is written to the original queue even on immediate teardown',async t=>{
 const x=shared(t),c=await x.open();x.push();c.destroy();await settle();
 assert.equal(x.rows()[0]?.points.length,1);
});
test('Switching shared sessions never moves a pending fix to the new session',async t=>{
 const x=shared(t),c=await x.open();x.push();await c.connect('other');await settle();
 assert.equal(x.rows()[0]?.points.length,1);assert.equal(x.rows('other').length,0);
});
test('30 min offline then reload and lost acknowledgement preserves 1800 fixes exactly once',async t=>{
 const x=shared(t),c=await x.open();x.navigator.onLine=false;x.calls.length=0;
 for(let i=1;i<=1800;i++){
  x.push();if(i%5===0)await c.flush().catch(()=>{});
 }
 await settle();assert.equal(x.calls.length,0);assert.equal(x.rows().length,30);
 assert.equal(x.rows().flatMap(b=>b.points).length,1800);
 c.destroy();x.navigator.onLine=true;x.lose();
 const next=await x.open();await next.flush().catch(()=>{});await next.flush();
 assert.deepEqual(x.points.map(p=>p.sequence),Array.from({length:1800},(_,i)=>i+1));
 assert.equal(x.rows().length,0);
});
test('Local failure blocks finish until the point can be written and confirmed',async t=>{
 const x=shared(t),c=await x.open();x.fail(true);x.push();await settle();
 await assert.rejects(c.command('finish-pose'));
 assert.equal(x.calls.some(b=>b.type==='finish-pose'),false);
 x.fail(false);await c.command('finish-pose');
 assert.deepEqual(x.calls.filter(b=>b.type).map(b=>b.type),['gps-batch','finish-pose']);
 assert.equal(x.points.length,1);
});
test('OPS explicit offline periods do not exhaust server retry limits',async()=>{
 let online=false,calls=0;
 const remote=createOpsLiveRemote({ownerId,storage:{getItem:()=>null},online:()=>online,call:async()=>{calls++;if(!online)throw Error('offline');return [];}});
 for(let i=0;i<5;i++)await remote.refresh();
 assert.equal(calls,0);assert.equal(remote.view().retryPaused,false);
 online=true;await remote.refresh();assert.equal(remote.view().connection,'connected');
});
function local(){
 let failed=false,now=Date.now();const disk=new Map();
 const storage={getItem:k=>disk.get(k)??null,setItem(k,v){if(failed)throw Error('quota');disk.set(k,v);}};
 const open=()=>createOperationalMissionStore({ownerId,storage,clock:()=>now,idFactory:()=> 'm'});
 const store=open();
 const {id}=store.createDraft({dog:{id:'d',name:'Dog'},handler:{id:'u',name:'Test'},time:{disappearanceAt:new Date(now-60000).toISOString()}});
 store.enableGps(id,ownerId);store.startTracking(id);
 return {store,id,open,fail:value=>{failed=value;},push(){now+=1000;store.appendGpsPoint(id,fix(now));}};
}
test('OPS preserves last fix and stop on transient storage failure and reconnection',()=>{
 const x=local(),events=new EventTarget();
 const c=createOperationalGpsController({document:{defaultView:events,addEventListener(){},removeEventListener(){}},getStore:()=>x.store,getContext:()=>({})});
 x.push();x.fail(true);x.push();x.store.stopTracking(x.id);assert.ok(x.store.persistenceWarning());
 x.fail(false);events.dispatchEvent(new Event('online'));
 const m=x.open().get(x.id);assert.equal(m.trackingState,'stopped');assert.equal(m.gpsTrack.segments[0].length,2);
 c.dispose();
});
test('OPS retry cannot replace a newer snapshot from another tab',()=>{
 const x=local();x.push();const other=x.open();x.fail(true);x.push();x.fail(false);other.stopTracking(x.id);
 x.store.retryLocalSave();assert.equal(x.open().get(x.id).trackingState,'stopped');assert.ok(x.store.persistenceWarning());
});
test('A lost finish response never triggers a second finish after confirmation by read',async t=>{
 const x=shared(t),c=await x.open();
 x.lose();await c.command('finish-pose');
 assert.equal(c.view().projection.phase,'TRACK_FINISHED');
 assert.equal(x.calls.at(-1).operation,'read');
 await c.command('finish-pose');
 assert.equal(x.calls.filter(b=>b.type==='finish-pose').length,1);
 assert.equal(c.view().projection.phase,'TRACK_FINISHED');
});
test('Repeated network transitions preserve order and stay within the 60 point batch limit',async t=>{
 const x=shared(t),c=await x.open();
 for(let cycle=0;cycle<5;cycle++){
  x.navigator.onLine=false;
  for(let i=0;i<75;i++)x.push();
  await c.flush();x.navigator.onLine=true;x.lose();
  await assert.rejects(c.flush());await Promise.all([c.flush(),c.flush()]);
 }
 assert.deepEqual(x.points.map(p=>p.sequence),Array.from({length:375},(_,i)=>i+1));
 assert.ok(x.calls.filter(b=>b.type==='gps-batch').every(b=>b.payload.points.length<=60));
 assert.equal(x.rows().length,0);
});
test('An offline finish can be requested again after reconnecting and drains all points first',async t=>{
 const x=shared(t),c=await x.open();x.navigator.onLine=false;x.push();
 await assert.rejects(c.command('finish-pose'));assert.equal(x.rows()[0].points.length,1);
 assert.equal(x.calls.some(b=>b.type),false);
 x.navigator.onLine=true;await c.command('finish-pose');
 assert.deepEqual(x.calls.filter(b=>b.type).map(b=>b.type),['gps-batch','finish-pose']);
});
test('Switching sessions retries a pending write against the old session before replacing its queue',async t=>{
 const x=shared(t),c=await x.open();x.fail(true);x.push();await settle();x.fail(false);
 await c.connect('other');assert.equal(x.rows()[0]?.points.length,1);assert.equal(x.rows('other').length,0);
});
test('OPS recovers 30 minutes from local storage after a simulated restart without bridging the gap',()=>{
 const x=local();
 for(let i=0;i<1800;i++)x.push();
 const reopened=x.open(),m=reopened.get(x.id);
 assert.equal(m.gpsNeedsResume,true);assert.equal(m.gpsTrack.segments[0].length,1800);
 reopened.resumeGps(x.id,ownerId);
 const next=reopened.appendGpsPoint(x.id,{...fix(m.gpsTrack.segments[0].at(-1).timestamp+1000),coords:{latitude:48.01,longitude:7,accuracy:4}});
 assert.equal(next.gpsTrack.segments.length,2);
 assert.equal(next.gpsTrack.distanceM,0);
});
