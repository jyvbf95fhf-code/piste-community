import test from 'node:test';
import assert from 'node:assert/strict';
import {mountSessionUnlockGestures} from '../src/session-unlock-gestures.mjs';
import {mountTrackMapGestures} from '../src/track-map-gestures.mjs';
import {createTrackDraft, addTrackPoint} from '../src/track-editor.mjs';

function environment() {
  const document = new EventTarget(), window = new EventTarget();
  const feedback = {}, copy = {};
  document.querySelector = () => feedback;
  let time = 1000;
  const timers = new Map();
  function schedule(fn, delay) {
    timers.set(fn, time + delay);
    return fn;
  }
  function advance(ms) {
    const end = time + ms;
    while (timers.size) {
      const [fn, at] = [...timers].sort((a,b) => a[1]-b[1])[0];
      if (at > end) break;
      timers.delete(fn);
      time = at;
      fn();
    }
    time = end;
  }
  const control = {
    isConnected:true,dataset:{operationalMissionId:'m'}, classList:{add(){},remove(){}},
    removeAttribute(){delete this.dataset.holdActive;}, closest:()=>control, querySelector:()=>copy
  };
  const svg = {getBoundingClientRect:()=>({left:0,top:0,width:360,height:300}),
    setPointerCapture(){},releasePointerCapture(){}};
  const point = {
    dataset:{}, transform:'translate(10 10)', closest:()=>svg,
    getAttribute(){return this.transform;},setAttribute(_,v){this.transform=v;}
  };
  function send(type, selector, pointerId=1, x=10, y=10) {
    document.closest = key => key !== selector ? null :
      key === '[data-editor-point-id]' ? point : control;
    const event=Object.assign(new Event(type,{cancelable:true}),{pointerId,button:0,clientX:x,clientY:y});
    Object.defineProperty(event,'timeStamp',{value:time});document.dispatchEvent(event);
  }
  return {document,window,control,feedback,copy,schedule,advance,send,point,svg,
    cancelSchedule:fn=>timers.delete(fn),now:()=>time};
}

const search = '[data-search-unlock]', ops = '[data-operational-unlock]';
function hold() {
  const env = environment(), calls = [];
  const handlers = mountSessionUnlockGestures({...env,searchLocked:()=>true,
    unlockSearch:()=>calls.push('search'),unlockTerrain:id=>calls.push(id)});
  return {...env,...handlers,calls};
}

test('Short press never unlocks and gives the existing feedback',()=>{
  const s=hold();
  s.send('pointerdown',search);
  s.advance(1999);
  s.send('pointerup');
  s.advance(3000);
  assert.deepEqual(s.calls,[]);
  assert.match(s.feedback.textContent,/2 secondes/);
  assert.equal(s.control.dataset.holdActive,undefined);
});

test('Search unlocks once at 2 seconds, a different pointer cannot end the hold',()=>{
  const s=hold();
  s.send('pointerdown',search);
  s.advance(1999);
  s.send('pointerup',null,2);
  assert.deepEqual(s.calls,[]);
  s.advance(1);
  s.send('pointerup');
  assert.deepEqual(s.calls,['search']);
});

test('OPS keeps the original mission through release and separate confirmation',()=>{
  const s=hold();
  s.send('pointerdown',ops);
  s.advance(2000);
  assert.equal(s.copy.textContent,'Relâchez pour confirmer');
  assert.deepEqual(s.calls,[]);
  s.control.dataset.operationalMissionId='other';
  s.window.confirm=()=>true;
  s.send('pointerup');
  assert.deepEqual(s.calls,['m']);
});

for(const type of ['pointercancel','visibilitychange','blur','pagehide','reset','dispose']) {
  test(type+' interrupts unfinished holds for both roles',()=>{
    for(const selector of [search,ops]) {
      const s=hold();
      s.send('pointerdown',selector);
      s.advance(1700);
      if(type==='pointercancel') s.send(type);
      else if(type==='visibilitychange') {
        s.document.visibilityState='hidden';
        s.document.dispatchEvent(new Event(type));
      } else if(type==='reset'||type==='dispose') s[type]();
      else s.window.dispatchEvent(new Event(type));
      s.advance(3000);
      assert.deepEqual(s.calls,[]);
      assert.equal(s.control.dataset.holdActive,undefined);
    }
  });
}

