import test from 'node:test';
import assert from 'node:assert/strict';
import {createOperationalMissionStore} from '../src/operational-missions.mjs';

function fixture(){
 const ownerId=crypto.randomUUID(),key='piste-v2-ops-gps:'+ownerId;
 let raw=null,now=1760000000000,failNext=false,failVerify=false,full=false;
 const storage={
  getItem(k){if(k!==key)return null;if(failNext){failNext=false;throw Error('Temporary read failure');}return raw;},
  setItem(k,v){if(k!==key)return;if(full)throw Error('No space');raw=v;if(failVerify){failNext=true;failVerify=false;}}
 };
 const open=()=>createOperationalMissionStore({storage,ownerId,clock:()=>now});
 const store=open(),draft=s=>s.createDraft({dog:{name:'QA',id:'dog'},handler:{name:'QA',id:ownerId}});
 const {id}=draft(store);store.enableGps(id,ownerId);store.startTracking(id);
 const fix=()=>{now+=1000;store.appendGpsPoint(id,{timestamp:now,coords:{latitude:48,longitude:7,accuracy:4}});};
 const count=()=>open().get(id).gpsTrack.segments.flat().length;
 return {open,store,draft,fix,count,fail:()=>{failVerify=true;},full:v=>{full=v;},raw:()=>raw};
}
test('OPS recovers a successful write after its verification read fails',()=>{
 const f=fixture();f.fail();f.fix();assert.ok(f.store.persistenceWarning());
 f.store.retryLocalSave();assert.equal(f.store.persistenceWarning(),'');
 f.fix();assert.equal(f.count(),2);
});
test('OPS next GPS point can confirm the pending write and save both fixes',()=>{
 const f=fixture();f.fail();f.fix();f.fix();
 assert.equal(f.count(),2);assert.equal(f.store.persistenceWarning(),'');
});
test('OPS retry never overwrites a concurrent draft after a verification failure',()=>{
 const f=fixture();f.fail();f.fix();const {id}=f.draft(f.open()),other=f.raw();
 f.store.retryLocalSave();f.fix();assert.equal(f.raw(),other);
 assert.match(f.store.persistenceWarning(),/autre onglet/);assert.ok(f.open().get(id));
});
test('OPS full storage keeps the previous snapshot and saves every fix when space returns',()=>{
 const f=fixture();f.fix();const prior=f.raw();f.full(true);f.fix();f.fix();
 assert.equal(f.raw(),prior);assert.ok(f.store.persistenceWarning());
 f.full(false);f.store.retryLocalSave();assert.equal(f.count(),3);assert.equal(f.store.persistenceWarning(),'');
});
