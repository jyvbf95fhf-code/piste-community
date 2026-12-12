import test from 'node:test';
import assert from 'node:assert/strict';
import {gpsCursor,packGps,restoreGps} from '../src/coaching-gps-delta.mjs';
import {createCoachingRemoteTransport} from '../src/coaching-remote-transport.mjs';

const points=n=>Array.from({length:n},(_,i)=>({latitude:48+i/1e5,longitude:7+i/2e5,timestamp:1700000000000+i*1000,receivedAt:1700000000000+i*1000}));
const view=n=>({id:'s',role:'driver',mode:'normal',phase:'SEARCH_RUNNING',version:n,pose:null,search:{segments:[points(n)],elapsedMs:n*1000}});
const client={auth:{getSession:async()=>({data:{session:{user:{id:'u'}}}})}};
test('append five fixes without resending the first 1800, retain metadata and acknowledgement',async()=>{
 const base=view(1800),next={projection:view(1805),acknowledgedVersion:1805};
 const frame=await packGps(next,await gpsCursor(base));
 assert.equal(frame.projection.search.segments[0].length,5);
 assert.ok(JSON.stringify(frame).length<JSON.stringify(next).length/50);
 assert.deepEqual(await restoreGps(frame,base),next);
 assert.equal(base.search.segments[0].length,1800);
 assert.equal(await packGps(next,null),next);
});
test('corrected histories, pause boundaries, role changes and hidden tracks use authoritative full data',async()=>{
 const base=view(100),cursor=await gpsCursor(base);
 for(const change of [p=>p.search.segments[0][0].latitude++,p=>p.search.segments.push([]),p=>p.role='coach',p=>p.search=null,p=>p.search.segments[0].pop(),p=>p.id='other']){
  const value={projection:view(100)};change(value.projection);
  assert.deepEqual(await packGps(value,cursor),value);
 }
});
test('lost response and corrupt delta recover on a full read, hidden geometry is cleared',async()=>{
 let step=0;
 const t=createCoachingRemoteTransport({client,sessionId:'s',request:async(_,init)=>{
  const b=JSON.parse(init.body);step++;
  if(step===2)throw Error('offline');
  if(step===4)assert.equal(b.gpsCursor,undefined);
  const p=view(step*100);if(step===5)p.search=null;
  const frame=await packGps({projection:p},b.gpsCursor);
  if(step===3){assert.ok(frame.gpsDelta);frame.projection.search.segments[0].pop();}
  return {ok:true,json:async()=>frame};
 }});
 await t.getProjection();await assert.rejects(t.getProjection());
 assert.deepEqual((await t.getProjection()).projection,view(400));
 assert.equal((await t.getProjection()).projection.search,null);
 t.disconnect();
});

import {createCoachingHandler} from '../src/server/coaching-http.mjs';
import {createRemoteSession} from '../src/server/coaching-service.mjs';
test('HTTP read projects simple blind visibility before encoding, and checks membership again',async t=>{
 const id=crypto.randomUUID(),owner={id:crypto.randomUUID(),name:'Test'};
 const state=createRemoteSession({id,owner,role:'driver',mode:'simple_blind',dogName:'Test',now:Date.now()});
 state.tracer.gpsPose={segments:[points(1800)]};
 state.search.gpsSearch={segments:[points(1800)]};
 const admin={from:table=>({select(){return this},eq(){return this},async maybeSingle(){
  return {data:table==='coaching_remote_users'?{id:owner.id,enabled:true,display_name:'Test'}:{state}};
 }})};
 const handler=createCoachingHandler({admin,authClient:{auth:{getUser:async()=>({data:{user:owner}})}}});
 const read=gpsCursor=>handler(new Request('https://localhost/coaching',{method:'POST',
  headers:{authorization:'Bearer test'},body:JSON.stringify({operation:'read',sessionId:id,gpsCursor})}));
 const first=await (await read()).json();
 assert.equal(first.projection.pose,null);
 const cursor=await gpsCursor(first.projection);
 state.search.gpsSearch.segments=[points(1805)];state.version++;
 const full=await (await read()).json(),small=await (await read(cursor)).json();
 assert.equal(small.projection.pose,null);
 assert.equal(small.projection.search.segments[0].length,5);
 assert.deepEqual(await restoreGps(small,first.projection),full);
 const bytes=x=>Buffer.byteLength(JSON.stringify(x));
 t.diagnostic('HTTP JSON bytes: '+bytes(full)+' -> '+bytes(small)+'; cursor '+bytes(cursor));
 state.members=[];
 assert.equal((await read(cursor)).status,403);
});

test('bad write response retries with the original command ID and acknowledges only after confirmation',async()=>{
 let pending=true,writes=0;
 const queue={ownerId:'u',sessionId:'s',listPending:async()=>pending?[{kind:'search',batchId:'fixed',points:[{sequence:101}]}]:[],
  acknowledge:id=>{assert.equal(id,'fixed');assert.equal(writes,2);pending=false;}};
 const t=createCoachingRemoteTransport({client,queue,sessionId:'s',request:async(_,init)=>{
  const b=JSON.parse(init.body);
  if(b.operation==='read')return Response.json({projection:view(100)});
  assert.equal(b.commandId,'fixed');assert.equal(b.expectedVersion,100);
  const frame=await packGps({projection:view(101),acknowledgedVersion:101},b.gpsCursor);
  if(++writes===1)frame.gpsDelta.search='invalid';
  else assert.equal(b.gpsCursor,undefined);
  return Response.json(frame);
 }});
 await t.getProjection();await t.flush();assert.equal(pending,false);t.disconnect();
});
