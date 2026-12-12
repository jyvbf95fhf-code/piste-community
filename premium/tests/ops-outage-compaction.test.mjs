import test from 'node:test';
import assert from 'node:assert/strict';
import {createAccountAutoSync} from '../src/account-auto-sync.mjs';
import {createOperationalMissionStore} from '../src/operational-missions.mjs';
import {createPersistenceJournal} from '../src/persistence-journal.mjs';
import {createPersistenceSync} from '../src/persistence-sync.mjs';
import {outageSnapshot} from './fixtures/ops-outage.mjs';

const ownerId=crypto.randomUUID(),start=1760000000000;
const ops=n=>outageSnapshot(ownerId,start,n);
function fixture(){
 let state,fail=false;
 const storage={update(_,f){
  const next=f(structuredClone(state));
  if(fail)throw Error('quota');
  state=structuredClone(next);return next;
 }};
 const open=()=>createPersistenceJournal({ownerId,storage});
 return {open,fail:value=>{fail=value;}};
}
const ack=c=>({kind:c.kind,id:c.id,schemaVersion:1,revision:c.expectedRevision+1,payload:structuredClone(c.payload),deletedAt:null,updatedAt:new Date(start).toISOString()});

test('OPS: preserve first command and only newest complete automatic GPS continuation across restarts',async()=>{
 const {open}=fixture(),j=open(),head=await j.stageChanged(ops(30));
 await j.stageChanged(ops(60));
 for(const n of [90,120,180,3600,3610])await open().stageChanged(ops(n));
 const rows=await j.pending();
 assert.equal(rows.length,2);assert.deepEqual(rows[0],head);
 assert.deepEqual(rows[1].payload,ops(3610).payload);
 assert.deepEqual(rows[1].payload.gpsTrack.segments.map(s=>s.length),[3600,10]);
});
test('OPS: new fixes during a lost response never replace the in-flight command or its promoted successor',async()=>{
 const {open}=fixture(),j=open(),second=open(),sent=[];
 await j.stageChanged(ops(30));await j.stageChanged(ops(60));
 const repo={async put(command){
  sent.push(structuredClone(command));
  if(sent.length===1){await second.stageChanged(ops(90));throw Error('offline');}
  if(sent.length===3){await second.stageChanged(ops(120));await second.stageChanged(ops(150));throw Error('offline');}
  return ack(command);
 }};
 const flush=()=>createPersistenceSync({ownerId,journal:open(),repository:repo}).flush();
 await assert.rejects(flush(),/offline/);await assert.rejects(flush(),/offline/);await flush();
 assert.deepEqual(sent[0],sent[1]);assert.deepEqual(sent[2],sent[3]);
 assert.deepEqual(sent.map(c=>c.payload.gpsTrack.segments[0].length),[30,30,90,90,150]);
 assert.deepEqual(sent.map(c=>c.expectedRevision),[0,0,1,1,2]);
 assert.deepEqual(await j.pending(),[]);
});
for(const [what,edit] of [
 ['a changed coordinate',p=>p.gpsTrack.segments[0][1].latitude+=0.00001],
 ['a changed time',p=>p.gpsTrack.segments[0][0].timestamp++],
 ['a segment split',p=>p.gpsTrack.segments.push(p.gpsTrack.segments[0].splice(5))],
 ['a pause',p=>p.trackingState='paused'],
 ['a field event',p=>p.events.push({id:'new'})],
 ['a journal entry',p=>p.journal.push({kind:'note'})],
 ['a mission edit',p=>p.details={note:'updated'}],
 ['a different GPS owner',p=>p.gpsOwnerId=crypto.randomUUID()],
 ['a shorter track',p=>p.gpsTrack.segments[0].splice(4)],
 ['a time regression',p=>p.gpsTrack.elapsedMs=0]
])test('OPS: keep both sides of '+what,async()=>{
 const j=fixture().open();await j.stageChanged(ops(5));
 const previous=await j.stageChanged(ops(10)),next=ops(15);edit(next.payload);
 await j.stageChanged(next);const rows=await j.pending();
 assert.equal(rows.length,3);assert.deepEqual(rows[1],previous);
});
test('OPS: manual saves, conflicts and failed local transactions are preserved',async()=>{
 const {open,fail}=fixture(),j=open();
 await j.stageChanged(ops(5));const manual=await j.stage(ops(10));await j.stageChanged(ops(15));
 const before=await j.pending();assert.equal(before.length,3);assert.deepEqual(before[1],manual);
 fail(true);await assert.rejects(j.stageChanged(ops(20)),/quota/);fail(false);
 assert.deepEqual(await open().pending(),before);
 await j.markConflict(manual);await j.stageChanged(ops(25));
 assert.deepEqual((await j.snapshot()).commands.map(c=>c.commandId),before.map(c=>c.commandId));
});
test('OPS: offline auto-sync with a live mission, an unrelated dog and a final stop',async()=>{
 const journal=fixture().open(),dog={id:'dog-test',name:'Test'};
 await journal.stage({kind:'dog',localId:dog.id,payload:dog});
 let now=start;
 const disk=new Map(),storage={getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,v)};
 const store=createOperationalMissionStore({storage,ownerId,clock:()=>now});
 const {id}=store.createDraft({dog,handler:{id:ownerId,name:'Test'}});
 store.enableGps(id,ownerId);store.startTracking(id);
 const sync=createAccountAutoSync({ownerId,getOwnerId:()=>ownerId,journal,repository:{},clock:()=>now,online:()=>false,
  getSources:()=>({missions:store.list()})});
 for(let i=1;i<=180;i++){
  now+=1000;
  store.appendGpsPoint(id,{timestamp:now,coords:{latitude:48+i/1e5,longitude:7,accuracy:4}});
  if(i%30===0)assert.deepEqual((await sync.cycle()).errors,[]);
 }
 const stopped=store.stopTracking(id);
 assert.deepEqual((await sync.cycle()).errors,[]);
 const rows=await journal.pending();
 assert.deepEqual(rows.map(c=>c.kind),['dog','ops','ops','ops']);
 assert.deepEqual(rows.slice(1).map(c=>c.payload.trackingState),['active','active','stopped']);
 assert.deepEqual(rows.slice(1).map(c=>c.payload.gpsTrack.segments[0].length),[30,180,180]);
 assert.deepEqual(rows.at(-1).payload.gpsTrack,stopped.gpsTrack);
 assert.deepEqual(rows.at(-1).payload.journal,stopped.journal);
 sync.dispose();
});
test('OPS: unmarked snapshots from an older app version stay untouched',async()=>{
 let data;
 const storage={update(_,f){return data=f(data);}};
 const open=()=>createPersistenceJournal({ownerId,storage});
 const journal=open();
 await journal.stageChanged(ops(5));await journal.stageChanged(ops(10));
 for(const row of Object.values(data.records))delete row.gpsDraftId;
 const legacy=structuredClone(data.commands);
 await open().stageChanged(ops(15));await open().stageChanged(ops(20));
 assert.deepEqual(data.commands.slice(0,2),legacy);
 assert.equal(data.commands.length,3);
 assert.deepEqual(data.commands[2].payload,ops(20).payload);
});
