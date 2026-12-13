import test from 'node:test';
import assert from 'node:assert/strict';
import {createOpsDiagnostics,diagnosticText} from '../src/ops-diagnostics.mjs';
import {createOperationalMissionStore} from '../src/operational-missions.mjs';

function fixture(){
 let time=Date.UTC(2026,11,13),full=false,writes=0;
 const data=new Map(),storage={
  getItem:key=>data.get(key)??null,
  setItem(key,value){if(full)throw Error('quota');writes++;data.set(key,value);},
  removeItem:key=>data.delete(key)
 };
 const clock=()=>time;
 const log=(ownerId='owner-private')=>createOpsDiagnostics({storage,ownerId,clock});
 return {storage,data,clock,log,advance:ms=>time+=ms,full:value=>full=value,writes:()=>writes};
}

test('OPS diagnostics record transitions only, omit personal details and absolute timestamps',()=>{
 const f=fixture(),log=f.log();
 for(let i=0;i<2000;i++)log.gps('fresh');
 assert.equal(f.writes(),1);
 for(const x of ['__proto__','constructor','raw error at 48.29',{latitude:48.29},'Dog Name'])log.record(x);
 f.advance(5000);log.gps('recovering');f.advance(6000);log.gps('fresh');
 const rows=f.log().list();assert.equal(rows.length,3);
 const text=diagnosticText(rows);
 assert.match(text,/\+5 s · Signal GPS perdu/);assert.match(text,/\+11 s · Position GPS reçue/);
 assert.doesNotMatch(text,/owner-private|2026|48\.29|Dog Name|constructor/);
 assert.doesNotMatch([...f.data.values()].join(''),/raw error|Dog Name|latitude/);
});
test('OPS diagnostics retain 80 events, expire on access and isolate accounts',()=>{
 const f=fixture(),a=f.log(),b=f.log('other');
 for(let i=0;i<110;i++){a.record(i%2?'online':'offline');f.advance(5000);}
 assert.equal(a.list().length,80);assert.deepEqual(b.list(),[]);
 b.record('hidden');a.clear();assert.deepEqual(f.log().list(),[]);
 assert.equal(b.list().length,1);f.advance(7*86400000);
 assert.deepEqual(f.log('other').list(),[]);assert.equal(f.data.size,0);
});
test('OPS local quota keeps a bounded in-memory log and retries on a later change',()=>{
 const f=fixture(),log=f.log();log.record('tracking_started');f.full(true);
 log.record('write_failed');assert.equal(log.list().length,2);assert.equal(log.limited(),true);
 f.full(false);log.record('write_ok');assert.equal(f.log().list().length,3);assert.equal(log.limited(),false);
});
test('OPS diagnostic storage errors and foreign records cannot expose or overwrite existing data',()=>{
 const f=fixture(),log=f.log();log.record('offline');
 const key=[...f.data.keys()][0];
 for(const invalid of ['bad JSON',JSON.stringify({ownerId:'another',rows:[[f.clock(),'offline']]})]){
  f.data.set(key,invalid);const next=f.log();assert.equal(next.limited(),true);
  assert.deepEqual(next.list(),[]);next.record('online');assert.equal(f.data.get(key),invalid);
 }
 const memory=createOpsDiagnostics({ownerId:'u'});memory.record('fresh');assert.equal(memory.list().length,1);assert.equal(memory.limited(),true);
});
test('OPS GPS storage failure and recovery are diagnosed without blocking tracking',()=>{
 const f=fixture(),events=[];
 const store=createOperationalMissionStore({storage:f.storage,clock:f.clock,ownerId:'u',onDiagnostic:code=>{events.push(code);throw Error('diagnostic unavailable');}});
 const {id}=store.createDraft({dog:{name:'Dog',id:'d'},handler:{id:'u',name:'Handler'}});
 store.enableGps(id,'u');store.startTracking(id);
 f.full(true);f.advance(1000);
 store.appendGpsPoint(id,{timestamp:f.clock(),coords:{latitude:48,longitude:7,accuracy:3}});
 f.full(false);store.retryLocalSave();store.pauseTracking(id);store.resumeTracking(id);store.stopTracking(id);
 assert.deepEqual(events,['tracking_started','write_failed','write_ok','tracking_paused','tracking_resumed','tracking_stopped']);
 assert.equal(store.get(id).gpsTrack.segments.flat().length,1);
});
