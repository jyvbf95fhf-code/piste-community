import {test} from 'node:test';import assert from 'node:assert/strict';import {cleanPushSubscription} from '../src/server/web-push-service.mjs';import {leavePushAccount,configureWebPush,reconcileWebPushOwner} from '../src/web-push-client.mjs';
test('push subscriptions reject arbitrary/private network endpoints and malformed keys',()=>{const keys={p256dh:'a'.repeat(87),auth:'b'.repeat(22)};assert.equal(cleanPushSubscription({endpoint:'https://web.push.apple.com/a',keys}).keys.auth,keys.auth);for(const endpoint of ['http://127.0.0.1/x','https://internal.test/x','https://web.push.apple.com.evil.test/x','https://user:pass@web.push.apple.com/x'])assert.throws(()=>cleanPushSubscription({endpoint,keys}));assert.throws(()=>cleanPushSubscription({endpoint:'https://fcm.googleapis.com/x',keys:{p256dh:'x',auth:'x'}}));});
test('changing account unsubscribes the previous local device endpoint',async()=>{let unsubscribed=0,removed=0;const navigator={serviceWorker:{async getRegistration(){return {pushManager:{async getSubscription(){return {endpoint:'https://web.push.apple.com/a',async unsubscribe(){unsubscribed++;}};}}};}}};const storage={getItem:()=>JSON.stringify({ownerId:'a',endpoint:'https://web.push.apple.com/a'}),removeItem(){removed++;}};await reconcileWebPushOwner('a',{navigator,storage});assert.equal(unsubscribed,0);await reconcileWebPushOwner('b',{navigator,storage});assert.equal(unsubscribed,1);assert.equal(removed,1);});

test('Live start Push sends a generic alert to claimed devices and opens Live',async()=>{
 const {createLiveStartPush}=await import('../src/server/live-start-push.mjs');
 const {readFile}=await import('node:fs/promises');
 const {runInNewContext}=await import('node:vm');
 const recipient='observer';
 const subscription={endpoint:'https://web.push.apple.com/synthetic',keys:{p256dh:'a'.repeat(87),auth:'b'.repeat(22)}};
 const sent=[];
 const admin={
  async rpc(method,args){assert.equal(method,'claim_live_start_push');assert.equal(args.p_kind,'ops');return {data:[recipient]};},
  from(table){
   if(table==='v2_push_keys')return {select:()=>({eq:()=>({maybeSingle:async()=>({data:{public_key:'public',private_key:'private'}})})})};
   assert.equal(table,'v2_push_subscriptions');
   return {select:()=>({eq:async (key,id)=>{assert.equal(id,recipient);return {data:[{subscription}]};}})};
  }
 };
 const delivery={async sendNotification(device,payload,options){assert.deepEqual(device,subscription);assert.equal(options.TTL,300);sent.push(JSON.parse(payload));}};
 assert.equal(createLiveStartPush({admin,delivery}),null);
 const notify=createLiveStartPush({admin,delivery,enabled:true});
 await notify({kind:'ops',id:'private-id',actor:'private-actor',commandId:'private-command'});
 assert.equal(sent.length,1);
 assert.doesNotMatch(JSON.stringify(sent),/private-id|private-actor|private-command|observer/);
 const events=new Map(),notices=[],windows=[];
 const self={location:{origin:'https://piste.test'},registration:{async showNotification(title,options){notices.push({title,options});}},
  clients:{async matchAll(){return [];},async openWindow(url){windows.push(url);}},
  addEventListener(type,callback){events.set(type,callback);}};
 runInNewContext(await readFile(new URL('../sw.js',import.meta.url),'utf8'),{self,URL});
 const fire=async(type,data)=>{let pending;events.get(type)({...data,waitUntil:work=>{pending=work;}});await pending;};
 await fire('push',{data:{json:()=>sent[0]}});
 assert.equal(notices[0].title,'🔴 Piste opérationnelle en cours');
 assert.equal(notices[0].options.body,'Touchez pour suivre le direct.');
 await fire('notificationclick',{notification:{data:notices[0].options.data,close(){}}});
 assert.deepEqual(windows,['/live']);
 await fire('push',{data:{json:()=>({tag:'piste-coaching'})}});
 assert.equal(notices[1].options.data.url,'/notifications');
 await notify({kind:'ops',id:'private-id',actor:'private-actor',commandId:'private-command',conductorName:'  Camille Martin  '});
 assert.equal(sent[1].conductorName,'Camille Martin');
 await fire('push',{data:{json:()=>sent[1]}});
 assert.equal(notices[2].title,'🔴 Piste opérationnelle en cours');
 assert.equal(notices[2].options.body,'Camille Martin a démarré le pistage. Touchez pour suivre le direct.');
 await fire('push',{data:{json:()=>({tag:'piste-live-coaching',conductorName:'Alex Dupont'})}});
 assert.equal(notices[3].title,'Live Coaching · PISTE Community');
 assert.equal(notices[3].options.body,'Alex Dupont et son chien viennent de démarrer la recherche.');
 await fire('push',{data:{json:()=>({tag:'piste-live-coaching',conductorName:null})}});
 assert.equal(notices[4].options.body,'Un Live Coaching vient de démarrer.');

});

