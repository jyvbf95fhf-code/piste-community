import test from 'node:test';
import assert from 'node:assert/strict';
import {createAppNavigation, resolveEntry} from '../src/app-navigation.mjs';
import {screenContent, screenTitle} from '../src/app-screen-router.mjs';
import {ConfirmationDialog} from '../src/components.mjs';

function setup(url = '/sessions') {
  const location = new URL(url,'https://piste.invalid');
  const window = Object.assign(new EventTarget(),{innerHeight:800});
  const calls = [], dialogs = [];
  const editor = {dirty:false,href:'/track-builder?copy=1'};
  const history = {};
  for (const key of ['pushState','replaceState']) history[key] = (_,__,href) => {
    calls.push([key,href]);
    location.href = new URL(href, location).href;
  };
  const document = {querySelector:()=>null,
    documentElement:{style:{setProperty:(name,value)=>calls.push([name,value])}}};
  const nav = createAppNavigation({
    window,location,document,history,getEditor:()=>editor,
    deactivate:()=>calls.push('deactivate'),discard:()=>calls.push('discard'),
    render:focus=>calls.push(['render',focus]),onPop:()=>calls.push('pop'),
    endLiveOnNavigation:href=>calls.push(['end',href]),
    confirmDialog:config=>dialogs.push(config)
  });
  const dispose = nav.mount();
  function click(path,patch={},download=false) {
    const link = Object.assign(new URL(path,location),{hasAttribute:()=>download});
    let prevented = false;
    const handled = nav.handleLink({button:0,target:{closest:()=>link},
      preventDefault(){prevented=true;},...patch});
    assert.equal(prevented,handled);
    return handled;
  }
  return {nav,calls,editor,history,location,window,document,click,dialogs,dispose};
}

test('Browser handles downloads, hashes, external pages and modified clicks',()=>{
  const s = setup();
  for (const path of ['https://outside.invalid/','mailto:test@example.invalid','#anchor','/demo.html']) {
    assert.equal(s.click(path),false);
  }
  for(const key of ['metaKey','ctrlKey','altKey','shiftKey','button']) assert.equal(s.click('/',{[key]:1}),false);
  assert.equal(s.click('/file',{},true),false);
  assert.deepEqual(s.calls,[]);
});

test('Internal clicks notify Live before history, same destination only renders',()=>{
  const s=setup();
  s.click('/live?a=1');
  s.click('/live?a=1');
  assert.deepEqual(s.calls,[['end','/live?a=1'],'deactivate',['pushState','/live?a=1'],['render',true],['render',true]]);
});

test('Dirty editor popstate restores the draft URL, then replaces it only after confirmation',()=>{
  const s=setup('/tracks?q=a');
  s.editor.dirty=true;
  s.window.dispatchEvent(new Event('popstate'));
  assert.deepEqual(s.calls,[['pushState',s.editor.href]]);
  s.dialogs[0].onConfirm();
  assert.deepEqual(s.calls.slice(1),['discard',['replaceState','/tracks?q=a'],['render',true]]);
});

test('Cancel and delayed close from the old dialog cannot release a newer confirmation',()=>{
  const s=setup('/track-builder?copy=1');
  s.editor.dirty=true;
  s.click('/');
  s.dialogs[0].onCancel();
  s.click('/sessions');
  s.dialogs[0].onDismiss();
  s.dialogs[0].onConfirm();
  s.click('/tracks');
  assert.equal(s.dialogs.length,2);
  assert.deepEqual(s.calls,[]);
  s.dialogs[1].onConfirm();
  assert.equal(s.location.pathname,'/sessions');
});

test('Native dialog close without a button allows a new exit request and keeps the draft', t=>{
  const original=globalThis.document;
  t.after(()=>{if(original===undefined)delete globalThis.document;else globalThis.document=original;});
  let dialog;
  globalThis.document={body:{append:node=>{dialog=node;}},createElement:()=>Object.assign(new EventTarget(),{
    querySelector:()=>({}),showModal(){},remove(){this.removed=true;}
  })};
  const s=setup('/track-builder');
  s.editor.dirty=true;
  s.click('/');
  ConfirmationDialog(s.dialogs[0]);
  dialog.dispatchEvent(new Event('close'));
  assert.equal(dialog.removed,true);
  s.click('/tracks');
  assert.equal(s.dialogs.length,2);
  assert.equal(s.editor.dirty,true);
  assert.deepEqual(s.calls,[]);
});

test('Back, resize and unload listeners are detached together',()=>{
  const s=setup();
  s.document.querySelector=selector=>selector==='.bottom-nav'?{getClientRects:()=>[]}:
    {getBoundingClientRect:()=>({top:739.5})};
  s.window.dispatchEvent(new Event('popstate'));
  s.window.dispatchEvent(new Event('resize'));
  assert.deepEqual(s.calls,['deactivate','pop',['render',true],['--nav-height','61px']]);
  s.editor.dirty=true;
  const unload=()=>s.window.dispatchEvent(Object.assign(new Event('beforeunload',{cancelable:true}),{}));
  const e=new Event('beforeunload',{cancelable:true});
  Object.defineProperty(e,'returnValue',{writable:true});
  assert.equal(s.window.dispatchEvent(e),false);
  s.dispose();
  assert.equal(unload(),true);
  s.window.dispatchEvent(new Event('popstate'));
  s.window.dispatchEvent(new Event('resize'));
  assert.equal(s.calls.length,4);
});

test('Legacy URLs, scientific query and anonymous routes keep their destinations',()=>{
  const s=setup('/research/?view=1#data');
  assert.equal(resolveEntry(s.location,s.history,()=>({authenticated:true})).route,'/scientific');
  assert.equal(s.location.href,'https://piste.invalid/scientific?view=1#data');
  s.location.pathname='/olfactory-twin';
  assert.equal(resolveEntry(s.location,s.history,()=>({})),null);
  assert.equal(s.location.pathname,'/jumolf');
  assert.equal(resolveEntry(s.location,s.history,()=>({})).route,'/auth');
  s.location.pathname='/auth/forgot';
  assert.equal(resolveEntry(s.location,s.history,()=>({})).route,'/auth/forgot');
});

test('Only selected renderers run, preserving remote coaching and operational terrain priority',()=>{
  const calls=[];
  const views=new Proxy({},{get:(_,key)=>(...args)=>{calls.push([key,...args]);return key;}});
  screenContent({route:'/new-session',remoteCoaching:true},views);
  screenContent({route:'/operational',operationalTerrain:true,operationalRoute:{}},views);
  screenContent({route:'/tracks/x',consultation:{type:'track-detail',id:'x'}},views);
  screenContent({route:'/sessions/y',consultation:{type:'session-replay',id:'y'}},views);
  assert.deepEqual(calls,[['remote'],['terrain'],['track','x'],['replay','y']]);
});

test('Titles read only the matching dynamic record and fall back when absent',()=>{
  const names={session:id=>id==='a'?'Séance A':null,track:()=>null,page:()=>null};
  assert.equal(screenTitle({route:'/sessions/a',consultation:{type:'session-debrief',id:'a'}},names),'Séance A');
  assert.equal(screenTitle({route:'/tracks/b',consultation:{type:'track-detail',id:'b'}},names),'Piste');
  assert.equal(screenTitle({route:'/unknown'},names),'Page introuvable');
});
