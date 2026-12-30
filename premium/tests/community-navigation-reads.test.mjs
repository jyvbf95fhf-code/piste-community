import test from 'node:test';
import assert from 'node:assert/strict';
import {createCommunityFriendships} from '../src/community-friendships.mjs';

function fixture(){
 const ownerId=crypto.randomUUID(),peer=crypto.randomUUID(),calls=[];
 let owner=ownerId,fail=false,invite=false;
 const instance=createCommunityFriendships({ownerId,getOwnerId:()=>owner,
  baseStore:{getState:()=>({viewerId:ownerId,contacts:[]})},
  call:async({operation})=>{
   calls.push(operation);
   if(fail){fail=false;throw Error('offline');}
   return {version:1,ownerId,relations:[],contacts:[],sent:[],
    received:invite?[{id:'one',fromUserId:peer,toUserId:ownerId,name:'Test',status:'pending'}]:[]};
  }});
 return {instance,calls,go:navigation=>instance.refresh({navigation}),
  fail:()=>{fail=true;},invite:()=>{invite=true;},switchOff:()=>{owner=null;},restore:()=>{owner=ownerId;}};
}
test('12 page entries per minute plus four regular friendship checks',async t=>{
 t.mock.timers.enable({apis:['Date'],now:100000});
 const x=fixture();
 for(let i=0;i<60;i++){
  if(i%15===0)await x.instance.refresh();
  if(i%5===1)await x.go(['/','/statistics','/dogs','/tracks'][Math.floor(i/5)%4]);
  t.mock.timers.tick(1000);
 }
 assert.equal(x.calls.length,4);
});
test('navigation cache expires after 15 seconds and direct refresh still delivers invitations',async t=>{
 t.mock.timers.enable({apis:['Date'],now:100000});
 const x=fixture();await x.go('/');t.mock.timers.tick(14999);await x.go('/dogs');
 assert.equal(x.calls.length,1);t.mock.timers.tick(1);await x.go('/tracks');
 assert.equal(x.calls.length,2);
 x.invite();await x.instance.refresh();assert.equal(x.calls.length,3);
 assert.equal(x.instance.store.getState().contactRequests.length,1);
});
test('sensitive routes refresh rights, passive session and profile lists share the short cache',async()=>{
 const x=fixture();await x.go('/');
 for(const route of ['/community','/community/profile/one','/notifications','/live','/operational','/coaching']){const before=x.calls.length;await x.go(route);assert.equal(x.calls.length,before+1,route);}
 for(const route of ['/sessions','/profile']){await x.go(route);assert.equal(x.calls.length,7,route);}
});
test('failed or inactive account cannot reuse a recent snapshot',async()=>{
 const x=fixture();await x.go('/');x.fail();await assert.rejects(x.instance.refresh());
 await x.go('/dogs');assert.equal(x.calls.length,3);
 x.switchOff();await x.go('/statistics');assert.equal(x.instance.status().ready,false);
 x.restore();await x.go('/');assert.equal(x.calls.length,4);
 x.instance.dispose();await x.go('/');assert.equal(x.calls.length,4);
});
