import test from 'node:test';
import assert from 'node:assert/strict';
import {createCoachingRemoteQueue} from '../src/coaching-remote-queue.mjs';
import {createCoachingRemoteTransport} from '../src/coaching-remote-transport.mjs';
import {createRemoteSession,reduceRemoteSession,projectRemoteSession} from '../src/server/coaching-service.mjs';
import {packGps} from '../src/coaching-gps-delta.mjs';
import {createPersistenceJournal} from '../src/persistence-journal.mjs';
import {createPersistenceSync} from '../src/persistence-sync.mjs';
import {createOperationalMissionStore} from '../src/operational-missions.mjs';
import {outageSnapshot} from '../tests/fixtures/ops-outage.mjs';

const start=1760000000000,ownerId=crypto.randomUUID();
const ops=n=>outageSnapshot(ownerId,start,n);
function fix(i){
 const timestamp=start+i*5000;
 return {timestamp,capturedAt:timestamp,sequence:i,segmentId:i<=720?'first':'second',
  coords:{latitude:48+i/100000,longitude:7+i/200000,accuracy:4}};
}
function memory(){
 const disk=new Map();
 return {getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,v),
  update(k,f){const result=f(structuredClone(disk.get(k)));disk.set(k,structuredClone(result));return result;}};
}

for(const delay of [2,48])for(const kind of ['pose','search'])test('2h Coaching '+kind+' synced after '+delay+'h'+' • restart, lost reply, replay and exact GPS segments',async()=>{
 const id=crypto.randomUUID(),owner={id:ownerId,name:'Test'},search=kind==='search';
 let state=createRemoteSession({id,owner,role:search?'driver':'traceur',scenario:search?'external_traceur':'connected_traceur',mode:'normal',dogName:'Test',now:start});
 const apply=(type,payload,now=start)=>{state=reduceRemoteSession(state,{userId:ownerId,type,payload,now});};
 if(search)apply('external-ready',{});
 apply(search?'start-search':'start-pose',{fix:fix(0),segmentId:'first'});
 const disk=memory(),batches=new Map(),now=start+delay*3600000;
 const queue=()=>createCoachingRemoteQueue({userId:ownerId,sessionId:id,storage:{update:(k,f)=>disk.update(k,v=>f(v??[]))}});
 const client={auth:{getSession:async()=>({data:{session:{user:owner}}})}};
 let lost=false,replays=0;
 const transport=q=>createCoachingRemoteTransport({client,queue:q,sessionId:id,request:async(_,init)=>{
  const b=JSON.parse(init.body);
  let acknowledgedVersion;
  if(b.type){
   const old=batches.get(b.commandId);
   if(old){assert.deepEqual(old.payload,b.payload);acknowledgedVersion=old.version;replays++;}
   else{
    assert.equal(b.expectedVersion,state.version);
    apply(b.type,b.payload,now);acknowledgedVersion=state.version;
    batches.set(b.commandId,{payload:b.payload,version:state.version});
    if(!lost&&batches.size===12){lost=true;throw Error('response lost after commit');}
   }
  }
  return Response.json(await packGps({acknowledgedVersion,projection:projectRemoteSession(state,ownerId,now)},b.gpsCursor));
 }});
 const first=queue();
 for(let i=1;i<=1440;i+=60)await first.enqueue({kind,batchId:crypto.randomUUID(),sealed:true,points:Array.from({length:60},(_,j)=>fix(i+j))});
 const second=queue(),a=transport(second);
 await assert.rejects(a.flush());assert.equal(lost,true);a.disconnect();
 const third=queue();assert.equal((await third.listPending()).length,13);
 const b=transport(third);await b.flush();
 assert.equal(batches.size,24);assert.equal(replays,1);assert.deepEqual(await third.listPending(),[]);
 const p=(await b.getProjection()).projection;
 assert.equal(p.recorderSequence,1440);
 assert.deepEqual(p[kind].segments.map(s=>s.length),[721,720]);
 assert.deepEqual(p[kind].segments.flat().map(({timestamp,latitude,longitude,accuracy})=>({timestamp,latitude,longitude,accuracy})),
  Array.from({length:1441},(_,i)=>({timestamp:fix(i).timestamp,...fix(i).coords})));
 b.disconnect();
});

