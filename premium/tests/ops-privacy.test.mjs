import test from 'node:test';
import assert from 'node:assert/strict';
import {createOperationalMissionStore} from '../src/operational-missions.mjs';
import {createCommunityAutoPublication} from '../src/community-auto-publication.mjs';
import {accountCommunitySourceOptions} from '../src/community-sources.mjs';
import {createCommunityFeedService} from '../src/server/community-feed-service.mjs';
import {createCommunityFeed} from '../src/community-feed.mjs';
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
test('no automatic OPS on closure or restoration, Coaching continues',async()=>{
 const calls=[],a=createCommunityAutoPublication({ownerId:actor,storage:memory(),call:async b=>{calls.push(b);return {createdPostId:'test'}}});
 await a.sync({operational:[ops,{...ops,id:'ops:restored',status:'Archivée'}],sessions:[coaching]});
 assert.deepEqual(calls.map(b=>b.post.attachment.sourceId),[coaching.id]);a.dispose();
});
test('legacy OPS create and map retries never leave the device or block Coaching',async()=>{
 const storage=memory(),calls=[],key='piste.community.auto.v1:'+actor;
 const pending=['create-post','refresh-session-map'].map(action=>({sourceId:ops.id,body:cmd(post({map}),action)}));
 pending.push({sourceId:coaching.id,body:cmd(post({map}))});
 storage.setItem(key,JSON.stringify({ownerId:actor,done:[],pending}));
 const a=createCommunityAutoPublication({ownerId:actor,storage,call:async b=>{calls.push(b);return {createdPostId:'test'}}});
 await a.retry();await a.sync({sessions:[coaching]});a.dispose();
 assert.deepEqual(calls.map(b=>b.post.attachment.sourceId),[coaching.id]);
});
test('manual OPS source excludes names, coordinates and custom mission title',()=>{
 const [v]=accountCommunitySourceOptions({operational:[ops]});
 assert.deepEqual(v.data,{title:'Piste opérationnelle',distance:'215 m'});
});
test('server denies legacy sends, map refresh, names, arbitrary stats and broad audience before RPC',async()=>{
 let calls=0;const api=createCommunityFeedService({rpc:async()=>{calls++;return {data:{}}}});
 const confirmed=p=>({...cmd(p),opsSummaryConfirmed:true});
 for(const b of [cmd(post()),cmd(post({map}),'refresh-session-map'),confirmed(post({map})),confirmed(post({title:'Private'})),confirmed(post({dog:{name:'Test'}})),confirmed(post({distance:'Private'})),confirmed(post({distance:'215 m'},'community'))]){
  await assert.rejects(async()=>api.command(actor,b),e=>e.status===403);
 }
 assert.equal(calls,0);
});
test('confirmed OPS summary passes from client to server, private downgrade remains possible',async()=>{
 const sent=[],api=createCommunityFeedService({rpc:async(_,args)=>{sent.push(args.p_body);return {data:{ownerId:actor,version:1,createdPostId:'p',profiles:[],posts:[{id:'p'}]}}}});
 const {store}=createCommunityFeed({ownerId:actor,baseStore:{},call:b=>api.command(actor,b)});
 await store.createPost({visibility:'contacts',source:{type:'session',id:ops.id,data:{distance:'215 m'},fields:['distance']}});
 assert.equal(sent[0].post.visibility,'contacts');assert.deepEqual(sent[0].post.attachment.fields,{distance:'215 m'});
 await api.command(actor,cmd(post({map},'private')));assert.equal(sent[1].post.visibility,'private');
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
test('OPS composer starts private and never offers map, dog or community audience',()=>{
 const sourceOptions=accountCommunitySourceOptions({operational:[ops]});
 const markup=CommunityScreen({route:{type:'new'},store:{getProfile:()=>({}),getFeedStatus:()=>({})},source:sourceOptions[0],sourceOptions});
 assert.match(markup,/name="visibility" value="private" checked/);
 assert.doesNotMatch(markup,/name="visibility" value="community"|name="shareFields" value="(dog|map)"/);
 assert.match(markup,/name="shareFields" value="distance"/);
});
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
import {createCommunityController} from '../src/community-controller.mjs';
test('OPS summary only uses selected statistics, defaults private and requires confirmation',async()=>{
 const sourceOptions=accountCommunitySourceOptions({operational:[ops]});
 const [source]=sourceOptions,sent=[];
 const c=createCommunityController({sourceOptions,store:{getFeedStatus:()=>({}),createPost:p=>{sent.push(p);return {id:'p'}}}});
 const input={sourceType:'session',sourceId:source.id,fields:[]};
 assert.throws(()=>c.submit('post-create',input));
 c.submit('post-create',{...input,fields:['distance'],text:'private',dogId:'test'});
 assert.equal(sent.length,0);await c.dispatch('confirm-post');
 assert.equal(sent[0].visibility,'private');assert.equal(sent[0].text,'');assert.equal(sent[0].dogId,null);
 const markup=CommunityScreen({route:{type:'new'},store:{getProfile:()=>({}),getFeedStatus:()=>({})},source,sourceOptions});
 assert.doesNotMatch(markup,/name="dogId"|name="text"|name="photo"/);
});
