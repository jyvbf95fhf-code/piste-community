import test from 'node:test';
import assert from 'node:assert/strict';
import {createFriendLiveClient} from '../src/friend-live-client.mjs';
import {createCoachingRemoteTransport} from '../src/coaching-remote-transport.mjs';

const settle=()=>new Promise(resolve=>setImmediate(resolve));
for(const signal of [2,3])test('GPS echo during upload, signalled version '+signal,async()=>{
 let notify,pending=true,version=1;
 const calls=[],user={id:'a'};
 const client={auth:{getSession:async()=>({data:{session:{user}}}),getUser:async()=>({data:{user}})},
 channel:()=>({on(_,__,cb){notify=cb;return this;},subscribe(){}}),removeChannel(){}};
 const t=createCoachingRemoteTransport({client,sessionId:'s',queue:{ownerId:'a',sessionId:'s',
 listPending:async()=>pending?[{kind:'pose',batchId:'id',points:[{sequence:1}]}]:[],acknowledge:()=>{pending=false;}},
 request:async(_,init)=>{
  const body=JSON.parse(init.body);calls.push(body.operation);
  if(body.type==='gps-batch'){version=2;notify({payload:{sessionId:'s',version:signal}});}
  return Response.json({projection:{id:'s',version,phase:'LAYING'},acknowledgedVersion:version});
 }});
 await t.getProjection();await t.subscribe();calls.length=0;await t.flush();await settle();
 assert.deepEqual(calls,signal===2?['command']:['command','read']);assert.equal(pending,false);t.disconnect();
});
function observer(){
 let now=0;
 const row={id:'s',ownerId:'o',version:1,mode:'normal',phase:'SEARCH_READY',activity:{state:'live'}},calls=[];
 const c=createFriendLiveClient({ownerId:'a',clock:()=>now,call:async b=>{
  calls.push(b.operation);
  if(b.operation==='community-live-list')return {version:1,sessions:row.denied?[]:[structuredClone(row)]};
  if(row.denied)throw Object.assign(Error('Accès retiré'),{status:403});
  return {projection:{...structuredClone(row),map:{gpsPose:{segments:[[{timestamp:1}]]}}}};
 }});
 return {c,row,calls,tick:()=>{now+=30000;return c.refresh();}};
}
test('An idle minute still checks permissions twice without redownloading the same normal trace',async()=>{
 const x=observer();await x.c.open('s');x.calls.length=0;
 await x.tick();await x.tick();assert.deepEqual(x.calls,['community-live-list','community-live-list']);
 x.row.version++;await x.tick();assert.equal(x.c.view().projection.version,2);
 x.row.denied=true;await x.tick();assert.equal(x.c.view().projection,null);
});
for(const patch of [{phase:'SEARCH_RUNNING'},{mode:'simple_blind'},{mode:'full_blind'},{version:null}])test('Live detail is revalidated for '+JSON.stringify(patch),async()=>{
 const x=observer();Object.assign(x.row,patch);await x.c.open('s');x.calls.length=0;
 await x.tick();assert.deepEqual(x.calls,['community-live-list','community-live-read']);
});

