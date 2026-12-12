import test from 'node:test';
import assert from 'node:assert/strict';
import {createCoachingRemoteTransport} from '../src/coaching-remote-transport.mjs';
import {syncCoachingVideo} from '../src/coaching-video-pilot.mjs';
import {mountOpsTeamChat} from '../src/ops-team-chat.mjs';

const settle=()=>new Promise(r=>setImmediate(r));
function messages(){
 const ids=[],received=new Set(),user={id:'u'};let fault=null;
 const t=createCoachingRemoteTransport({sessionId:'s',queue:{ownerId:'u',listPending:async()=>[]},
  client:{auth:{getSession:async()=>({data:{session:{user}}})}},request:async(_,init)=>{
   const body=JSON.parse(init.body);
   if(body.type){
    ids.push(body.commandId);received.add(body.commandId);
    if(fault==='lost'){fault=null;throw Error('offline');}
    if(fault==='invalid'){fault=null;return Response.json({projection:{id:'s',version:2,phase:'LAYING'}});}
   }
   return Response.json({projection:{id:'s',version:1+received.size,phase:'LAYING'},acknowledgedVersion:1+received.size});
  }});
 return {send:(text='Départ')=>t.sendCommand('send-message',{text}),ids,received,fail:reason=>fault=reason};
}
for(const reason of ['lost','invalid'])test('Coaching keeps the command identity after '+reason+' acknowledgement',async()=>{
 const x=messages();x.fail(reason);await assert.rejects(x.send());
 await x.send();assert.equal(x.ids[0],x.ids[1]);assert.equal(x.received.size,1);
 await x.send();assert.equal(x.received.size,2);
});
test('A double submission is one request, a different draft has its own identity',async()=>{
 const x=messages();await Promise.all([x.send(),x.send()]);assert.equal(x.ids.length,1);
 x.fail('lost');await assert.rejects(x.send('A'));await x.send('B');assert.notEqual(x.ids.at(-2),x.ids.at(-1));
});

