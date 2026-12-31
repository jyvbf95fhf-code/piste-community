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
async function live(t,phase='LAYING',onCommand=()=>{},extra={}){
 let fix,signal,tick,delay,version=1,rows=[],conflict=null;
 const calls=[],walked=[],id='s',user={id:'u'};
 const channel={on(_,__,cb){signal=cb;return this;},subscribe(){}};
 const client={auth:{getUser:async()=>({data:{user}}),getSession:async()=>({data:{session:{user}}})},channel:()=>channel,removeChannel(){}};
 t.mock.method(globalThis,'setInterval',(fn,ms)=>{tick=fn;delay=ms;return null;});
 t.mock.method(globalThis,'fetch',async(_,init)=>{
  const body=JSON.parse(init.body);
  calls.push(body.operation);
  if(body.operation==='command'){
   onCommand();
   if(conflict){phase=conflict;conflict=null;version++;return Response.json({error:'conflict'},{status:409});}
   if(body.expectedVersion!==version)return Response.json({error:'stale'},{status:409});
   version++;
  }
  return Response.json({projection:{...extra,id,version,phase,role:phase==='LAYING'?'traceur':'driver'},acknowledgedVersion:version});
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
test('Envoi GPS groupé toutes les 5 s et lecture de secours',async t=>{
 const x=await live(t),now=Date.now();let clock=now;t.mock.method(Date,"now",()=>clock);
 assert.equal(x.delay,5000);
 x.fix(position(now-1000,48));x.fix(position(now,48.001));
 x.tick();await settle();
 assert.equal(x.walked.length,1);
 assert.deepEqual(x.calls,['command']);
 clock+=5000;x.tick();await settle();x.tick();await settle();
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
 assert.equal(x.calls.length,12);
 assert.ok(x.calls.every(op=>op==='command'));
});

test('Coaching · ralentissement temporaire et retour à la cadence normale',async t=>{
 let clock=Date.now();
 t.mock.method(Date,'now',()=>clock);
 let latency=4500;
 const x=await live(t,'SEARCH_RUNNING',()=>{clock+=latency;});
 x.fix(position(clock,48));x.tick();await settle();
 latency=0;
 x.tick();await settle();
 clock+=1000;x.fix(position(clock,48));x.tick();await settle();
 assert.deepEqual(x.calls,['command']);assert.equal(x.rows().length,1);
 clock+=5000;x.tick();await settle();assert.equal(x.rows().length,0);
 clock+=31000;x.fix(position(clock,48));x.tick();await settle();
 assert.deepEqual(x.calls,['command','command','command']);
});

import {localProgress,paintProgress,syncLabel} from '../src/coaching-local-progress.mjs';
import {createCoachingRemoteTransport} from '../src/coaching-remote-transport.mjs';
for(const phase of ['LAYING','SEARCH_RUNNING'])test('180 seconds offline then slow server, lost response and 3 viewers '+phase,async t=>{
 let now=Date.now(),watch,rows=[],release,firstUpload=true,version=1,seq=0;
 const kind=phase==='LAYING'?'pose':'search',role=kind==='pose'?'traceur':'driver';
 const start=position(now,48),track=appendGpsFix(startGpsPose(createGpsPose('s','u'),now),start,now);
 const nav={onLine:false,geolocation:{watchPosition(f){watch=f;return 1},clearWatch(){}}};
 const user={id:'u'},callbacks=[],received=new Set(),ids=new Set(),seen=[];
 const client={auth:{getUser:async()=>({data:{user}}),getSession:async()=>({data:{session:{user}}})},
  channel:()=>({on(a,b,cb){callbacks.push(cb);return this},subscribe(){}}),removeChannel(){}};
 t.mock.method(Date,'now',()=>now);
 t.mock.method(globalThis,'setInterval',()=>null);
 const snapshot=()=>({id:'s',role,phase,version,recorderSequence:seq,[kind]:track,trackingState:'active'});
 t.mock.method(globalThis,'fetch',async(_,init)=>{
  const body=JSON.parse(init.body);
  if(body.operation==='command'){
   assert.ok(nav.onLine);
   if(!ids.has(body.commandId)){
    ids.add(body.commandId);
    for(const point of body.payload.points){
     assert.ok(!received.has(point.sequence));received.add(point.sequence);seq=point.sequence;
     const fix=point.coords;
     track.segments[0].push({...fix,timestamp:point.timestamp});
    }
    version++;
   }
   if(firstUpload){firstUpload=false;await new Promise(r=>release=r);throw Error('response lost')}
  }
  return Response.json({projection:snapshot(),acknowledgedVersion:version});
 });
 let localCount=0;
 const c=createCoachingRemoteController({client,navigator:nav,onLocal:()=>{localCount=c.localFrame()?.count},storage:{async update(_,fn){return rows=fn(rows)}}});
 t.after(()=>c.destroy());
 await c.connect('s');c.resumeGps();
 const viewers=[];let reads=0;
 for(let i=0;i<3;i++){
  const viewer=createCoachingRemoteTransport({client,sessionId:'s',request:async()=>{reads++;return Response.json({projection:{id:'s',phase,version,role:i?'observer':'coach',pose:null,search:null}})},onProjection:p=>{if(p)seen[i]=p.version}});
  viewers.push(viewer);t.after(()=>viewer.disconnect());await viewer.getProjection();await viewer.subscribe();
 }
 const move=i=>{now+=1000;watch(position(now,48+i/111195))};
 for(let i=1;i<=180;i++)move(i);
 assert.equal(localCount,180);assert.equal(c.localFrame().count,180);
 assert.ok(Math.abs(c.localFrame().distance-179)<0.01,'179 one-metre intervals after a watch restart, no connecting line');assert.equal(c.view().projection[kind].segments[0].length,1);
 await c.flush();assert.equal(rows.length,3);nav.onLine=true;
 const slow=c.flush();await settle();
 for(let i=181;i<=195;i++)move(i);
 assert.equal(c.localFrame().count,195);release();await assert.rejects(slow);
 await c.flush();assert.equal(received.size,195);assert.equal(rows.length,0);
 assert.equal(c.localFrame().count,0);assert.equal(c.view().projection[kind].segments[0].length,196);
 for(const fn of callbacks.slice(1))for(let v=2;v<=version;v++)fn({payload:{sessionId:'s',version:v}});
 await new Promise(r=>setTimeout(r,25));assert.deepEqual(seen,[version,version,version]);assert.equal(reads,6);
});
test('No geometry leaks to other roles, clocks or sessions',()=>{
 const l=localProgress();
 for(const role of ['coach','observer','traceur']){
  l.accept({role,id:'s',phase:'SEARCH_RUNNING'});assert.equal(l.frame(),null);
 }
 l.accept({id:'s',role:'driver',phase:'SEARCH_RUNNING'});
 l.capture('search',{...position(1000,48),capturedAt:1000,sequence:1,segmentId:'one'});
 l.capture('search',{...position(2000,48.1),capturedAt:2000,sequence:2,segmentId:'two'});
 assert.equal(l.frame().distance,0);
 assert.equal(syncLabel(l.frame(),true,2000)[0],'wait');
 assert.equal(syncLabel(l.frame(),true,20000)[0],'bad');
 l.accept({id:'new',role:'driver',phase:'SEARCH_RUNNING'});assert.equal(l.frame().count,0);
 l.accept(null);assert.equal(l.frame(),null);
});

test('Serveur indisponible · limiter les lectures automatiques et préserver la reprise',async t=>{
 let emit,requests=0,now=100000;
 t.mock.method(Date,'now',()=>now);
 const user={id:'u'},channel={on(a,b,cb){emit=version=>cb({payload:{sessionId:'s',version}});return this},subscribe(){}};
 const client={auth:{getSession:async()=>({data:{session:{user}}}),getUser:async()=>({data:{user}})},channel:()=>channel,removeChannel(){}};
 const remote=createCoachingRemoteTransport({client,sessionId:'s',request:async()=>{
  requests++;
  if(requests===2){emit(3);return new Response('Unavailable',{status:503})}
  if(requests===3)return Response.json({}, {status:429});
  return Response.json({projection:{id:'s',version:requests,role:'driver'}});
 }});
 t.after(()=>remote.disconnect());
 await remote.getProjection();await remote.subscribe();
 await assert.rejects(remote.getProjection(),{status:503});
 for(let i=4;i<104;i++)emit(i);
 await settle();assert.equal(requests,2);assert.ok(remote.pollDelay()>=5000);
 now+=11000;
 await assert.rejects(remote.getProjection(),{status:429});
 assert.ok(remote.pollDelay()>=10000);
 await remote.getProjection();assert.equal(requests,4);
 assert.ok(remote.pollDelay()<=5000);
 emit(105);await settle();assert.equal(requests,5);
});

test('Réponse lente · laisser dix secondes après la réception côté traceur, sans retarder le conducteur',async t=>{
 let now=100000;
 t.mock.method(Date,'now',()=>now);
 for(const role of ['traceur','driver']){
  const client={auth:{getSession:async()=>({data:{session:{user:{id:'u'}}}})}};
  let calls=0;
  const remote=createCoachingRemoteTransport({client,sessionId:'s',request:async()=>{
   if(!calls++)now+=12000;
   return Response.json({projection:{id:'s',phase:'SEARCH_RUNNING',role,version:calls}});
  }});
  await remote.getProjection();
  assert.equal(remote.pollDelay(),role==='traceur'?10000:0);
  await remote.getProjection();assert.equal(calls,2);
  now+=31000;assert.equal(remote.pollDelay(),0);
  remote.disconnect();
 }
});
test('GPS · une transmission de 1,8 s ne fait pas sauter le prochain cycle',async t=>{
 let clock=Date.now();
 t.mock.method(Date,'now',()=>clock);
 const x=await live(t,'SEARCH_RUNNING',()=>{clock+=1800});
 for(let i=0;i<4;i++){x.fix(position(clock,48+i/100000));x.tick();await settle();clock+=3200;}
 assert.deepEqual(x.calls,Array(4).fill('command'));
});

test('Conducteur assisté · une réponse de 4,5 s ne repousse pas le lot suivant de 5 s',async t=>{
 let clock=Date.now();
 t.mock.method(Date,'now',()=>clock);
 const x=await live(t,'SEARCH_RUNNING',()=>{clock+=4500;},{trackingState:'active',assistance:{radius:20}});
 x.fix(position(clock,48));x.tick();await settle();
 clock+=500;x.fix(position(clock,48.0001));x.tick();await settle();
 assert.deepEqual(x.calls,['command','command']);assert.equal(x.rows().length,0);
});