test('Coaching stages send a neutral alert and open only the verified session route',async()=>{
 const {createCoachingStagePush}=await import('../src/server/coaching-stage-push.mjs');
 const {readFile}=await import('node:fs/promises');
 const {runInNewContext}=await import('node:vm');
 const id='12345678-1000-4000-8000-000000000001';
 const sent=[],rpcCalls=[],events=new Map(),notices=[],windows=[];
 const notify=createCoachingStagePush({delivery:{},admin:{async rpc(method,args){
  assert.equal(method,'claim_coaching_stage_push');
  rpcCalls.push(args);
  return {data:['participant']};
 }},push:{async notify(member,payload){assert.equal(member,'participant');sent.push(payload);}}});
 await notify({id,actor:'hidden-traceur',commandId:'private',command:'finish-pose'});
 await notify({id,actor:'hidden-traceur',commandId:'private',command:'start-pose'});
 await notify({id,actor:'hidden-traceur',commandId:'private',command:'in-place'});
 assert.deepEqual(rpcCalls.map(call=>call.p_stage),['pose-started','traceur-ready']);
 assert.doesNotMatch(JSON.stringify(sent),/hidden-traceur|private/);
 const self={location:{origin:'https://piste.test'},registration:{async showNotification(title,options){notices.push(options);}},
  clients:{async matchAll(){return [];},async openWindow(url){windows.push(url);}},
  addEventListener(type,callback){events.set(type,callback);}};
 runInNewContext(await readFile(new URL('../sw.js',import.meta.url),'utf8'),{self,URL});
 const fire=async(type,data)=>{let pending;events.get(type)({...data,waitUntil:work=>{pending=work;}});await pending;};
 await fire('push',{data:{json:()=>sent[1]}});
 assert.equal(notices[0].body,'La piste est prête. Le conducteur peut démarrer.');
 await fire('notificationclick',{notification:{data:notices[0].data,close(){}}});
 assert.deepEqual(windows,['/coaching/session?session='+id]);
 await fire('push',{data:{json:()=>({...sent[0],url:'https://wrong.test'})}});
 assert.equal(notices[1].data.url,'/notifications');
});

test('Team message pushes hide content and open only their conversation',async()=>{
 const {notifyTeamMessage}=await import('../src/server/team-message-push.mjs');
 const {readFile}=await import('node:fs/promises');
 const {runInNewContext}=await import('node:vm');
 const id='12345678-1000-4000-8000-000000000001';
 const payloads=[],notices=[],windows=[],events=new Map();
 const push={async notify(recipient,payload){assert.equal(recipient,'participant');payloads.push(payload);}};
 for(const kind of ['ops','coaching'])await notifyTeamMessage(push,['participant'],kind,id);
 const self={location:{origin:'https://piste.test'},registration:{async showNotification(title,options){notices.push({title,options});}},
  clients:{async matchAll(){return [];},async openWindow(url){windows.push(url);}},
  addEventListener(type,callback){events.set(type,callback);}};
 runInNewContext(await readFile(new URL('../sw.js',import.meta.url),'utf8'),{self,URL});
 const fire=async(type,data)=>{let pending;events.get(type)({...data,waitUntil:work=>{pending=work;}});await pending;};
 for(const payload of payloads)await fire('push',{data:{json:()=>({...payload,body:'Message confidentiel'})}});
 assert.deepEqual(notices.map(v=>v.title),['Nouveau message · OPS','Nouveau message · Coaching']);
 for(const {options} of notices){
  assert.equal(options.body,'Ouvrir la messagerie de la session.');
  await fire('notificationclick',{notification:{data:options.data,close(){}}});
 }
 assert.deepEqual(windows,['/live/ops/'+id+'?messages=1','/coaching/session?session='+id+'&messages=1']);
 await fire('push',{data:{json:()=>({...payloads[0],url:'https://wrong.test/live/ops/'+id+'?messages=1'})}});
 assert.equal(notices.at(-1).options.data.url,'/notifications');
});

function pushFixture(){
 const map=new Map();
 const storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 const endpoint='https://web.push.apple.com/abc';
 storage.setItem('piste-v2-push-owner',JSON.stringify({ownerId:'a',endpoint}));
 let sub={endpoint,async unsubscribe(){sub=null;return true}};
 const reg={pushManager:{getSubscription:async()=>sub}};
 const navigator={serviceWorker:{getRegistration:async()=>reg,ready:Promise.resolve(reg)}};
 const sent=[];
 const options={ownerId:'a',getOwnerId:()=> 'a',navigator,storage,Notification:{permission:'granted'},call:async body=>{sent.push(body);return {subscribed:false}}};
 return {options,storage,sent,endpoint};
}
test('Logout retires only this endpoint and preserves the opt-in',async()=>{
 const {options,storage,sent,endpoint}=pushFixture();
 await leavePushAccount(options);
 assert.deepEqual(sent,[{operation:'push-unsubscribe',endpoint}]);
 assert.equal(storage.getItem('piste-v2-push-choice:a'),'on');
 assert.equal(storage.getItem('piste-v2-push-owner'),null);
 assert.equal(storage.getItem('piste-v2-push-retired:a'),null);
});
test('Offline logout retries only on the original account and respects explicit opt-out',async()=>{
 const {options,storage,sent,endpoint}=pushFixture();
 storage.setItem('piste-v2-push-choice:a','off');
 await leavePushAccount({...options,call:async()=>{throw Error('offline')}});
 await configureWebPush({...options,ownerId:'b',getOwnerId:()=> 'b',automatic:true,enable:true});
 assert.equal(sent.length,0);
 await configureWebPush({...options,automatic:true,enable:true});
 assert.deepEqual(sent,[{operation:'push-unsubscribe',endpoint}]);
 assert.equal(storage.getItem('piste-v2-push-choice:a'),'off');
});
test('Switch without logout queues the old subscription for its owner',async()=>{
 const {options,storage,sent,endpoint}=pushFixture();
 await reconcileWebPushOwner('b',options);
 assert.equal(sent.length,0);
 assert.deepEqual(JSON.parse(storage.getItem('piste-v2-push-retired:a')),[endpoint]);
});
