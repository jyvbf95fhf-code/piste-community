import test from 'node:test';
import assert from 'node:assert/strict';
import {createCoachingRemoteController} from '../src/coaching-remote-controller.mjs';

const settle=()=>new Promise(resolve=>setImmediate(resolve));
async function observer(t){
 t.mock.timers.enable({apis:['Date','setTimeout','setInterval'],now:100000});
 const user={id:'observer'},calls=[];
 let signal,version=1,hold=null,phase='SEARCH_RUNNING',fail=false;
 const client={auth:{getSession:async()=>({data:{session:{user}}}),getUser:async()=>({data:{user}})},
  channel:()=>({on(_,__,cb){signal=cb;return this;},subscribe(){}}),removeChannel(){}};
 t.mock.method(globalThis,'fetch',async(_,init)=>{
  assert.equal(JSON.parse(init.body).operation,'read');
  calls.push(Date.now()-100000);
  if(hold)await hold;
  if(fail){fail=false;throw Error('offline');}
  return Response.json({projection:{id:'s',version,phase,role:'observer'}});
 });
 const c=createCoachingRemoteController({client,storage:{async update(_,f){return f([]);}},navigator:{}});
 t.after(()=>c.destroy());
 await c.connect('s');calls.length=0;
 return {c,calls,async advance(ms){t.mock.timers.tick(ms);await settle();},
  async broadcast(v,server=v){version=server;signal({payload:{sessionId:'s',version:v}});await settle();},
  block(){let resolve;hold=new Promise(r=>resolve=r);return async()=>{hold=null;resolve();await settle();};},
  fail(){fail=true;},finish(){phase='DEBRIEF';}};
}
test('one minute of version bursts coalesces into 12 reads, fallback continues at five seconds',async t=>{
 const x=await observer(t);
 for(let i=1;i<=12;i++){
  await x.advance(2400);await x.broadcast(2*i);
  await x.advance(2400);await x.broadcast(2*i+1);assert.equal(x.calls.length,i-1);
  await x.advance(200);assert.equal(x.c.view().projection.version,2*i+1);
 }
 assert.equal(x.calls.length,12);
 await x.advance(4999);assert.equal(x.calls.length,12);
 await x.advance(1);assert.equal(x.calls.at(-1),65000);
 await x.advance(5000);assert.equal(x.calls.at(-1),70000);
});
test('a mid-read signal already covered by the response needs no trailing request',async t=>{
 const x=await observer(t),release=x.block();
 await x.broadcast(2);await x.advance(5000);await x.broadcast(3);await release();
 assert.equal(x.calls.length,1);assert.equal(x.c.view().projection.version,3);
});
test('a higher pending version still forces a fresh read',async t=>{
 const x=await observer(t),release=x.block();
 await x.broadcast(2);await x.advance(5000);await x.broadcast(4,3);await x.broadcast(3,3);await release();
 assert.equal(x.calls.length,2);
});
test('failed live update leaves fallback active and manual refresh bypasses the timer',async t=>{
 const x=await observer(t);await x.advance(4000);x.fail();await x.broadcast(2);
 await x.advance(1000);assert.deepEqual(x.calls,[5000]);
 await x.broadcast(3);await x.advance(1000);assert.equal(x.calls.length,1);await x.c.flush();assert.deepEqual(x.calls,[5000,6000]);await x.advance(5000);assert.equal(x.calls.length,3);
});
test('final phase cancels a deferred poll',async t=>{
 const x=await observer(t);await x.advance(3000);await x.broadcast(2);await x.advance(2000);
 x.finish();await x.broadcast(3);await x.advance(5000);await x.advance(10000);assert.deepEqual(x.calls,[5000,10000]);
});
test('without broadcasts a connected observer still checks every five seconds',async t=>{
 const x=await observer(t);
 for(let i=0;i<24;i++)await x.advance(2500);
 assert.deepEqual(x.calls,Array.from({length:12},(_,i)=>(i+1)*5000));
});
test('unversioned events during a read still need a follow-up',async t=>{
 const x=await observer(t),release=x.block();
 await x.broadcast(2);await x.advance(5000);await x.broadcast(undefined,2);await release();
 assert.equal(x.calls.length,2);
});
test('a late read cannot extend the five-second fallback by its response time',async t=>{
 const x=await observer(t),release=x.block();
 await x.advance(1000);await x.broadcast(2);await x.advance(4000);await x.advance(3500);await release();
 await x.advance(500);await x.advance(1000);
 assert.deepEqual(x.calls,[5000,10000]);
});
test('destroying a session cancels its scheduled fallback',async t=>{
 const x=await observer(t);await x.advance(3000);await x.broadcast(2);await x.advance(2000);
 await x.broadcast(3);x.c.destroy();await x.advance(10000);assert.deepEqual(x.calls,[5000]);
});
