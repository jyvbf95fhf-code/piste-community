import test from 'node:test';
import assert from 'node:assert/strict';
import {createCoachingRemoteTransport} from '../src/coaching-remote-transport.mjs';
import {createCoachingRemoteQueue} from '../src/coaching-remote-queue.mjs';
import {trackRecovery} from '../src/track-recovery.mjs';
import {createTrackDraft,addTrackPoint,setTrackMode} from '../src/track-editor.mjs';
import {createTrackRoutingController} from '../src/track-routing-controller.mjs';
import {createTrackRoutingService} from '../src/track-routing-service.mjs';

function device(onRequest){
 let rows=[],version=1;
 const sessionId=crypto.randomUUID(),userId=crypto.randomUUID();
 const queue=createCoachingRemoteQueue({userId,sessionId,storage:{update:async(_,f)=>rows=f(rows)}});
 const client={auth:{getSession:async()=>({data:{session:{user:{id:userId}}}})}};
 const transport=createCoachingRemoteTransport({client,queue,sessionId,request:async(_,opt)=>{
  const cmd=JSON.parse(opt.body);
  if(cmd.type){await onRequest(cmd);version++;}
  return {ok:true,json:async()=>({projection:{id:sessionId,version,phase:'SEARCH_RUNNING'},acknowledgedVersion:version})};
 }});
 return {transport,queue};
}
for(const size of [10,25,50])test(size+' sessions · un point par seconde et réponse après une seconde',async()=>{
 await Promise.all(Array.from({length:size},async()=>{
  let t=0,calls=0;
  const received=[];
  const tick=async()=>{if(++t<=60)await queue.appendPoint('search',{sequence:t});};
  const {queue,transport}=device(async cmd=>{
   calls++;received.push(...cmd.payload.points.map(p=>p.sequence));await tick();
  });
  await transport.getProjection();
  while(t<60){await tick();if(t%5===0)await transport.flush(true);}
  await transport.flush();
  assert.equal(calls,12);
  assert.deepEqual(received,Array.from({length:60},(_,i)=>i+1));
  assert.equal((await queue.listPending()).length,0);
 }));
});
test('Fin pendant un envoi lent · attendre aussi le dernier point',async()=>{
 const gate=Promise.withResolvers(),started=Promise.withResolvers(),seen=[];
 const {queue,transport}=device(async cmd=>{
  seen.push(cmd.payload.points?.[0].sequence??cmd.type);
  if(seen.length===1){started.resolve();await gate.promise;}
 });
 await transport.getProjection();
 await queue.appendPoint('search',{sequence:1});
 const sending=transport.flush(true);await started.promise;
 await queue.appendPoint('search',{sequence:2});
 const finish=transport.sendCommand('finish-search');
 gate.resolve();await Promise.all([sending,finish]);
 assert.deepEqual(seen,[1,2,'finish-search']);
});
test('Interruption réseau · bloquer la fin et garder la même référence au nouvel envoi',async()=>{
 const ids=[];
 const {queue,transport}=device(async cmd=>{
  ids.push(cmd.commandId);if(ids.length===1)throw Error('offline');
 });
 await queue.appendPoint('search',{sequence:1});
 await assert.rejects(transport.sendCommand('finish-search'));
 assert.equal((await queue.listPending()).length,1);
 await transport.sendCommand('finish-search');
 assert.equal(ids.length,3);assert.equal(ids[0],ids[1]);
});
const base=createTrackDraft({geographic:true});
const draft=addTrackPoint(addTrackPoint(setTrackMode(base,'follow'),{x:7,y:48}),{x:7.01,y:48});
test('Brouillon · restauration par compte, sans historique ni conflit de points',()=>{
 const map=new Map(),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 const store=trackRecovery(storage,'a','/track-builder');
 assert.equal(store.save(draft),true);
 assert.equal(trackRecovery(storage,'b','/track-builder').restore(base),null);
 const restored=store.restore(base);
 assert.equal(restored.points[1].incomingMode,'follow');
 assert.equal(restored.undoStack.length,0);
 assert.equal(new Set(addTrackPoint(restored,{x:7.02,y:48}).points.map(p=>p.id)).size,3);
 store.clear();assert.equal(store.restore(base),null);
 assert.throws(()=>trackRecovery({...storage,setItem(){throw Error('quota')}},'a','x').save(draft));
});
test('Expiration de calcul · aucune boucle et reprise manuelle',async()=>{
 let calls=0;
 const service=createTrackRoutingService({getAccessToken:async()=>'demo',timeoutMs:8,fetch:async(url,{signal})=>{
  calls++;return new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason)));
 }});
 const controller=createTrackRoutingController({service,getContext:()=>({ownerId:'demo',id:'s',draft})});
 controller.reconcile();await new Promise(r=>setTimeout(r,45));
 assert.equal(calls,1);controller.retry();await new Promise(r=>setTimeout(r,45));
 assert.equal(calls,2);controller.dispose();
});
