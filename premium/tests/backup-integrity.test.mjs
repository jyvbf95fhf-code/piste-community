import test from 'node:test';
import assert from 'node:assert/strict';
import {createPersistenceSync} from '../src/persistence-sync.mjs';
import {createPersistenceJournal} from '../src/persistence-journal.mjs';
import {createOperationalMissionStore} from '../src/operational-missions.mjs';
import {preparePersistenceCandidate} from '../src/persistence-domain-adapters.mjs';
import {createCoachingRemoteQueue} from '../src/coaching-remote-queue.mjs';
import {createCoachingRemoteTransport} from '../src/coaching-remote-transport.mjs';
import {createGpsPose,startGpsPose} from '../src/coaching-gps-model.mjs';

const ownerId='10000000-0000-4000-8000-000000000001',sessionId=crypto.randomUUID(),t=1760000000000;
function memory(){
 const data=new Map();
 return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),
  update(k,f){const result=f(structuredClone(data.get(k)));data.set(k,structuredClone(result));return result;}};
}
function sample(count=3){
 const id='x',gpsTrack=startGpsPose(createGpsPose('ops:'+id,ownerId),t);
 gpsTrack.segments=[Array.from({length:count},(_,i)=>({latitude:48,longitude:7,accuracy:4,timestamp:t+i*1000,receivedAt:t+i*1000}))];
 gpsTrack.elapsedMs=count*1000;gpsTrack.gap=false;
 return preparePersistenceCandidate({kind:'ops',localId:id,value:{id,kind:'operational',status:'En cours',trackingState:'active',gpsOwnerId:ownerId,gpsTrack,journal:[{sequence:1,kind:'start'}]}},{ownerId});
}
const record=(p,id=crypto.randomUUID(),revision=1)=>({schemaVersion:1,id,revision,kind:'ops',updatedAt:new Date(t).toISOString(),deletedAt:null,payload:structuredClone(p)});
function coaching(request,storage=memory(),user=ownerId){
 const queue=createCoachingRemoteQueue({storage:{update:(k,f)=>storage.update(k,v=>f(v??[]))},userId:ownerId,sessionId});
 const client={auth:{getSession:async()=>({data:{session:{user:{id:user},access_token:'fake'}}})}};
 const transport=createCoachingRemoteTransport({client,queue,sessionId,request:async(_,init)=>{
  const body=JSON.parse(init.body);
  const projection={id:sessionId,version:2,phase:'LAYING'};
  return Response.json(body.operation==='read'?{projection}:await request(body,projection));
 }});
 return {transport,queue};
}
for(const [name,reply] of [
 ['missing version',(_,projection)=>({projection})],
 ['wrong session',(_,projection)=>({acknowledgedVersion:2,projection:{...projection,id:'other'}})],
 ['impossible version',(_,projection)=>({acknowledgedVersion:4,projection})],
 ['no projection',()=>({acknowledgedVersion:2})]
])test('Coaching keeps unconfirmed points • '+name,async()=>{
 const {queue,transport}=coaching(reply);
 await queue.appendPoint('pose',{sequence:1});
 await assert.rejects(transport.flush());
 assert.equal((await queue.listPending())[0].points[0].sequence,1);
});
test('Coaching never sends previous owner points after switching accounts',async()=>{
 let calls=0;
 const {queue,transport}=coaching((_,projection)=>{calls++;return {acknowledgedVersion:2,projection}},memory(),'other');
 await queue.appendPoint('pose',{sequence:1});await assert.rejects(transport.flush());
 assert.equal(calls,0);assert.equal((await queue.listPending()).length,1);
});
test('Coaching replays identical sealed batch after lost response without losing later points',async()=>{
 const storage=memory(),sent=[];
 const first=coaching(b=>{sent.push(b);throw Error('offline')},storage);
 await first.queue.appendPoint('pose',{sequence:1});await assert.rejects(first.transport.flush());
 const second=coaching((b,projection)=>{sent.push(b);return {projection,acknowledgedVersion:1}},storage);
 await second.queue.appendPoint('pose',{sequence:2});await second.transport.flush();
 assert.deepEqual(sent[0],sent[1]);assert.notEqual(sent[1].commandId,sent[2].commandId);
 assert.deepEqual(sent[2].payload.points,[{sequence:2}]);assert.deepEqual(await second.queue.listPending(),[]);
});
for(const [name,alter] of [
 ['missing point',p=>p.gpsTrack.segments[0].pop()],
 ['altered coordinate',p=>p.gpsTrack.segments[0][1].latitude=47],
 ['missing journal',p=>delete p.journal],
 ['wrong mission',p=>p.id='other']
])test('OPS retains the local command on '+name,async()=>{
 const journal=createPersistenceJournal({ownerId,storage:memory()});
 const staged=await journal.stage(sample());
 const sync=createPersistenceSync({ownerId,journal,repository:{put:async c=>{const r=record(c.payload,c.id);alter(r.payload);return r;}}});
 await assert.rejects(sync.flush());
 const saved=await journal.snapshot();assert.equal(saved.commands[0].commandId,staged.commandId);
 assert.deepEqual(saved.commands[0].payload,staged.payload);
});
test('OPS retry after a lost response and journal restart uses the original command ID',async()=>{
 const storage=memory(),sent=[];
 let journal=createPersistenceJournal({ownerId,storage});await journal.stage(sample());
 await assert.rejects(createPersistenceSync({ownerId,journal,repository:{put:async c=>{sent.push(c);throw Error('offline')}}}).flush());
 journal=createPersistenceJournal({ownerId,storage});
 await createPersistenceSync({ownerId,journal,repository:{put:async c=>{sent.push(c);return record(c.payload,c.id)}}}).flush();
 assert.deepEqual(sent[0],sent[1]);assert.equal((await journal.pending()).length,0);
});
for(const [name,alter] of [
 ['older revision',r=>r.revision=1],
 ['invalid GPS',r=>r.payload.gpsTrack.segments[0][0].latitude=999],
 ['another owner',r=>r.payload.gpsOwnerId='other'],
 ['unrelated GPS',r=>r.payload.gpsTrack.sessionId='ops:y']
])test('OPS restoration protects the last good copy against '+name,()=>{
 const storage=memory(),s=createOperationalMissionStore({storage,ownerId});
 const r=record(sample().payload,crypto.randomUUID(),2),good=s.restoreCloud(r);
 const before=storage.getItem('piste-v2-ops-cloud:'+ownerId);r.revision=3;alter(r);
 assert.throws(()=>s.restoreCloud(r));assert.equal(storage.getItem('piste-v2-ops-cloud:'+ownerId),before);
 assert.deepEqual(s.get(good.id),good);
});
test('OPS restore reports a full local store without replacing a valid copy',()=>{
 const storage=memory(),s=createOperationalMissionStore({storage,ownerId});
 const r=record(sample().payload),good=s.restoreCloud(r);r.revision=2;
 storage.setItem=()=>{throw new DOMException('Full','QuotaExceededError')};
 assert.throws(()=>s.restoreCloud(r),/espace/i);assert.deepEqual(s.get(good.id),good);
});
test('OPS restores 50,000 points on another simulated device',()=>{
 const s=createOperationalMissionStore({storage:memory(),ownerId}),p=sample(50000).payload;
 const v=s.restoreCloud(record(p));assert.deepEqual(v.gpsTrack,p.gpsTrack);assert.ok(v.gpsNeedsResume);
});
test('OPS checks the compact size before transfer',()=>{
 assert.equal(sample(52000).payload.gpsTrack.segments[0].length,52000);
 assert.throws(()=>sample(95000),/volumineux/);
});
test('a stale tab cannot replace a newer restored revision',()=>{
 const storage=memory(),first=createOperationalMissionStore({storage,ownerId}),second=createOperationalMissionStore({storage,ownerId});
 const r=record(sample().payload,crypto.randomUUID(),2);
 first.restoreCloud(r);r.revision=1;assert.throws(()=>second.restoreCloud(r));
 assert.equal(createOperationalMissionStore({storage,ownerId}).get('cloud-'+r.id).cloudRevision,2);
});
test('restoring different missions in two tabs preserves both copies',()=>{
 const storage=memory(),first=createOperationalMissionStore({storage,ownerId}),second=createOperationalMissionStore({storage,ownerId});
 const one=first.restoreCloud(record(sample().payload));
 const two=second.restoreCloud(record(sample().payload));
 const reopened=createOperationalMissionStore({storage,ownerId});
 assert.ok(reopened.get(one.id));assert.ok(reopened.get(two.id));
});
test('one incomplete OPS must not stall unrelated backup commands',async()=>{
 const journal=createPersistenceJournal({ownerId,storage:memory()});
 const a=await journal.stage(sample());
 const b=await journal.stage({...sample(),localId:'other'});
 const sync=createPersistenceSync({ownerId,journal,repository:{put:async c=>{
  const r=record(c.payload,c.id);if(c.id===a.id)delete r.payload.gpsTrack;return r;
 }}});
 await assert.rejects(sync.flush(),/incomplète/);
 assert.deepEqual((await journal.pending()).map(c=>c.id),[a.id]);
 assert.equal((await journal.lookup({kind:'ops',localId:'other'})).revision,1);
});
test('Coaching rejects another session queue before sending',async()=>{
 const {queue}=coaching(()=>{});await queue.appendPoint('pose',{sequence:1});
 let calls=0;
 const transport=createCoachingRemoteTransport({client:{auth:{getSession:async()=>{calls++;return {data:{session:null}}}}},sessionId:'other',queue});
 await assert.rejects(transport.flush());assert.equal(calls,0);
});
test('reading OPS lists and cloud copies cannot overwrite local drafts in another tab',()=>{
 const storage=memory(),first=createOperationalMissionStore({storage,ownerId}),second=createOperationalMissionStore({storage,ownerId});
 const r=record(sample().payload);
 second.restoreCloud(r);
 const draft=first.createDraft({dog:{name:'A',id:'dog'},handler:{name:'B',id:ownerId}});
 second.restoreCloud({...r,revision:2});second.get('cloud-'+r.id);second.list();
 assert.ok(createOperationalMissionStore({storage,ownerId}).get(draft.id));
});
test('reopening a remote copy preserves unrelated restorations made by another tab',()=>{
 const storage=memory(),first=createOperationalMissionStore({storage,ownerId}),second=createOperationalMissionStore({storage,ownerId});
 const p={id:'x',kind:'operational',status:'Terminée',trackingState:'stopped'};
 const a=first.restoreCloud(record(p)),b=second.restoreCloud(record({...p,id:'y'}));
 first.reopenSavedMission(a.id);
 const reopened=createOperationalMissionStore({storage,ownerId});
 assert.ok(reopened.get(b.id));assert.equal(reopened.get(a.id).cloudReadOnly,false);
});
test('a stale tab cannot overwrite a draft created elsewhere when reopening OPS',()=>{
 const storage=memory(),first=createOperationalMissionStore({storage,ownerId}),second=createOperationalMissionStore({storage,ownerId});
 const r=record({id:'x',kind:'operational',status:'Terminée',trackingState:'stopped',trackingPausedMs:0});
 const cloud=second.restoreCloud(r);
 const draft=first.createDraft({dog:{name:'A',id:'dog'},handler:{name:'B',id:ownerId}});
 assert.throws(()=>second.reopenSavedMission(cloud.id));
 const fresh=createOperationalMissionStore({storage,ownerId});
 assert.ok(fresh.get(draft.id));assert.equal(fresh.get(cloud.id).cloudReadOnly,true);
});
test('OPS start, pause, resume, stop and restore on another device keep both GPS segments and active time',()=>{
 let now=t;
 const s=createOperationalMissionStore({ownerId,storage:memory(),clock:()=>now});
 const {id}=s.createDraft({dog:{name:'A',id:crypto.randomUUID()},handler:{id:ownerId,name:'B'}});
 s.enableGps(id,ownerId);s.startTracking(id);
 const fix=()=>s.appendGpsPoint(id,{timestamp:now,coords:{latitude:48,longitude:7,accuracy:4}});
 fix();now+=1000;fix();s.pauseTracking(id);now+=60000;s.resumeTracking(id);
 now+=1000;fix();now+=1000;fix();const stopped=s.stopTracking(id);
 const data=preparePersistenceCandidate({kind:'ops',localId:id,value:stopped},{ownerId});
 const storage=memory(),other=createOperationalMissionStore({ownerId,storage});
 const copy=other.restoreCloud(record(JSON.parse(JSON.stringify(data.payload))));
 const reload=createOperationalMissionStore({ownerId,storage}).get(copy.id);
 assert.deepEqual(reload.gpsTrack,stopped.gpsTrack);assert.deepEqual(reload.gpsTrack.segments.map(s=>s.length),[2,2]);
 assert.equal(reload.trackingPausedMs,60000);assert.equal(reload.trackingElapsedMs,3000);
 assert.deepEqual(reload.journal,stopped.journal);
});

