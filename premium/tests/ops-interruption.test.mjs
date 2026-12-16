import test from 'node:test';
import assert from 'node:assert/strict';
import {createOperationalMissionStore} from '../src/operational-missions.mjs';
import {createOperationalGpsController} from '../src/operational-gps-controller.mjs';

function terrain(){
 let now=Date.now(),owner='u',tick;
 const clock=()=>now,watches=[],cleared=[],listeners=new Set();
 const document={visibilityState:'visible',addEventListener:(k,cb)=>listeners.add(cb),removeEventListener:(k,cb)=>listeners.delete(cb)};
 const navigator={geolocation:{watchPosition(fix,error){watches.push({fix,error});return watches.length;},clearWatch(id){cleared.push(id);}}};
 const store=createOperationalMissionStore({idFactory:()=> 'm',clock,ownerId:owner});
 const {id}=store.createDraft({dog:{id:'d',name:'Dog'},handler:{id:owner,name:'Test'}});
 const get=()=>store.get(id);
 const c=createOperationalGpsController({document,navigator,clock,getStore:()=>store,getContext:()=>({user:{user_id:owner},mission:get(),route:{type:'mission',missionId:id}}),schedule:fn=>{tick=fn;return 1;},cancel:()=>{}});
 c.activate();store.startTracking(id);
 const fix=(lon=7,offset=0,watch=watches.at(-1))=>watch.fix({timestamp:now+offset,coords:{latitude:48,longitude:lon,accuracy:4}});
 fix();
 return {c,store,id,get,fix,watches,cleared,tick,advance:ms=>now+=ms,switchUser:()=>owner='other',
  async visibility(value){document.visibilityState=value;await Promise.all([...listeners].map(cb=>cb()));}};
}
for(const code of [2,3])test('OPS keeps one watch after temporary GPS error '+code+' and rejects pre-interruption data',()=>{
 const x=terrain();x.advance(3000);
 for(let i=0;i<5;i++)x.watches[0].error({code});
 assert.equal(x.c.view().running,true);assert.equal(x.c.view().retryAvailable,true);
 assert.equal(x.c.view().lastFix,null);assert.equal(x.get().gpsNeedsResume,true);
 x.advance(1000);x.fix(7.001,-2000);
 assert.equal(x.get().gpsTrack.segments.flat().length,1);
 x.fix(7.01);x.advance(1000);x.fix(7.01002);
 assert.deepEqual(x.get().gpsTrack.segments.map(s=>s.length),[1,2]);
 assert.ok(x.get().gpsTrack.distanceM<2&&x.get().gpsTrack.distanceM>1);
 assert.equal(x.get().gpsNeedsResume,false);assert.equal(x.c.view().retryAvailable,false);
 assert.equal(x.watches.length,1);assert.deepEqual(x.cleared,[]);x.c.dispose();
});
test('OPS stale watch can be replaced without accepting its late callbacks',()=>{
 const x=terrain();x.advance(16000);x.tick();
 assert.equal(x.c.view().retryAvailable,true);x.c.resume();
 assert.deepEqual(x.cleared,[1]);assert.equal(x.watches.length,2);
 x.advance(1000);x.fix(7.005,-2000);x.fix(8,0,x.watches[0]);x.watches[0].error({code:1});
 assert.equal(x.get().gpsTrack.segments.flat().length,1);x.fix(7.02);
 assert.equal(x.get().gpsTrack.distanceM,0);assert.equal(x.c.view().running,true);x.c.dispose();
});
test('OPS signal loss followed by app switch waits for a new foreground fix',async()=>{
 const x=terrain();x.watches[0].error({code:2});
 await x.visibility('hidden');x.advance(4000);await x.visibility('visible');
 x.fix(7.1,-500);assert.equal(x.get().gpsTrack.segments.length,1);
 x.advance(1000);x.fix(7.11);assert.equal(x.get().gpsTrack.segments.length,2);
 assert.equal(x.get().gpsTrack.distanceM,0);x.c.dispose();
});
for(const reason of ['denied','pause','stop','account'])test('OPS temporary GPS recovery respects '+reason,async()=>{
 const x=terrain();
 if(reason==='pause')x.store.pauseTracking(x.id);
 if(reason==='stop')x.store.stopTracking(x.id);
 if(reason==='account')x.switchUser();
 x.watches[0].error({code:reason==='denied'?1:2});
 assert.equal(x.c.view().running,false);
 await x.visibility('hidden');await x.visibility('visible');
 x.advance(1000);x.fix(7.00001);
 assert.equal(x.watches.length,1);assert.equal(x.get().gpsTrack.segments.flat().length,1);x.c.dispose();
});

test('OPS accepts a co-delivered reading but never crosses the foreground boundary',async()=>{
 const x=terrain();x.advance(1000);x.watches[0].error({code:2});
 x.fix(7.01,-1);
 assert.equal(x.get().gpsTrack.segments.length,2);
 await x.visibility('hidden');x.advance(2000);await x.visibility('visible');
 x.watches[1].error({code:2});x.fix(7.02,-1);
 assert.equal(x.get().gpsTrack.segments.length,2);
 x.fix(7.02);assert.equal(x.get().gpsTrack.segments.length,3);
 assert.equal(x.get().gpsTrack.distanceM,0);x.c.dispose();
});
