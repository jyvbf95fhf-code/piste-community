import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../src/app.mjs',import.meta.url),'utf8');

function fixture(){
  const start=source.indexOf('function handleOperationalClick(event)');
  const end=source.indexOf("document.addEventListener('click',async event=>",start);
  assert.ok(start>=0&&end>start);
  const calls=[];
  const context={mapGestures:{click:()=>false},exitActions:{submit:value=>calls.push(value)},
    trackSmart:{view:()=>({communes:[{code:'67001'}]}),chooseCommune:code=>calls.push(code)}};
  runInNewContext(source.slice(start,end),context);
  function dispatch(type,selector,dataset={}){
    const target={matches:s=>s===selector,closest:s=>s===selector?{dataset}:null};
    const event={target,preventDefault:()=>calls.push('prevent')};
    const handlers=[...source.matchAll(/if\((handle\w+)\(event\)\)return;/g)].map(m=>m[1]).filter(h=>h.endsWith(type));
    assert.ok(handlers.length);
    return handlers.find(name=>context[name](event));
  }
  return {dispatch,calls};
}
test('unrelated clicks and forms still reach the next listener',()=>{
 const {dispatch,calls}=fixture();
 assert.equal(dispatch('Click','[unrelated]'),undefined);
 assert.equal(dispatch('Form','[unrelated]'),undefined);
 assert.deepEqual(calls,[]);
});
test('a session exit is handled once after the map and OPS controls',()=>{
 const {dispatch,calls}=fixture();
 assert.equal(dispatch('Click','[data-session-exit]',{sessionExit:'home'}),'handleCoachingSessionClick');
 assert.deepEqual(calls,['home']);
});
test('the track commune form prevents navigation and selects its sole result once',()=>{
 const {dispatch,calls}=fixture();
 assert.equal(dispatch('Form','[data-smart-commune-form]'),'handleTrackForm');
 assert.deepEqual(calls,['prevent','67001']);
});
