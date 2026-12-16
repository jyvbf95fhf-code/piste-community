import test from 'node:test';
import assert from 'node:assert/strict';
import {createOperationalMissionStore} from '../src/operational-missions.mjs';
import {openOpsRescue} from '../src/ops-rescue.mjs';

function fixture(){
 const ownerId=crypto.randomUUID(),key='piste-v2-ops-gps:'+ownerId;
 let raw=null,full=false,copy,cleared=0,now=1760000000000;
 const storage={getItem:k=>k===key?raw:null,setItem(k,v){if(full)throw Error('quota');raw=v;}};
 const rescue={ownerId,take:()=>copy,save:async(base,json)=>{copy={ownerId,base,json,version:1,revision:'a'};return true;},clear:()=>{copy=null;cleared++;}};
 const open=()=>createOperationalMissionStore({ownerId,storage,rescue,clock:()=>now});
 const store=open();
 const draft=s=>s.createDraft({dog:{name:'QA',id:'dog'},handler:{name:'QA',id:ownerId}});
 const {id}=draft(store);store.enableGps(id,ownerId);store.startTracking(id);
 full=true;now+=1000;
 store.appendGpsPoint(id,{timestamp:now,coords:{latitude:48,longitude:7,accuracy:4}});
 return {open,ownerId,id,rescue,copy,storage,draft,raw:()=>raw,free:()=>{full=false;},cleared:()=>cleared};
}
test('emergency copy is retained until a verified primary write',()=>{
 const f=fixture(),s=f.open(),before=f.cleared();
 assert.equal(s.recoveredFromRescue(),true);
 assert.equal(s.get(f.id).gpsNeedsResume,true);
 s.retryLocalSave();assert.equal(f.cleared(),before);
 f.free();s.retryLocalSave();
 assert.equal(f.cleared(),before+1);
 assert.equal(f.open().get(f.id).gpsTrack.segments.flat().length,1);
});
test('a concurrent newer primary snapshot cannot be replaced by rescue',()=>{
 const f=fixture();f.free();
 const current=createOperationalMissionStore({ownerId:f.ownerId,storage:f.storage});
 const other=f.draft(current),raw=f.raw(),s=f.open();
 assert.equal(s.recoveredFromRescue(),false);assert.ok(s.get(other.id));assert.equal(raw,f.raw());
});
for(const kind of ['invalid JSON','wrong owner','removed mission','bad GPS','wrong version']){
 test('recovery rejects '+kind+' without replacing primary data',()=>{
  const f=fixture(),raw=f.raw(),data=JSON.parse(f.copy.json);
  if(kind==='wrong owner')data.missions[0].ownerUserId='other';
  if(kind==='removed mission')data.missions=[];
  if(kind==='bad GPS')data.missions[0].gpsTrack.segments[0][0].latitude=999;
  if(kind==='wrong version')f.copy.version=2;
  f.copy.json=kind==='invalid JSON'?'{':JSON.stringify(data);
  const s=f.open();assert.equal(s.recoveredFromRescue(),false);
  assert.equal(s.get(f.id).gpsTrack.segments.length,0);assert.equal(f.raw(),raw);
 });
}
test('failure to open IndexedDB leaves the primary store usable',async()=>{
 assert.equal(await openOpsRescue('owner',{open(){throw Error('blocked');}}),null);
});
test('a process kill can lose the entire primary batch while the rescue is committed',()=>{
 const f=fixture(),storage={getItem:()=>null,setItem(){throw Error('full');}};
 const store=createOperationalMissionStore({ownerId:f.ownerId,storage,rescue:f.rescue});
 assert.ok(store.recoveredFromRescue());
 assert.equal(store.get(f.id).gpsTrack.segments.flat().length,1);
 assert.equal(store.get(f.id).gpsNeedsResume,true);
});
test('explicit deletion leaves an empty primary envelope and must not resurrect OPS',()=>{
 const f=fixture();
 const empty=JSON.stringify({version:1,ownerId:f.ownerId,missions:[]});
 const storage={getItem:k=>k.startsWith('piste-v2-ops-gps:')?empty:null};
 const store=createOperationalMissionStore({ownerId:f.ownerId,storage,rescue:f.rescue});
 assert.equal(store.recoveredFromRescue(),false);assert.equal(store.list().length,0);
});