test('OPS 2h • response lost after commit, new points, restart and restore on another device',async()=>{
 const storage=memory(),server=new Map(),sent=[];
 const open=()=>createPersistenceJournal({ownerId,storage});
 const repository={async put(command){
  sent.push(command.commandId);
  const prior=server.get(command.commandId);
  if(prior){assert.deepEqual(prior.payload,command.payload);return prior;}
  assert.equal(command.expectedRevision,server.size);
  const record={schemaVersion:1,kind:'ops',id:command.id,revision:server.size+1,updatedAt:new Date(start+7200000).toISOString(),deletedAt:null,payload:JSON.parse(JSON.stringify(command.payload))};
  server.set(command.commandId,record);
  if(server.size===1)throw Error('response lost after commit');
  return record;
 }};
 let journal=open();
 await journal.stageChanged(ops(3600));
 await assert.rejects(createPersistenceSync({ownerId,journal,repository}).flush(),/response lost/);
 const latest=ops(7200);await journal.stageChanged(latest);journal=open();
 await createPersistenceSync({ownerId,journal,repository}).flush();
 assert.equal(sent.length,3);assert.equal(sent[0],sent[1]);assert.equal(server.size,2);
 assert.deepEqual(await journal.pending(),[]);
 const other=memory(),openOther=()=>createOperationalMissionStore({ownerId,storage:other});
 const copy=openOther().restoreCloud(server.get(sent[2]));
 const restored=openOther().get(copy.id);
 assert.deepEqual(restored.gpsTrack,latest.payload.gpsTrack);
 assert.deepEqual(restored.journal,latest.payload.journal);
 assert.equal(restored.gpsNeedsResume,true);
});

for(const invalid of [false,true])test('Coaching • mixed 24h batch '+(invalid?'stays queued on invalid GPS':'is confirmed in full'),async()=>{
 const id=crypto.randomUUID(),owner={id:ownerId,name:'Test'},now=start+86400000+6000;
 const initial=createRemoteSession({id,owner,role:'traceur',mode:'normal',dogName:'Test',now:start});
 let state=reduceRemoteSession(initial,{userId:ownerId,type:'start-pose',payload:{fix:fix(0),segmentId:'first'},now:start});
 const disk=memory(),q=()=>createCoachingRemoteQueue({userId:ownerId,sessionId:id,storage:{update:(k,f)=>disk.update(k,v=>f(v??[]))}});
 const queue=q(),batch={kind:'pose',sealed:true,batchId:crypto.randomUUID(),points:[fix(1),fix(2)]};
 if(invalid)batch.points[1].coords.accuracy=100;
 await queue.enqueue(batch);
 const transport=createCoachingRemoteTransport({queue,sessionId:id,client:{auth:{getSession:async()=>({data:{session:{user:owner}}})}},
  request:async(_,init)=>{
   const b=JSON.parse(init.body);
   if(b.type)try{
    state=reduceRemoteSession(state,{userId:ownerId,type:b.type,payload:b.payload,now});
   }catch(e){return Response.json({error:e.message},{status:e.status});}
   return Response.json({projection:projectRemoteSession(state,ownerId,now),acknowledgedVersion:b.type?state.version:undefined});
  }});
 if(invalid)await assert.rejects(transport.flush(),/Point GPS inexploitable/);
 else await transport.flush();
 transport.disconnect();assert.deepEqual(await q().listPending(),invalid?[batch]:[]);
 assert.equal(state.recorders.tracer.sequence,invalid?0:2);
 assert.deepEqual(state.tracer.gpsPose.segments[0].map(p=>p.timestamp),invalid?[start]:[start,start+5000,start+10000]);
});
