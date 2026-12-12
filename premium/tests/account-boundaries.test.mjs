import test from 'node:test';
import assert from 'node:assert/strict';
import {createOpsLiveTransport} from '../src/ops-live-transport.mjs';
import {createCoachingRemoteTransport} from '../src/coaching-remote-transport.mjs';
import {createPersonalCloudRepository} from '../src/personal-cloud-client.mjs';
import {createPisteHistoryClient} from '../src/piste-history-client.mjs';
import {COACHING_REMOTE} from '../src/coaching-remote-config.mjs';

function fixture(){
 let user='a',token='test',calls=0;
 const client={supabaseUrl:COACHING_REMOTE.url,auth:{
  getSession:async()=>({data:{session:user?{user:{id:user},access_token:token}:null}}),
  getUser:async()=>({data:{user:{id:user}}})
 }};
 const set=id=>{user=id;token='renewed';};
 function options(after){
  return {client,ownerId:'a',getOwnerId:()=> 'a',request:async()=>{
   calls++;
   return {ok:true,json:async()=>{after();return {result:[],records:[],projection:{id:'s',phase:'LAYING',version:2},acknowledgedVersion:2};}};
  }};
 }
 return {set,options,calls:()=>calls};
}
const operations={
 ops:o=>createOpsLiveTransport(o)({operation:'list'}),
 history:o=>createPisteHistoryClient(o).call({operation:'catalogue'}),
 backup:o=>createPersonalCloudRepository(o).list({}),
 coaching:o=>createCoachingRemoteTransport({...o,sessionId:'s',queue:{ownerId:'a'}}).getProjection()
};
for(const [name,run] of Object.entries(operations)){
 for(const id of ['b',null])test(name+' blocks a late response after '+(id?'account switch':'logout'),async()=>{
  const f=fixture();await assert.rejects(run(f.options(()=>f.set(id))),{status:401});assert.equal(f.calls(),1);
 });
 test(name+' permits token renewal on the same account',async()=>{
  const f=fixture();await run(f.options(()=>f.set('a')));assert.equal(f.calls(),1);
 });
 test(name+' rejects mismatched account before network access',async()=>{
  const f=fixture();f.set('b');await assert.rejects(run(f.options(()=>{})));assert.equal(f.calls(),0);
 });
}
test('An account switch cannot acknowledge GPS or restore the private projection',async()=>{
 const f=fixture(),seen=[];let acknowledged=false;
 const t=createCoachingRemoteTransport({...f.options(()=>f.set('b')),sessionId:'s',
  queue:{ownerId:'a',sessionId:'s',listPending:async()=>acknowledged?[]:[{batchId:'1',kind:'pose',points:[{}]}],acknowledge:()=>{acknowledged=true;}},
  onProjection:p=>seen.push(p)});
 await assert.rejects(t.flush(),{status:401});assert.equal(acknowledged,false);assert.deepEqual(seen,[null]);
});
test('Realtime cannot subscribe a replacement account to the prior session',async()=>{
 const f=fixture();f.set('b');const options=f.options(()=>{});
 options.client.channel=()=>assert.fail('wrong account reached Realtime');
 const t=createCoachingRemoteTransport({...options,sessionId:'s',queue:{ownerId:'a'}});
 await assert.rejects(t.subscribe(),{status:401});
});
test('A successful GPS batch response is ignored when the account changed during upload',async()=>{
 const f=fixture(),seen=[];let acknowledged=false;
 const options=f.options(()=>{if(f.calls()===2)f.set('b');});
 const t=createCoachingRemoteTransport({...options,sessionId:'s',
  queue:{ownerId:'a',sessionId:'s',listPending:async()=>acknowledged?[]:[{batchId:'1',kind:'pose',points:[{sequence:1}]}],acknowledge:()=>{acknowledged=true;}},
  onProjection:p=>seen.push(p?.id??null)});
 await t.getProjection();
 await assert.rejects(t.flush(),{status:401});
 assert.equal(f.calls(),2);assert.equal(acknowledged,false);assert.deepEqual(seen,['s',null]);
});
