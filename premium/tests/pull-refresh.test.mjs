import test from 'node:test';
import assert from 'node:assert/strict';
import {finishedSession,pullButtons,checkSync,refreshPage,pullState,attachPullRefresh} from '../src/pull-refresh.mjs';
test('Actualisation limitée aux pages de consultation',()=>{
 for(const path of ['/','/live','/community','/sessions','/profile','/profile/account','/notifications','/community/post/123'])assert.ok(refreshPage(path));
 for(const path of ['/track-builder','/live/ops/123','/coaching/session','/operational/1','/new-session','/community/new'])assert.ok(!refreshPage(path));
 assert.equal(pullState(90,85),'cancel');assert.equal(pullState(0,-10),'cancel');
 assert.equal(pullState(0,83),'pull');assert.equal(pullState(3,84),'ready');
});
test('Relâcher déclenche une seule requête, jamais sur carte, brouillon ou page défilée',async()=>{
 const events={},hint={setAttribute(){},style:{setProperty(){}},dataset:{}};
 let dirty=false,calls=0,resolve;
 const win={location:{href:'/community',pathname:'/community'},scrollY:0,innerWidth:390,addEventListener(){},navigator:{onLine:true}};
 const doc={createElement:()=>hint,body:{append(){}},querySelector:()=>dirty,addEventListener:(k,fn)=>events[k]=fn,removeEventListener:k=>delete events[k]};
 attachPullRefresh({doc,win,enabled:()=>true,refresh:()=>{calls++;return new Promise(r=>resolve=r)}});
 function gesture(y,blocked=false){
  const target={closest:s=>s==='#app'||blocked};
  events.touchstart({target,touches:[{clientX:150,clientY:100}]});
  events.touchmove?.({touches:[{clientX:150,clientY:100+y}],cancelable:true,preventDefault(){}});
  return events.touchend({touches:[]});
 }
 await gesture(12);await gesture(105,true);dirty=true;await gesture(105);dirty=false;
 win.scrollY=25;await gesture(105);win.scrollY=0;assert.equal(calls,0);
 const running=gesture(105);await gesture(105);assert.equal(calls,1);resolve();await running;
 assert.equal(hint.dataset.state,'done');events.touchcancel();
 win.navigator.onLine=false;await gesture(105);assert.equal(calls,1);assert.equal(hint.dataset.state,'failed');events.touchcancel();
});

test('Le geste couvre les consultations et préserve les écrans de saisie',()=>{
 for(const page of ['/community/','/community/search','/profile/dogs','/profile/sync','/dogs/abc','/sessions/a%3Ab','/tracks/123','/operational','/admin','/jumolf','/scientific','/statistics','/community/contacts','/community/profile/me'])assert.ok(refreshPage(page),page);
 for(const page of ['/dogs/new','/dogs/a/edit','/tracks/%2F','/sessions/%','/sessions/a/replay','/sessions/a/debrief','/operational/missions/123','/operational/prepare','/jumolf/train','/admin/codes'])assert.equal(refreshPage(page),false,page);
 assert.equal(finishedSession({status:'Terminée'}),true);
 assert.equal(finishedSession({searchState:{phase:'ARCHIVED'}}),true);
 for(const item of [null,{status:'En cours'},{phase:'SEARCH_PAUSED'},{phase:'DEBRIEF',trackingState:'active'}])assert.equal(finishedSession(item),false);
 assert.equal(pullButtons('/live',true),true);
 assert.equal(pullButtons('/live/ops/abc',true),false);
 assert.equal(pullButtons('/sessions/123',true),false);
 assert.equal(pullButtons('/community',false),false);
});
test('Une synchronisation incomplète ne valide pas le geste',()=>{
 for(const state of ['error','offline','pending','conflict','syncing','deferred'])assert.throws(()=>checkSync({state}));
 assert.throws(()=>checkSync({state:'online',errors:['échec']}));
 assert.doesNotThrow(()=>checkSync({state:'online',errors:[]}));
});
