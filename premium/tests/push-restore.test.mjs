import test from 'node:test';
import assert from 'node:assert/strict';
import {configureWebPush,refreshPushDevice,reconcileWebPushOwner,hasWebPushSubscription} from '../src/web-push-client.mjs';
function phone(){
 const data=new Map(),storage={getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 let sub=null,i=0;
 const calls=[],device={ownerId:'gmail',getOwnerId:()=>device.ownerId,storage,Notification:{permission:'default',requestPermission(){calls.push('permission');return this.permission='granted'}},call:async({operation})=>{calls.push(operation);return {publicKey:'AQID'}}};
 const reg={pushManager:{getSubscription:async()=>sub,subscribe:async()=>sub={endpoint:'test-'+ ++i,toJSON(){return {endpoint:this.endpoint}},unsubscribe:async()=>{sub=null;return true}}},showNotification:async()=>calls.push('local')};
 device.navigator={serviceWorker:{ready:Promise.resolve(reg),getRegistration:async()=>reg}};
 return {device,calls,reg};
}
test('No automatic permission request. Account switch and reconnect respect consent',async()=>{
 const {device:d,calls}=phone();
 await refreshPushDevice(d,true);assert.deepEqual(calls,[]);
 await configureWebPush({...d,enable:true});assert(await hasWebPushSubscription('gmail',d));
 d.ownerId='icloud';await refreshPushDevice(d);assert(!await hasWebPushSubscription('gmail',d));assert(!await hasWebPushSubscription('icloud',d));
 d.ownerId='gmail';await refreshPushDevice(d);assert(await hasWebPushSubscription('gmail',d));assert.equal(calls.filter(x=>x==='permission').length,1);
 await configureWebPush({...d,enable:true,test:true});assert.deepEqual(calls.slice(-2),['push-subscribe','local']);
 await configureWebPush({...d,enable:false});await refreshPushDevice(d,true);assert(!await hasWebPushSubscription('gmail',d));assert.equal(calls.at(-1),'push-unsubscribe');
});
test('Expired subscription restored, OS refusal preserved',async()=>{
 const {device:d,calls,reg}=phone();await configureWebPush({...d,enable:true});
 await (await reg.pushManager.getSubscription()).unsubscribe();await refreshPushDevice(d,true);assert(await hasWebPushSubscription('gmail',d));
 await reconcileWebPushOwner('__signed-out__',d);d.Notification.permission='denied';calls.length=0;await refreshPushDevice(d,true);assert.deepEqual(calls,['push-unsubscribe','push-unsubscribe']);
});
test('An old local record without an active subscription is not consent',async()=>{
 const {device:d,calls}=phone();d.Notification.permission='granted';d.storage.setItem('piste-v2-push-owner',JSON.stringify({ownerId:'gmail',endpoint:'old'}));await refreshPushDevice(d,true);assert.deepEqual(calls,['push-unsubscribe']);
});
test('Account change during registration cancels local subscription',async()=>{
 const {device:d,reg}=phone();const call=d.call;d.call=b=>{if(b.operation==='push-subscribe')d.ownerId='icloud';return call(b)};
 await assert.rejects(configureWebPush({...d,enable:true}),/compte/);assert.equal(await reg.pushManager.getSubscription(),null);
});
