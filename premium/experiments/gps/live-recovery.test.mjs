import test from 'node:test';
import assert from 'node:assert/strict';
import {createFriendLiveClient} from '../../src/friend-live-client.mjs';
import {createCoachingRemoteTransport} from '../../src/coaching-remote-transport.mjs';
import {createCoachingRemoteQueue} from '../../src/coaching-remote-queue.mjs';
// Virtual clock, in-memory acknowledgements and compact observer responses. No external traffic.
test('Deux heures · 10 pistes et 40 observateurs, coupure de 180 s et accusé perdu',async()=>{
 const size=10,ages=[];
 let time=0;
 const devices=Array.from({length:size},()=>{
  let rows=[],version=1,count=0,online=true,attempts=0;
  const sessionId=crypto.randomUUID(),userId=crypto.randomUUID(),ids=new Set();
  const queue=createCoachingRemoteQueue({userId,sessionId,storage:{update:async(_,f)=>rows=f(rows)}});
  const client={auth:{getSession:async()=>({data:{session:{user:{id:userId}}}})}};
  const transport=createCoachingRemoteTransport({client,queue,sessionId,online:()=>online,request:async(_,opt)=>{
   const cmd=JSON.parse(opt.body);
   if(cmd.type){
    attempts++;
    if(!ids.has(cmd.commandId)){
     ids.add(cmd.commandId);
     for(const p of cmd.payload.points)assert.equal(p.sequence,++count);
     version++;
     if(count===600)throw Error('ack lost');
    }
   }
   return {ok:true,json:async()=>({projection:{id:sessionId,version,phase:'SEARCH_RUNNING'},acknowledgedVersion:version})};
  }});
  const viewers=Array.from({length:4},()=>createFriendLiveClient({
   ownerId:crypto.randomUUID(),clock:()=>time*1000,
   call:async body=>{
    assert.equal(body.operation,'community-live-read');
    assert.equal(body.sessionId,sessionId);
    if(!online)throw Error('offline');
    return {projection:{id:sessionId,version,last:count}};
   }
  }));
  return async t=>{
   if(t===0)return Promise.all(viewers.map(v=>v.open(sessionId)));
   if(t%5===0){
   for(let j=t-4;j<=t;j++)await queue.appendPoint('search',{sequence:j});
   online=t<3600||t>=3780;
   if(online){
    if(t===600)await assert.rejects(transport.flush(true),e=>e.unavailable);
    else await transport.flush(true);
   }
   }
   for(const v of viewers){
    if(t===3780)await v.resume();
    else await v.tick();
    const seen=v.view().projection.last;
    if(online)ages.push(t-seen);
    if(t===3779)assert.equal(seen,3595);
    if(t===3780||t===7200)assert.equal(seen,t);
   }
   if(t===7200){await transport.flush();assert.equal(count,7200);assert.equal(rows.length,0);transport.disconnect();return attempts;}
  };
 });
 let result;
 for(time=0;time<=7200;time++)result=await Promise.all(devices.map(step=>step(time)));
 ages.sort((a,b)=>a-b);
 const p95=ages[Math.floor(ages.length*.95)];
 console.log('online p95 in simulated seconds',p95);
 assert.ok(p95<10);
 console.log('FLEET',size,'points',size*7200,'attempts',result.reduce((a,b)=>a+b));
});
