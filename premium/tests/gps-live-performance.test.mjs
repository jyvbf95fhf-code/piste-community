import test from 'node:test';
import assert from 'node:assert/strict';
import {createGpsPose,startGpsPose,appendGpsFix,gapGpsPose} from '../src/coaching-gps-model.mjs';
import {createCoachingRemoteController} from '../src/coaching-remote-controller.mjs';
import {createOpsLiveRemote} from '../src/ops-live-remote.mjs';

const position=(timestamp,latitude)=>({timestamp,coords:{latitude,longitude:7,accuracy:4}});
const first=()=>appendGpsFix(startGpsPose(createGpsPose('s','t'),1000),position(1000,48),1000);
const add=(p,t,x)=>appendGpsFix(p,position(t,x),t);
test('GPS ignores a 111 m spike and keeps the following walking fix',()=>{
 const p=add(add(first(),2000,48.001),3000,48.00002);
 assert.equal(p.segments[0].length,2);
 assert.ok(p.distanceM>2&&p.distanceM<3);
});
test('GPS accepts running, a fresh segment and a long interruption',()=>{
 assert.ok(add(first(),2000,48.00009).distanceM>9);
 for(const p of [add(gapGpsPose(first()),2000,48.001),add(first(),17000,48.001)]){
  assert.equal(p.segments.length,2);
  assert.equal(p.distanceM,0);
 }
});
const settle=()=>new Promise(resolve=>setImmediate(resolve));
async function live(t,phase='LAYING'){
 let fix,signal,tick,delay,version=1,rows=[],conflict=null;
 const calls=[],walked=[],id='s',user={id:'u'};
 const channel={on(_,__,cb){signal=cb;return this;},subscribe(){}};
 const client={auth:{getUser:async()=>({data:{user}}),getSession:async()=>({data:{session:{user}}})},channel:()=>channel,removeChannel(){}};
 t.mock.method(globalThis,'setInterval',(fn,ms)=>{tick=fn;delay=ms;return null;});
 t.mock.method(globalThis,'fetch',async(_,init)=>{
  const body=JSON.parse(init.body);
  calls.push(body.operation);
  if(body.operation==='command'){
   if(conflict){phase=conflict;conflict=null;version++;return Response.json({error:'conflict'},{status:409});}
   if(body.expectedVersion!==version)return Response.json({error:'stale'},{status:409});
   version++;
  }
  return Response.json({projection:{id,version,phase,role:phase==='LAYING'?'traceur':'driver'},acknowledgedVersion:version});
 });
 const c=createCoachingRemoteController({client,storage:{async update(_,f){return rows=f(rows);}},
  navigator:{geolocation:{watchPosition(cb){fix=cb;return 1;},clearWatch(){}}},onWalkingFix:(_,p)=>walked.push(p)});
 t.after(()=>c.destroy());
 await c.connect(id);c.resumeGps();calls.length=0;
 return {c,fix,delay,tick,calls,walked,rows:()=>rows,conflict:p=>{conflict=p;},signal:v=>signal({payload:{sessionId:id,version:v}})};
}
for(const phase of ['LAYING','SEARCH_RUNNING'])test('One acknowledged GPS upload refreshes '+phase,async t=>{
 const x=await live(t,phase);
 x.fix(position(Date.now(),48));
 await x.c.flush();
 assert.deepEqual(x.calls,['command']);
 assert.equal(x.c.view().projection.version,2);
 assert.equal(x.rows().length,0);
 x.signal(2);await settle();assert.equal(x.calls.length,1);
 x.signal(3);await settle();assert.equal(x.calls.length,2);
});
test('Intermediate tick only uploads fresh GPS points, fallback stays at 5 s',async t=>{
 const x=await live(t),now=Date.now();
 assert.equal(x.delay,2500);
 x.fix(position(now-1000,48));x.fix(position(now,48.001));
 x.tick();await settle();
 assert.equal(x.walked.length,1);
 assert.deepEqual(x.calls,['command']);
 x.tick();await settle();x.tick();await settle();
 assert.deepEqual(x.calls,['command','read']);
});
for(const phase of ['LAYING','DEBRIEF'])test('Version conflict reloads before retry in '+phase,async t=>{
 const x=await live(t);x.fix(position(Date.now(),48));x.conflict(phase);
 await x.c.flush();
 assert.deepEqual(x.calls,phase==='LAYING'?['command','read','command']:['command','read']);
 assert.equal(x.rows().length,phase==='LAYING'?0:1);
});
test('OPS starts independent requests together and waits for both',async()=>{
 let release;
 const calls=[],wait=new Promise(resolve=>{release=resolve;});
 const api=createOpsLiveRemote({ownerId:crypto.randomUUID(),storage:{getItem:()=>null},call:async({operation})=>{
  calls.push(operation);if(operation==='notifications')await wait;return [];
 }});
 const refresh=api.refresh();await settle();
 assert.deepEqual(calls,['list','notifications','invitations']);
 assert.notEqual(api.view().connection,'connected');
 release();await refresh;assert.equal(api.view().connection,'connected');api.dispose();
});
test('One simulated minute of continuous fixes, without conflicts or broadcasts',async t=>{
 let now=Date.now();
 t.mock.method(Date,'now',()=>now);
 const x=await live(t);
 for(let ms=x.delay;ms<=60000;ms+=x.delay){
  now+=x.delay;
  x.fix(position(now,48+ms/1e8));
  x.tick();await settle();
 }
 assert.equal(x.rows().length,0);
 assert.equal(x.calls.length,24);
 assert.ok(x.calls.every(op=>op==='command'));
});

test('Coaching · ralentissement temporaire et retour à la cadence normale',async t=>{
 let clock=Date.now();
 t.mock.method(Date,'now',()=>clock);
 const x=await live(t,'SEARCH_RUNNING');
 const send=globalThis.fetch;
 globalThis.fetch=async(...args)=>{clock+=1800;return send(...args);};
 x.fix(position(clock,48));x.tick();await settle();
 globalThis.fetch=send;
 x.tick();await settle();
 clock+=1000;x.fix(position(clock,48));x.tick();await settle();
 assert.deepEqual(x.calls,['command']);assert.equal(x.rows().length,1);
 x.tick();await settle();assert.equal(x.rows().length,0);
 clock+=31000;x.fix(position(clock,48));x.tick();await settle();
 assert.deepEqual(x.calls,['command','command','command']);
});
