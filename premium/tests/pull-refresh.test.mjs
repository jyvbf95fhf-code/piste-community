import test from 'node:test';
import assert from 'node:assert/strict';
import {finishedSession,pullButtons,checkSync,refreshPage,pullState,attachPullRefresh} from '../src/pull-refresh.mjs';
test('Actualisation limitée aux pages de consultation',()=>{
 for(const path of ['/','/live','/community','/sessions','/profile','/profile/account','/profile/notifications','/notifications/preferences','/notifications','/community/post/123'])assert.ok(refreshPage(path));
 for(const path of ['/track-builder','/live/ops/123','/coaching/session','/operational/1','/new-session','/community/new'])assert.ok(!refreshPage(path));
 assert.equal(pullState(90,85),'cancel');assert.equal(pullState(0,-10),'cancel');
 assert.equal(pullState(0,54),'pull');assert.equal(pullState(3,55),'ready');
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

test('Notifications : progression, seuil à 55 px, léger recul et annulation',async()=>{
 const events={},css={},hint={setAttribute(){},style:{setProperty(k,v){css[k]=v}},dataset:{}};
 const path='/profile/notifications',calls=[];
 const win={location:{href:path,pathname:path},scrollY:2,innerWidth:390,addEventListener(){},navigator:{onLine:true}};
 const doc={createElement:()=>hint,body:{append(){}},querySelector:()=>false,addEventListener:(k,fn)=>events[k]=fn,removeEventListener:k=>delete events[k]};
 let enabled=true;
 attachPullRefresh({doc,win,enabled:()=>enabled,refresh:async p=>{calls.push(p)}});
 const start=()=>events.touchstart({target:{closest:s=>s==='#app'},touches:[{clientX:150,clientY:100}]});
 const move=(dy,dx=0)=>events.touchmove?.({touches:[{clientX:150+dx,clientY:100+dy}],cancelable:true,preventDefault(){}});
 const end=()=>events.touchend({touches:[],cancelable:true,preventDefault(){}});
 start();move(27.5,20);assert.equal(css['--pull-progress'],'180deg');assert.equal(hint.dataset.state,'pull');
 move(54);await end();assert.equal(calls.length,0);
 start();move(55,43);assert.equal(hint.dataset.state,'ready');move(50);await end();
 assert.deepEqual(calls,[path]);assert.equal(hint.dataset.state,'done');
 start();move(60);move(30);await end();
 start();move(65);enabled=false;await end();enabled=true;
 start();move(65);win.location.href='/live';await end();
 assert.equal(calls.length,1);events.touchcancel();
});

test('Geste en capture dès le départ, y compris pendant le rebond non annulable',async()=>{
 const events={},hint={setAttribute(){},style:{setProperty(){}},dataset:{}};
 const path='/community',calls=[];
 const win={location:{href:path,pathname:path},scrollY:-5,innerWidth:390,addEventListener(){},navigator:{onLine:true}};
 let visible=false;
 const doc={createElement:()=>hint,body:{append(){}},querySelector:()=>null,
  querySelectorAll:()=>[{getClientRects:()=>visible?[{}]:[],closest:()=>null}],
  addEventListener:(k,fn,opts)=>{assert.equal(opts.capture,true);events[k]=fn},
  removeEventListener:k=>delete events[k]};
 const sync=attachPullRefresh({doc,win,enabled:()=>true,refresh:async p=>{calls.push(p)}});
 const start=()=>events.touchstart({target:{closest:q=>q==='#app'},touches:[{clientX:150,clientY:100}]});
 const move=(dx,dy)=>events.touchmove({touches:[{clientX:150+dx,clientY:100+dy}],cancelable:false});
 assert.ok(events.touchmove);
 start();move(6,1);move(5,25);
 assert.equal(hint.hidden,false);assert.equal(hint.dataset.state,'pull');
 move(10,65);assert.equal(hint.dataset.state,'ready');
 await events.touchend({touches:[]});assert.deepEqual(calls,[path]);
 visible=true;start();move(0,65);await events.touchend({touches:[]});
 assert.equal(calls.length,1);
 win.location.pathname='/coaching/session';sync();assert.equal(events.touchmove,undefined);
 win.location.pathname='/profile/notifications';sync();assert.ok(events.touchmove);
});