import {guestFormat,encodeGuestFrame,decodeGuestFrame} from '../src/guest-gps-wire.mjs';
import {gzipSync} from 'node:zlib';
import {createOpsLiveRemote} from '../src/ops-live-remote.mjs';
import {createGpsPose,startGpsPose,appendGpsFix} from '../src/coaching-gps-model.mjs';
const request={action:'watch',format:guestFormat};
for(const kind of ['ops','coaching'])test('Lossless guest frame for '+kind,()=>{
 const points=Array.from({length:1800},(_,i)=>({latitude:48+i/100000,longitude:7+i/200000,accuracy:4,timestamp:1700000000000+i*1000,...(i%8===0?{trackingState:'paused'}:{})}));
 const gps={segments:[points.slice(0,600),points.slice(600)],distanceM:2000,elapsedMs:1800000};
 const track=gps.segments.map(s=>s.map(p=>[p.latitude,p.longitude]));
 const frame={status:'live',phase:'SEARCH_RUNNING',video:true,searchGps:gps,...(kind==='coaching'?{reference:track,poseGps:gps}:{kind})};
 const original=kind==='coaching'?{...frame,pose:track,search:track}:frame;
 const compact=encodeGuestFrame(request,original);
 assert.deepEqual(decodeGuestFrame(JSON.parse(JSON.stringify(compact))),frame);
 assert.equal(encodeGuestFrame({action:'watch'},original),original);
 assert.equal(decodeGuestFrame(original),original);
 const sizes=[original,compact].map(v=>{const s=JSON.stringify(v);return [Buffer.byteLength(s),gzipSync(s).length];});
 console.log(kind,'[JSON, gzip] bytes',sizes);
 assert.ok(sizes[1][0]<sizes[0][0]);assert.ok(sizes[1][1]<sizes[0][1]);
});
test('Closed links, video and concealed tracks never acquire extra data',()=>{
 for(const data of [{status:'closed'},{status:'finished'},{error:'denied'}])assert.equal(encodeGuestFrame(request,data),data);
 const hidden={status:'live',blind:true,poseGps:null,searchGps:null};
 assert.deepEqual(decodeGuestFrame(encodeGuestFrame(request,hidden)),hidden);
 assert.equal(encodeGuestFrame({...request,action:'video-join'},hidden),hidden);
});
function ops(){
 const ownerId='11111111-1111-4111-8111-111111111111',id='remote',calls=[],disk=new Map();
 const storage={getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,v)};
 const policy={share_live:true,projectionOptions:{},notify_observers:true};
 storage.setItem('piste-v2-ops-live-remote:'+ownerId,JSON.stringify({ownerId,missions:{m:{id,version:1,generation:1,policy}}}));
 const now=Date.now(),gpsTrack=appendGpsFix(startGpsPose(createGpsPose('ops:m',ownerId),now),{coords:{latitude:48,longitude:7,accuracy:3},timestamp:now},now);
 const mission={kind:'operational',id:'m',ownerUserId:ownerId,gpsOwnerId:ownerId,status:'En cours',trackingState:'active',gpsTrack,trackingElapsedMs:5000};
 const server={id,version:1,generation:1,closed:false,lastSequence:0,points:[],metadata:{}};
 const remote=createOpsLiveRemote({ownerId,storage,call:async b=>{
  calls.push(b.type||b.operation);
  if(b.operation==='list')return [{...server,isOwner:true}];
  if(['head','read'].includes(b.operation))return structuredClone(server);
  if(b.operation!=='command')return [];
  if(b.expectedVersion!==server.version)throw Object.assign(Error('conflict'),{status:409});
  if(b.type==='gps-batch'){
   assert.equal(b.payload.points[0].sequence,server.lastSequence+1);
   server.lastSequence=b.payload.points.at(-1).sequence;
  }
  return {version:++server.version,generation:server.generation};
 }});
 return {calls,server,remote,sync:()=>remote.syncMission(mission,policy)};
}
test('OPS reuses a matching authorized cursor, keeping version checks on every command',async()=>{
 const x=ops();await x.remote.refresh();x.calls.length=0;await x.sync();
 assert.deepEqual(x.calls,['gps-batch','update']);assert.equal(x.server.lastSequence,1);
});
test('A cold OPS client still asks for the server cursor',async()=>{
 const x=ops();await x.sync();assert.deepEqual(x.calls,['head','gps-batch','update']);
});
test('A concurrent OPS upload invalidates the cursor before any replay',async()=>{
 const x=ops();await x.remote.refresh();x.calls.length=0;
 x.server.version++;x.server.lastSequence++;
 await x.sync();
 assert.equal(x.calls.filter(c=>c==='gps-batch').length,1);assert.equal(x.server.lastSequence,1);
 assert.deepEqual(x.calls,['gps-batch','head','update']);
});
test('Closing OPS in another tab stops the stale writer on conflict',async()=>{
 const x=ops();await x.remote.refresh();x.calls.length=0;x.server.version++;x.server.closed=true;
 await x.sync();assert.deepEqual(x.calls,['gps-batch','head']);assert.equal(x.server.lastSequence,0);
});
test('A replacement OPS generation never receives the previous track',async()=>{
 const x=ops();await x.remote.refresh();x.calls.length=0;
 x.server.version++;x.server.generation++;
 await assert.rejects(x.sync(),{status:409});
 assert.deepEqual(x.calls,['gps-batch','head']);assert.equal(x.server.lastSequence,0);
});
test('A missing GPS response still triggers a fallback read without clearing the queue',async()=>{
 let notify,pending=true,version=1,rejectUpload;
 const calls=[],user={id:'a'};
 const client={auth:{getSession:async()=>({data:{session:{user}}}),getUser:async()=>({data:{user}})},
 channel:()=>({on(_,__,cb){notify=cb;return this;},subscribe(){}}),removeChannel(){}};
 const t=createCoachingRemoteTransport({client,sessionId:'s',queue:{ownerId:'a',sessionId:'s',
 listPending:async()=>pending?[{kind:'pose',batchId:'id',points:[{sequence:1}]}]:[],acknowledge:()=>{pending=false;}},
 request:async(_,init)=>{
  const body=JSON.parse(init.body);calls.push(body.operation);
  if(body.type==='gps-batch'){
   version++;notify({payload:{sessionId:'s',version}});
   return new Promise((_,reject)=>{rejectUpload=reject;});
  }
  return Response.json({projection:{id:'s',version,phase:'LAYING'}});
 }});
 await t.getProjection();await t.subscribe();calls.length=0;
 const upload=t.flush();await settle();await new Promise(r=>setTimeout(r,350));
 rejectUpload(Error('response lost'));await assert.rejects(upload);
 assert.deepEqual(calls,['command','read']);assert.equal(pending,true);t.disconnect();
});
import handler from '../api/coaching-guest-demo.mjs';
import {OPS_GUEST_DEMO_OWNER_ID} from '../src/ops-guest-demo-access.mjs';
test('The compact API rechecks a guest link on every watch and respects revocation',async t=>{
 const old=process.env;process.env={...old,VERCEL_ENV:'preview',SUPABASE_V2_SERVICE_ROLE_KEY:'fake'};
 t.after(()=>{process.env=old;});
 let revoked=false,links=0,frames=0;
 t.mock.method(globalThis,'fetch',async url=>{
  if(url.pathname.endsWith('/ops_guest_demo_links')){
   links++;
   return Response.json([{owner_id:OPS_GUEST_DEMO_OWNER_ID,token_hash:'fake',session_id:'s',generation:1,
    revoked_at:revoked?'revoked':null,expires_at:new Date(Date.now()+60000).toISOString()}]);
  }
  assert.ok(url.pathname.endsWith('/ops_guest_demo_frame'));frames++;
  return Response.json({status:'live',seconds:10,points:[[1,48,7,5,1700000000000]]});
 });
 const res={setHeader(k,v){if(k==='Cache-Control')assert.equal(v,'no-store');},status(n){assert.equal(n,200);return this;},json:v=>v};
 const watch=format=>handler({method:'POST',headers:{},body:{action:'watch',kind:'ops',token:'A'.repeat(43),format}},res);
 const first=await watch();assert.equal(first.searchGps.segments[0][0].latitude,48);
 const second=await watch(guestFormat);assert.equal(second.format,guestFormat);assert.deepEqual(decodeGuestFrame(second),first);
 revoked=true;assert.deepEqual(await watch(guestFormat),{status:'closed'});assert.equal(links,3);assert.equal(frames,2);
});
