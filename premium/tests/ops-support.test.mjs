import test from 'node:test';
import assert from 'node:assert/strict';
import {createOpsDiagnostics,reportRows,rescueGpx,diagnosticText} from '../src/ops-diagnostics.mjs';
import {mountSessionUnlockGestures} from '../src/session-unlock-gestures.mjs';

test('OPS · journal après fermeture, délai relatif, isolation et expiration',async()=>{
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 let now=1000000000;
 const make=(ownerId='member')=>createOpsDiagnostics({storage,ownerId,clock:()=>now});
 const log=make();log.record('screen_locked');log.record('unknown GPS');now+=2500;log.record('unlock_press');
 const rows=make().list();assert.deepEqual(reportRows(rows),[[0,'screen_locked'],[2,'unlock_press']]);
 assert.doesNotMatch(diagnosticText(rows),/member|1000000000|unknown/);
 assert.equal(make('other').list().length,0);
 now+=604800001;assert.equal(make().list().length,0);
});
test('OPS · secours indépendant après perte du stockage principal',async()=>{
 const events=new Map(),orig=globalThis.indexedDB;
 globalThis.indexedDB={open(){
  const req={result:{transaction(){
   const tx={objectStore:()=>({get:k=>({result:events.get(k)}),put:(v,k)=>{events.set(k,v);return {}},delete:k=>{events.delete(k);return {}}})};
   queueMicrotask(()=>tx.oncomplete());return tx;
  }}};queueMicrotask(()=>req.onsuccess());return req;
 }};
 try{
  const open=()=>createOpsDiagnostics({storage:null,ownerId:'x'});
  const a=open();await a.ready;a.record('unlock_cancel');await new Promise(r=>setImmediate(r));
  const b=open();await b.ready;assert.equal(b.list()[0].code,'unlock_cancel');
 }finally{globalThis.indexedDB=orig;}
});
test('OPS · GPX de secours conserve les segments et les dates',()=>{
 const gpx=rescueGpx([['0',48,7,1000],['0',48,7,2000],['1',47,6,3000]]);
 assert.equal(gpx.match(/<trkseg>/g).length,2);assert.equal(gpx.match(/<trkpt /g).length,3);
 assert.match(gpx,/1970-01-01T00:00:03.000Z/);assert.throws(()=>rescueGpx([['0',null,7,0]]));
});
test('OPS · relance après perte de contact et secours confirmé',()=>{
 const events={},calls=[],notes=[],tasks=new Map();let approved=false;
 const target={addEventListener:(k,fn)=>events[k]=fn,removeEventListener(){},confirm:()=>approved};
 const control={dataset:{},closest:()=>({dataset:{operationalMissionId:'m'}}),classList:{add(){},remove(){}},removeAttribute(){},querySelector:()=>null};
 const ev={button:0,pointerId:1,isPrimary:true,target:{closest:k=>k.includes('search')?null:control},preventDefault(){},stopPropagation(){}};
 mountSessionUnlockGestures({document:target,window:target,unlockTerrain:id=>calls.push(id),onDiagnostic:c=>notes.push(c),schedule:(cb,t)=>{tasks.set(t,cb);return t;},cancelSchedule:t=>tasks.delete(t)});
 events.pointerdown(ev);events.pointercancel(ev);assert.equal(tasks.size,0);
 events.pointerdown(ev);events.pointerdown({...ev,pointerId:2});tasks.get(2000)();tasks.get(300)();
 assert.deepEqual(calls,['m']);events.click(ev);assert.equal(calls.length,1);
 approved=true;events.click(ev);assert.deepEqual(calls,['m','m']);assert.ok(notes.includes('unlock_cancel'));assert.ok(notes.includes('unlock_backup'));
});