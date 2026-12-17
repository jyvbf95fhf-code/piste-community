// Run from premium with node --test tests/ops-two-hours.stress.mjs (~1 min).
// Real OPS store, journal, GPS, sync and restore logic. Time, storage, rescue and backend are simulated.
// 5 x 24 min tracking, nine one-minute pauses. The network drops 27 min before
// local completion and recovers 3 min later. The rescue snapshot has committed before restart.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createOperationalMissionStore} from '../src/operational-missions.mjs';
import {gpsDistance} from '../src/coaching-gps-model.mjs';
import {ranges} from '../src/ops-departures.mjs';
import {createPersistenceSync} from '../src/persistence-sync.mjs';
import {createPersistenceJournal} from '../src/persistence-journal.mjs';
import {preparePersistenceCandidate} from '../src/persistence-domain-adapters.mjs';

test('OPS 2 h, cinq départs, récupération sur quota, clôture hors ligne et archive distante',async t=>{
 const ownerId=crypto.randomUUID(),id=crypto.randomUUID(),data=new Map();
 let now=1760000000000,copy,full=false,failures=0;
 const storage={
  getItem:k=>data.get(k)??null,
  setItem(k,v){
   if(full&&k==='piste-v2-ops-gps:'+ownerId){failures++;throw new DOMException('quota','QuotaExceededError');}
   data.set(k,v);
  },
  removeItem:k=>data.delete(k),
  update(k,f){const result=f(structuredClone(data.get(k)));data.set(k,structuredClone(result));return result;}
 };
 const rescue={ownerId,take:()=>copy,save:async(base,json)=>{
  copy={ownerId,base,json,version:1,revision:'qa'};return true;
 },clear:async()=>{copy=null;}};
 const open=()=>createOperationalMissionStore({storage,ownerId,rescue,idFactory:()=>id,clock:()=>now});
 let s=open();
 s.createDraft({dog:{id:'d',name:'QA'},handler:{id:ownerId,name:'QA'}});
 s.enableGps(id,ownerId);s.startTracking(id);
 const expected=[],lengths=[0,0,0,0,0];
 let prev=null,offlineAt;
 const sent=[],remote=new Map();
 let lost=false;
 const repository={put:async c=>{
  sent.push(c.commandId);
  if(now-offlineAt<1800000)throw Error('offline');
  if(!remote.has(c.commandId)){
   remote.set(c.commandId,{schemaVersion:1,id:c.id,revision:c.expectedRevision+1,kind:'ops',updatedAt:new Date(now).toISOString(),deletedAt:null,payload:structuredClone(c.payload)});
   if(!lost){lost=true;throw Error('ack lost');}
  }
  return remote.get(c.commandId);
 }};
 const makeJournal=()=>createPersistenceJournal({ownerId,storage});
 const flush=journal=>createPersistenceSync({ownerId,journal,repository}).flush();
 const sample=(latitude,longitude)=>s.appendGpsPoint(id,{timestamp:now,coords:{latitude,longitude,accuracy:4}});
 const initial=makeJournal();
 const dog=await initial.stage({kind:'dog',localId:'d',payload:{id:'d',name:'QA'}});
 await initial.acknowledge({commandId:dog.commandId,record:{id:dog.id,schemaVersion:1,kind:'dog',revision:1,updatedAt:new Date(now).toISOString(),deletedAt:null,payload:dog.payload}});
 const stage=(j,m)=>j.stageChanged(preparePersistenceCandidate({kind:'ops',localId:id,value:m},{ownerId}));
 for(let i=0;i<7200;i++){
  const attempt=Math.floor(i/1440);
  if(i&&i%720===0){
   s.pauseTracking(id);now+=30000;sample(47,6);now+=30000;
   if(i%1440===0)s.newDeparture(id);else s.resumeTracking(id);
   prev=null;
  }
  if(i===5700){
   offlineAt=now;
   const j=makeJournal();await stage(j,s.get(id));await assert.rejects(flush(j),/offline/);
  }
  if(i===6200)full=true;
  if(i===6300){
   s=open();assert.equal(s.recoveredFromRescue(),true);
   assert.equal(s.get(id).gpsNeedsResume,true);
   assert.equal(s.get(id).gpsTrack.segments.flat().length,i);
   s.resumeGps(id,ownerId);prev=null;
  }
  if(i===6400){full=false;s.retryLocalSave();assert.equal(copy,null);}
  const angle=attempt*2*Math.PI/5,m=i%1440;
  const point={latitude:48+m*Math.cos(angle)/111195,longitude:7+m*Math.sin(angle)/74500,accuracy:4,timestamp:now,receivedAt:now};
  if(prev)lengths[attempt]+=gpsDistance(prev,point);
  prev=point;expected.push(point);
  sample(point.latitude,point.longitude);now+=1000;
  if(i%1440===1439)t.diagnostic('Points injectés '+(i+1));
 }
 assert.ok(failures>=200);
 function verify(m){
  assert.equal(m.trackingElapsedMs,7200000);
  assert.deepEqual(m.gpsTrack.segments.flat(),expected);
  const runs=ranges(m.gpsTrack);
  assert.equal(runs.length,5);assert.equal(new Set(runs.map(r=>r.color)).size,5);
  for(const [i,r] of runs.entries()){
   assert.ok(Math.abs(r.distance-lengths[i])<0.001);
   assert.equal(r.elapsed,1440000);
  }
  assert.ok(Math.abs(m.gpsTrack.distanceM-lengths.reduce((a,b)=>a+b))<0.001);
 }
 assert.equal(now-offlineAt,1620000);
 s.stopTracking(id);s.complete(id);verify(open().get(id));
 const journal=makeJournal();

 await stage(journal,s.get(id));await assert.rejects(flush(journal),/offline/);
 now=offlineAt+1800000;
 assert.equal((await makeJournal().pending()).length,2);
 await assert.rejects(flush(makeJournal()),/ack lost/);
 await flush(makeJournal());assert.equal(new Set(sent.slice(0,4)).size,1);assert.equal(remote.size,2);
 assert.equal((await makeJournal().pending()).length,0);
 const device=createOperationalMissionStore({ownerId,storage:{getItem:()=>null,setItem(){}}});
 verify(device.restoreCloud([...remote.values()].at(-1)));
 s.archive(id);const archive=open().get(id);verify(archive);
 assert.equal(archive.status,'Archivée');
 await stage(makeJournal(),archive);await flush(makeJournal());
 assert.equal((await makeJournal().pending()).length,0);
 assert.equal(new Set([...remote.values()].map(row=>row.id)).size,1);
 const restored=device.restoreCloud([...remote.values()].at(-1));
 assert.equal(restored.status,'Archivée');verify(restored);
 assert.equal(remote.size,3);
 t.diagnostic(JSON.stringify({meters:archive.gpsTrack.distanceM,segments:archive.gpsTrack.segments.length,failures,chars:s.savedCharacters()}));
});
