import test from 'node:test';
import assert from 'node:assert/strict';
import {acquireOpsWriter} from '../src/ops-write-guard.mjs';
import {createOperationalMissionStore} from '../src/operational-missions.mjs';

const ownerId='qa-user';
const draft=s=>s.createDraft({dog:{name:'QA',id:'dog'},handler:{name:'QA',id:ownerId}});
function fixture(){
 const data=new Map();
 let max=Infinity,now=1790000000000;
 const size=()=>Array.from(data.values()).reduce((n,s)=>n+s.length,0);
 const storage={getItem:k=>data.get(k)??null,removeItem:k=>data.delete(k),setItem(k,v){
  if(size()-(data.get(k)?.length||0)+v.length>max)throw new DOMException('Full','QuotaExceededError');
  data.set(k,v);
 }};
 const open=(options={})=>createOperationalMissionStore({ownerId,storage,clock:()=>now,...options});
 const point=()=>({timestamp:now+=5000,coords:{latitude:48,longitude:7+(now-1790000000000)*1e-8,accuracy:4}});
 return {open,point,fill:()=>{max=size();},free:()=>{max=Infinity;}};
}
test('Only the writer may create, mutate or delete OPS. Readers can inspect the clock.',async()=>{
 let held=false;
 const locks={async request(key,opts,fn){
  assert.equal(opts.ifAvailable,true);
  if(held)return fn(null);
  held=true;
  try{await fn({name:key});}finally{held=false;}
 }};
 const a=await acquireOpsWriter(ownerId,locks),b=await acquireOpsWriter(ownerId,locks);
 const f=fixture(),first=f.open({writer:a}),id=draft(first).id;
 first.enableGps(id,ownerId);first.startTracking(id);
 const second=f.open({writer:b});
 assert.equal(second.trackingElapsedMs(id),0);
 assert.throws(()=>draft(second),/lecture seule/);
 assert.throws(()=>second.stopTracking(id),/lecture seule/);
 assert.throws(()=>second.appendGpsPoint(id,f.point()),/lecture seule/);
 assert.equal(second.remove(id,{ownerId}).ok,false);
 assert.equal(second.get(id).trackingState,'active');
 first.appendGpsPoint(id,f.point());
 a.close();await Promise.resolve();
 assert.throws(()=>first.pauseTracking(id),/lecture seule/);
 const c=await acquireOpsWriter(ownerId,locks);
 assert.equal(c.writable,true);
 assert.equal(f.open({writer:c}).get(id).gpsTrack.segments.flat().length,1);
 c.close();
});
test('Space reserve absorbs a full primary store and survives restart without IndexedDB',()=>{
 const f=fixture(),notices=[],s=f.open({onStorageState:m=>notices.push(m)});
 const {id}=draft(s);s.enableGps(id,ownerId);s.startTracking(id);
 for(let i=0;i<60;i++)s.appendGpsPoint(id,f.point());
 f.fill();
 for(let i=0;i<24;i++)s.appendGpsPoint(id,f.point());
 assert.match(s.storageNotice(),/presque plein/);
 assert.equal(s.needsLocalSave(),false);
 assert.equal(f.open().get(id).gpsTrack.segments.flat().length,84);
 f.free();s.retryLocalSave();
 assert.equal(s.storageNotice(),'');
 assert.equal(notices.length,2);
});
test('If no reserve fits, warn before tracking and retry buffered points',()=>{
 const f=fixture(),s=f.open(),{id}=draft(s);
 f.fill();s.enableGps(id,ownerId);s.startTracking(id);s.appendGpsPoint(id,f.point());
 assert.ok(s.storageNotice());assert.ok(s.needsLocalSave());
 f.free();s.retryLocalSave();
 assert.equal(s.storageNotice(),'');
 assert.equal(f.open().get(id).gpsTrack.segments.flat().length,1);
});
test('Unsupported locks keep the existing store usable with a visible warning',async()=>{
 const writer=await acquireOpsWriter(ownerId,null);
 const s=fixture().open({writer});
 assert.match(s.storageNotice(),/seul onglet/);assert.ok(draft(s).id);
});
test('A rejected lock request never silently grants write access',async()=>{
 for(const request of [()=>{throw Error('blocked');},async()=>{throw Error('denied');}]){
  const writer=await acquireOpsWriter(ownerId,{request});
  assert.equal(writer.writable,false);
  assert.throws(()=>draft(fixture().open({writer})),/lecture seule/);
 }
});