test('A second finger cannot restart or take ownership of a hold',()=>{
  const s=hold();
  s.send('pointerdown',search);
  s.advance(1000);
  s.send('pointerdown',search,2);
  s.send('pointerup',null,1);
  s.advance(3000);
  assert.deepEqual(s.calls,[]);
});

function map(geographic=false) {
  const env=environment();
  const editor={draft:createTrackDraft({geographic}),nextPointKind:'via'};
  if(!geographic) {
    editor.draft=addTrackPoint(editor.draft,{x:10,y:10});
    env.point.dataset.editorPointId=editor.draft.points[0].id;
  }
  const calls=[];
  const gestures=mountTrackMapGestures({...env,getEditor:()=>editor,active:()=>!editor.away,
    change:(draft,patch)=>{Object.assign(editor,{draft},patch);calls.push('change');},
    update:patch=>{Object.assign(editor,patch);calls.push('update');},
    notify:message=>calls.push(message)});
  return {...env,...gestures,editor,calls};
}
const marker='[data-editor-point-id]';

test('Leaflet adds, moves and selects geographic points and preserves viewport',()=>{
  const {leaflet,editor}=map(true);
  leaflet.onAdd({x:7,y:48});
  const first=editor.selectedPointId;
  editor.nextPointKind='arrival';
  leaflet.onAdd({x:7.01,y:48.01});
  assert.equal(editor.draft.points[1].kind,'arrival');
  assert.equal(editor.nextPointKind,'via');
  leaflet.onMove(first,{x:7.02,y:48.02});
  leaflet.onSelect(first);
  assert.equal(editor.selectedPointId,first);
  assert.equal(editor.draft.points[0].x,7.02);
  assert.equal(editor.draft.points[0].y,48.02);
  leaflet.onView({zoom:14});
  assert.equal(editor.draft.mapView.zoom,14);
  leaflet.onTerrainDetailsChange(true);
  assert.equal(editor.terrainDetails,true);
});

test('Leaflet preview and callbacks after leaving the editor do not edit the draft',()=>{
  const {leaflet,editor,calls}=map(true);
  const draft=editor.draft;
  for(const away of [false,true]) {
    editor.away=away;
    editor.preview=away?null:{};
    leaflet.onAdd({x:7,y:48});
    leaflet.onMove('missing',{x:7,y:48});
    leaflet.onSelect('missing');
    leaflet.onView({zoom:15});
  }
  assert.equal(editor.draft,draft);
  assert.deepEqual(calls,[]);
});

test('SVG ignores another pointer and commits exactly one move',()=>{
  const s=map();
  s.send('pointerdown',marker);
  s.send('pointermove',null,1,45,65);
  s.send('pointermove',null,2,70,90);
  s.send('pointerup',null,2,70,90);
  assert.deepEqual(s.calls,[]);
  s.send('pointerup',null,1,45,65);
  assert.deepEqual(s.calls,['change']);
  assert.equal(s.editor.draft.points[0].x,45);
});

for (const type of ['lostpointercapture','pointercancel','draft-change']) {
  test('SVG restores the marker without writing after '+type,()=>{
    const s=map();
    s.send('pointerdown',marker);
    s.send('pointermove',null,1,30,40);
    if(type==='draft-change')s.editor.draft=structuredClone(s.editor.draft);
    else s.send(type);
    s.send('pointerup',null,1,30,40);
    assert.deepEqual(s.calls,[]);
    assert.equal(s.point.transform,'translate(10 10)');
  });
}

test('SVG tap selects without moving, suppresses the follow-up click, then permits adding',()=>{
  const s=map();
  s.send('pointerdown',marker);
  s.send('pointermove',null,1,13,10);
  s.send('pointerup',null,1,13,10);
  const event={target:{closest:key=>key==='[data-editor-map]'?s.svg:null},clientX:40,clientY:45};
  assert.equal(s.click(event),true);
  assert.deepEqual(s.calls,['update']);
  s.advance(501);
  s.click(event);
  assert.equal(s.editor.draft.points.length,2);
});