function element(){
 const events={};
 return {events,children:[],dataset:{},isConnected:true,classList:{add(){}},insertAdjacentHTML(){},setAttribute(){},addEventListener(k,f){events[k]=f;},
 removeEventListener(k){delete events[k];},append(...nodes){this.children.push(...nodes);},replaceChildren(...nodes){this.children=nodes;},
 querySelector(){return null;},remove(){this.removed=true;},play:async()=>{}};
}
async function video(t,{camera=false,coach=false}={}){
 const slot=element(),rooms=[],requests=[],timers=new Map();
 Object.assign(slot.dataset,{videoSession:'s',videoType:'coaching',coachingVideo:camera?'camera':'viewer',videoSurface:coach?'coach':'session'});
 const prior=globalThis.document;
 const doc={createElement:element,querySelector:()=>slot,visibilityState:'visible'};
 globalThis.document=doc;
 t.mock.method(globalThis,'setInterval',(fn,ms)=>{timers.set(ms,fn);return ms;});
 t.mock.method(globalThis,'clearInterval',ms=>timers.delete(ms));
 t.after(()=>{syncCoachingVideo(doc);if(prior===undefined)delete globalThis.document;else globalThis.document=prior;});
 let deny=false,release,delay=false;
 const RoomEvent={TrackSubscribed:'sub',TrackUnsubscribed:'unsub',Disconnected:'disconnected',Reconnecting:'retry',Reconnected:'back',SignalReconnecting:'signal'};
 class Room{
  constructor(){rooms.push(this);this.events={};this.localParticipant={setCameraEnabled:async()=>({track:track()})};}
  on(name,cb){this.events[name]=cb;}
  async connect(){if(delay)await new Promise(r=>release=r);}
  async disconnect(){this.closed=true;}
 }
 const requestVideo=async(action,{kind})=>{
  requests.push([action,kind]);
  if(deny)return Response.json({},{status:403});
  if(coach&&action==='join'&&kind==='camera')return Response.json({},{status:409});
  return Response.json({url:'wss://test.invalid',token:'fake',canPublish:coach,broadcasting:false});
 };
 const track=()=>{const el=element();return {el,kind:'video',attach:()=>el,detach:()=>{el.detached=true;},stop(){this.stopped=true;}};};
 syncCoachingVideo(doc,{ownerId:'user',requestVideo,loadSdk:async()=>({Room,RoomEvent})});await settle();
 return {slot,rooms,requests,timers,track,deny:()=>deny=true,delay:()=>delay=true,release:()=>release(),
 click:async()=>{slot.children[0].events.click();await settle();}};
}
test('An obsolete room and an older track cannot replace the new video',async t=>{
 const x=await video(t);await x.click();const a=x.rooms[0];await x.click();await x.click();
 const b=x.rooms[1],old=x.track(),fresh=x.track(),late=x.track();
 b.events.sub(old);b.events.sub(fresh);b.events.unsub(old);a.events.sub(late);
 assert.ok(x.slot.children.includes(fresh.el));assert.equal(old.el.detached,true);assert.ok(!late.el.removed);
});
test('Disconnect during connection cannot leave a phantom room or timer',async t=>{
 const x=await video(t);x.delay();await x.click();const room=x.rooms[0];
 room.events.disconnected(1);x.release();await settle();
 assert.equal(room.closed,true);assert.equal(x.timers.has(20000),false);
});
test('Reconnection revalidates access and closes a revoked viewer without another join',async t=>{
 const x=await video(t);await x.click();const room=x.rooms[0],tr=x.track();
 room.events.sub(tr);room.events.retry();x.deny();room.events.back();await settle();
 assert.equal(room.closed,true);assert.equal(tr.el.detached,true);
 assert.equal(x.requests.filter(([op])=>op==='join').length,1);
});
test('A coach can still watch when another camera wins the race',async t=>{
 const x=await video(t,{camera:true,coach:true});await x.click();
 assert.deepEqual(x.requests.filter(([op])=>op==='join'),[['join','camera'],['join','viewer']]);
 assert.equal(x.rooms.length,1);
});
test('A successful network transition keeps the same room and the same camera',async t=>{
 const x=await video(t,{camera:true});await x.click();const room=x.rooms[0];
 room.events.signal();room.events.retry();room.events.back();await settle();
 assert.equal(x.rooms.length,1);assert.equal(x.requests.filter(([op])=>op==='join').length,1);
 assert.ok(!room.closed);assert.ok(x.timers.has(20000));
 await x.click();assert.equal(room.closed,true);assert.equal(x.timers.has(20000),false);
 const before=x.requests.length;room.events.back();await settle();assert.equal(x.requests.length,before);
});
test('Disconnect while connecting never turns the camera on after returning',async t=>{
 const x=await video(t,{camera:true});x.delay();await x.click();
 const room=x.rooms[0];let starts=0;room.localParticipant.setCameraEnabled=async()=>{starts++;};
 room.events.disconnected();x.release();await settle();
 assert.equal(starts,0);assert.equal(room.closed,true);
});
test('Two independent viewers stay attached when one leaves',async t=>{
 const old=globalThis.document;globalThis.document={createElement:element};
 t.after(()=>{if(old===undefined)delete globalThis.document;else globalThis.document=old;});
 const viewers=await Promise.all(['one','two'].map(async name=>{
  const mod=await import('../src/coaching-video-pilot.mjs?viewer='+name);
  const slot=element(),events={};let closed=false;
  Object.assign(slot.dataset,{videoSession:'s',videoType:'ops',coachingVideo:'viewer'});
  const doc={querySelector:()=>slot};
  const leave=()=>mod.syncCoachingVideo(doc);t.after(leave);
  class Room{on(k,fn){events[k]=fn;}async connect(){}async disconnect(){closed=true;}}
  mod.syncCoachingVideo(doc,{ownerId:name,requestVideo:async()=>Response.json({url:'wss://test.invalid',token:'fake'}),
   loadSdk:async()=>({Room,RoomEvent:{TrackSubscribed:'sub',TrackUnsubscribed:'unsub',Disconnected:'disconnected',Reconnecting:'retry',Reconnected:'back'}})});
  await settle();slot.children[0].events.click();await settle();
  const media=element();events.sub({kind:'video',attach:()=>media});
  return {leave,playing:()=>!closed&&slot.children.includes(media)&&!media.removed};
 }));
 assert.ok(viewers.every(v=>v.playing()));viewers[0].leave();
 assert.ok(!viewers[0].playing());assert.ok(viewers[1].playing());
});

async function opsChat(t){
 const dialog=element(),window=element(),document=element(),calls=[];
 const content=element(),close=element(),feedback=element();
 dialog.querySelector=s=>s.includes('content')?content:s.includes('close')?close:feedback;
 document.createElement=()=>dialog;document.body=element();document.visibilityState='visible';
 window.navigator={onLine:true};window.setInterval=fn=>{window.poll=fn;return 0;};window.clearInterval=()=>{};
 let fail=null;
 const api=mountOpsTeamChat({id:'s',document,window,call:async b=>{
  calls.push(b);
  if(fail==='offline')throw Error('offline');
  if(fail==='malformed')return {};
  if(fail==='revoked')throw Object.assign(Error('revoked'),{status:403});
  return {messages:[],canSend:true};
 }});
 t.after(()=>api.dispose());await settle();
 const field={value:'Test',isConnected:true};
 const submit=()=>dialog.events.submit({preventDefault(){},target:{matches:()=>true,elements:{text:field}}});
 return {calls,window,field,submit,fail:value=>fail=value,api};
}
for(const failure of ['offline','malformed'])test('OPS keeps draft and message ID on '+failure+' reply',async t=>{
 const x=await opsChat(t);x.fail(failure);x.submit();x.submit();await settle();
 assert.equal(x.field.value,'Test');assert.equal(x.calls.length,2);
 x.fail(null);x.submit();await settle();assert.equal(x.field.value,'');
 assert.equal(x.calls[1].messageId,x.calls[2].messageId);
});
test('OPS refreshes on network return, respects revoked access and cleans up listeners',async t=>{
 const x=await opsChat(t);x.window.navigator.onLine=false;x.window.poll();await settle();assert.equal(x.calls.length,1);
 x.window.navigator.onLine=true;x.fail('revoked');x.window.events.online();await settle();
 x.submit();await settle();assert.equal(x.calls.length,2);
 x.api.dispose();assert.equal(x.window.events.online,undefined);
});
