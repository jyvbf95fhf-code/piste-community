import test from 'node:test';
import assert from 'node:assert/strict';
import {createOperationalMissionStore} from '../src/operational-missions.mjs';
import {createCommunityAutoPublication} from '../src/community-auto-publication.mjs';
import {accountCommunitySourceOptions} from '../src/community-sources.mjs';
import {createCommunityFeedService} from '../src/server/community-feed-service.mjs';
import {createCoachingRemoteQueue} from '../src/coaching-remote-queue.mjs';
const actor='10000000-0000-4000-8000-000000000001';
const memory=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}};
const mission=storage=>createOperationalMissionStore({storage,ownerId:actor});
const draft={dog:{id:'dog',name:'Test'},handler:{id:actor,name:'Test'}};
const ops={id:'ops:training',kind:'operational',status:'Terminée',finishedAt:'2026-11-05T00:00:00Z',distanceM:215,title:'Private',dog:draft.dog,trace:[0,1].map(i=>({x:7,y:48+i*.001,space:'wgs84'}))};
const coaching={...ops,id:'coaching:training',kind:'coaching',status:'DEBRIEF'};
const map={coordinateSpace:'wgs84',segments:[[{x:7,y:48},{x:7,y:48.001}]]};
const post=(fields={distance:'215 m'},visibility='contacts')=>({visibility,text:'',attachment:{sourceId:ops.id,type:'session',fields}});
const cmd=(p,action='create-post')=>({action,commandId:crypto.randomUUID(),post:p,operation:'community-feed-command'});
test('Live OPS on at creation, explicit choice retained on local reload',()=>{
 const storage=memory(),s=mission(storage),m=s.createDraft(draft);
 assert.equal(m.liveSharing,true);
 s.setLiveSharing(m.id,true);assert.equal(mission(storage).get(m.id).liveSharing,true);
 s.setLiveSharing(m.id,false);assert.equal(mission(storage).get(m.id).liveSharing,false);
});
test('unreadable local backup cannot be overwritten by a new draft',()=>{
 for(const bad of ['{','null',JSON.stringify({ownerId:actor,version:1,missions:[{}]})]){
  const storage=memory(),key='piste-v2-ops-gps:'+actor;storage.setItem(key,bad);
  const s=mission(storage);assert.ok(s.persistenceWarning());assert.throws(()=>s.createDraft(draft));assert.equal(storage.getItem(key),bad);
 }
});
test('Coaching keeps pending GPS batches across storage interruption',async()=>{
 let rows=[],offline=false;
 const q=createCoachingRemoteQueue({userId:actor,sessionId:'test',storage:{update:(_,fn)=>{if(offline)throw Error('offline');return rows=fn(rows)}}});
 await q.appendPoint('pose',{sequence:1});const [batch]=await q.sealPending();
 offline=true;await assert.rejects(q.acknowledge(batch.batchId));offline=false;
 assert.deepEqual(await q.listPending(),[batch]);await q.acknowledge(batch.batchId);assert.deepEqual(await q.listPending(),[]);
});
test('Coaching retries IndexedDB open after a transient error',async t=>{
 const old=Object.getOwnPropertyDescriptor(globalThis,'indexedDB');
 t.after(()=>{if(old)Object.defineProperty(globalThis,'indexedDB',old);else delete globalThis.indexedDB;});
 let attempts=0;
 Object.defineProperty(globalThis,'indexedDB',{configurable:true,value:{open(){
  const req={error:Error('open '+(++attempts))};queueMicrotask(()=>req.onerror());return req;
 }}});
 const queue=createCoachingRemoteQueue({userId:actor,sessionId:'test'});
 await assert.rejects(queue.listPending(),/open 1/);
 await assert.rejects(queue.listPending(),/open 2/);
});
import {CommunityScreen} from '../src/community-screen.mjs';
test('OPS restoration preserves the original read-only copy and Live flag',()=>{
 const s=mission(memory()),m=s.createDraft(draft);
 const v=s.restoreCloud({schemaVersion:1,id:crypto.randomUUID(),kind:'ops',revision:1,updatedAt:new Date().toISOString(),deletedAt:null,payload:{...m,liveSharing:true}});
 assert.equal(v.liveSharing,true);assert.equal(v.cloudReadOnly,true);
});
test('auto publication cannot cross accounts when a queued call is retried',async()=>{
 let calls=0;
 const a=createCommunityAutoPublication({ownerId:actor,getOwnerId:()=>null,storage:memory(),call:async()=>{calls++}});
 await a.sync({sessions:[coaching]});await a.retry();a.dispose();assert.equal(calls,0);
});
for(const [status,count] of [['En cours',0],['Terminée',1],['Archivée',1]]){
 test('OPS feed publication for '+status,async()=>{
  const calls=[],a=createCommunityAutoPublication({ownerId:actor,storage:memory(),call:async b=>{calls.push(b);return {createdPostId:'test'}}});
  try{
   const data={operational:[{...ops,status}]};
   await a.sync(data);await a.sync(data);
   assert.equal(calls.length,count);
   if(count){
    assert.equal(calls[0].post.visibility,'contacts');
    assert.equal(calls[0].post.attachment.sourceId,ops.id);
    assert.deepEqual(calls[0].post.attachment.fields.map.segments,map.segments);
   }
  }finally{a.dispose();}
 });
}
test('OPS composer offers the original map and dog fields',()=>{
 const sourceOptions=accountCommunitySourceOptions({operational:[ops]});
 const markup=CommunityScreen({route:{type:'new'},store:{getProfile:()=>({}),getFeedStatus:()=>({})},source:sourceOptions[0],sourceOptions});
 for(const field of ['map','dog','distance','title'])assert.ok(markup.includes('name="shareFields" value="'+field+'"'));
});
test('OPS feed service forwards map on creation to simulated storage',async()=>{
 const api=createCommunityFeedService({rpc:async(_,args)=>({data:args.p_body.post})});
 const result=await api.command(actor,cmd(post({map})));
 assert.deepEqual(result.attachment.fields.map,map);
});
test('OPS feed service preserves corridor updates',async()=>{
 const api=createCommunityFeedService({rpc:async(_,args)=>({data:args.p_attachment})});
 const corridor={provenance:'estimated',polygons:[[{x:7,y:48},{x:7,y:48.001},{x:7.001,y:48}]]};
 const result=await api.command(actor,cmd(post({map:{...map,corridor}}),'refresh-session-map'));
 assert.deepEqual(result.fields.map.corridor,corridor);
});
test('Coaching still posts to contacts',async()=>{
 const calls=[],a=createCommunityAutoPublication({ownerId:actor,storage:memory(),call:async b=>{calls.push(b);return {createdPostId:'test'}}});
 await a.sync({sessions:[coaching]});a.dispose();
 assert.deepEqual(calls.map(b=>b.post.attachment.sourceId),[coaching.id]);
 assert.equal(calls[0].post.visibility,'contacts');
});
