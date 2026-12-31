import test from 'node:test';
import assert from 'node:assert/strict';
import {createScreenTimer} from '../src/screen-timer.mjs';
import {createCommunityFriendships} from '../src/community-friendships.mjs';

test('screen timers pause, resume once and release detached screens',()=>{
 let change,updates=0;
 const jobs=new Set(),doc={hidden:false,addEventListener(_,fn){change=fn;}};
 const timer=createScreenTimer(doc,{setInterval(fn){jobs.add(fn);return fn;},clearInterval(fn){jobs.delete(fn);}});
 const node={isConnected:true};
 timer.start(node,()=>updates++);
 assert.equal(updates,1);
 doc.hidden=true;change();assert.equal(jobs.size,0);
 timer.start(node,()=>updates++);assert.equal(updates,1);
 doc.hidden=false;change();change();assert.equal(updates,2);assert.equal(jobs.size,1);
 node.isConnected=false;for(const tick of jobs)tick();
 assert.equal(jobs.size,0);assert.equal(updates,2);
 timer.start({isConnected:true},()=>updates++);timer.stop();change();
 assert.equal(jobs.size,0);assert.equal(updates,3);
});

test('immediate contact polls share recent reads, explicit requests and retries stay fresh',async t=>{
 let now=1000,calls=0,fail=false;
 t.mock.method(Date,'now',()=>now);
 const ownerId='11111111-1111-4111-8111-111111111111';
 const svc=createCommunityFriendships({ownerId,baseStore:{getState:()=>({})},call:async()=>{
  calls++;if(fail)throw Error('offline');
  return {version:1,ownerId,contacts:[],received:[],sent:[],relations:[]};
 }});
 await svc.refresh({navigation:'/community'});
 await svc.refresh({periodic:true});assert.equal(calls,1);
 await svc.refresh();assert.equal(calls,2);
 now+=2000;await svc.refresh({periodic:true});assert.equal(calls,3);
 fail=true;await assert.rejects(svc.refresh(),/offline/);
 fail=false;await svc.refresh({periodic:true});assert.equal(calls,5);
 svc.dispose();await svc.refresh();assert.equal(calls,5);
});
