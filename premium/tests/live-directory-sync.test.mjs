import test from 'node:test';
import assert from 'node:assert/strict';
import {createCommunityAutoPublication} from '../src/community-auto-publication.mjs';
import {createCommunityLiveService} from '../src/server/community-live-service.mjs';

test('completed publications skip geometry and storage, retries keep their command id',async()=>{
 let writes=0,reads=0;
 const calls=[],storage={getItem:()=>null,setItem(){writes++;}};
 const service=createCommunityAutoPublication({ownerId:'owner',storage,call:async body=>{
  calls.push(body.commandId); if(calls.length===1)throw Error('offline');return {createdPostId:'post'};
 }});
 const source={id:'coaching:1',kind:'coaching',status:'ARCHIVED',finishedAt:'2026-11-06T00:00:00Z',mode:'simple_blind'};
 await service.sync({sessions:[source,source]});
 await service.retry();
 const before=writes;
 for(let i=0;i<20;i++)await service.sync({sessions:[{...source,trace:{get length(){reads++;return 0;}}}]});
 assert.equal(reads,0);assert.equal(writes,before);assert.equal(calls.length,2);assert.equal(calls[0],calls[1]);service.dispose();
});
test('failed persistence is retried before sending',async()=>{
 let blocked=true,sends=0;
 const service=createCommunityAutoPublication({ownerId:'owner',storage:{getItem:()=>null,setItem(){if(blocked)throw Error('storage');}},call:async()=>{sends++;return {createdPostId:'post'};}});
 await service.sync({sessions:[{id:'coaching:2',kind:'coaching',status:'ARCHIVED',finishedAt:'2026-11-06T00:00:00Z'}]});
 assert.equal(sends,0);blocked=false;await service.retry();assert.equal(sends,1);service.dispose();
});
test('directory activity and visibility match full rows, driver and departed excluded from blind supervision',async()=>{
 const now=Date.now();
 for(const mode of ['normal','simple_blind','full_blind'])for(const who of ['driver','observer','departed'])for(const phase of ['LAYING','SEARCH_RUNNING']){
  const list=async slim=>{
   const gps={segments:[[slim?{timestamp:now}:{timestamp:now,latitude:48,longitude:7}]]};
   const row={id:'s',owner_id:'owner',version:7,updated_at:new Date(now-180000).toISOString(),state:{session:{mode,roles:{driver:'driver'},control:{departures:[{participantId:'departed'}]}},members:[],tracer:{gpsPose:gps},search:{phase}}};
   return (await createCommunityLiveService({rpc:async()=>({data:[row]})}).list(who)).sessions[0];
  };
  const entry=await list(true);
  assert.deepEqual(entry,await list(false));
  assert.equal(entry.activity.state,mode==='normal'||(who==='observer'&&phase==='SEARCH_RUNNING')?'live':'disconnected');
  assert.equal(entry.ownerId,mode==='full_blind'?null:'owner');
  assert.ok(!('map' in entry)&&!('pose' in entry));
 }
});
