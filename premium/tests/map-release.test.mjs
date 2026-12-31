import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {vector} from '../src/creator-atlas.mjs';
import {mountArchiveMaps,destroyArchiveMaps} from '../src/archive-thumbnails.mjs';

test('queued archive callbacks never touch a new observer after navigation',()=>{
 let late,unobserved=0;
 const document={querySelectorAll:()=>[]};
 class Observer{constructor(fn){late=fn}disconnect(){}unobserve(){unobserved++}}
 mountArchiveMaps({document,IntersectionObserver:Observer});
 const first=late;
 mountArchiveMaps({document,IntersectionObserver:Observer});
 first([{isIntersecting:true,target:{}}]);
 assert.equal(unobserved,0);
 destroyArchiveMaps();
 late([{isIntersecting:true,target:{}}]);
});

test('vector layer releases timeout and GL listeners on removal, idle or failure',async t=>{
 const tasks=new Set();
 const original=globalThis.document;
 t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document});
 globalThis.document={createElement:()=>({}),head:{append:el=>el.onload?.()}};
 t.mock.method(globalThis,'fetch',async()=>({ok:true,json:async()=>({layers:[]})}));
 t.mock.method(globalThis,'setTimeout',fn=>{tasks.add(fn);return fn});
 t.mock.method(globalThis,'clearTimeout',fn=>tasks.delete(fn));
 for(const event of ['remove','idle','timeout']){
  const gl=new EventEmitter(),layer=new EventEmitter();
  gl.getContainer=()=>({style:{}});
  layer.addTo=()=>{};layer.getMaplibreMap=()=>gl;
  const row={L:{maplibreGL:()=>layer},map:{removeLayer:l=>l.emit('remove')}};
  let ready=0,failed=0;
  await vector(row,()=>true,()=>ready++,()=>failed++);
  assert.equal(tasks.size,1);
  const late=[...tasks][0];
  if(event==='timeout')late();
  if(event==='idle')gl.emit('idle');
  if(event!=='timeout')row.map.removeLayer(layer);
  late();
  assert.equal(tasks.size,0);assert.equal(gl.listenerCount('error')+gl.listenerCount('idle'),0);
  assert.equal(row.vector,null);assert.equal(ready,Number(event==='idle'));assert.equal(failed,Number(event==='timeout'));
 }
});
