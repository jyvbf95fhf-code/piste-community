import test from 'node:test';
import assert from 'node:assert/strict';
import {createOperationalMissionStore} from '../src/operational-missions.mjs';
import {operationalMissionView} from '../src/operational-views.mjs';
import {OperationalGpsScreen} from '../src/operational-gps-screen.mjs';
import {OperationalMap} from '../src/operational-map.mjs';
import {projectOpsGpsLive,sanitizeOpsLiveFrame} from '../src/ops-live-contract.mjs';
import {opsLiveProjection} from '../src/ops-live-remote.mjs';
import {ranges,drawAttempts,liveSegmentId,attemptSummary} from '../src/ops-departures.mjs';
import {gpsDistance} from '../src/coaching-gps-model.mjs';
function setup(){
 let now=Date.now();
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 const open=()=>createOperationalMissionStore({idFactory:()=> 'm',clock:()=>now,storage,ownerId:'u'});
 const store=open();
 store.createDraft({dog:{id:'d',name:'Dog'},handler:{id:'u',name:'Test'}});
 store.enableGps('m','u');store.startTracking('m');
 const get=()=>store.get('m');
 const fix=(m,lag=0)=>store.appendGpsPoint('m',{timestamp:now-lag,coords:{latitude:48+m/111195,longitude:7,accuracy:4}});
 const advance=ms=>now+=ms;
 return {store,open,advance,get,fix};
}
function two(){
 const x=setup(),{fix,store,advance}=x;
 fix(0);advance(5000);fix(30);store.pauseTracking('m');
 advance(60000);fix(0);store.newDeparture('m');fix(400,2000);
 advance(1000);fix(500);advance(5000);fix(520);return x;
}
test('Deux départs, sans retour ni ligne de liaison, distance et durée après rechargement',()=>{
 const {store,get,advance,open}=two();
 store.pauseTracking('m');advance(20000);store.stopTracking('m');
 const m=get(),p=m.gpsTrack;
 assert.deepEqual(p.segments.map(s=>s.length),[2,2]);
 assert.equal(p.distanceM,p.segments.reduce((sum,s)=>sum+gpsDistance(...s),0));
 assert.equal(Math.round(p.distanceM),50);assert.equal(m.trackingElapsedMs,11000);
 assert.deepEqual(ranges(p).map(x=>[Math.round(x.distance),x.elapsed]),[[30,5000],[20,6000]]);
 assert.deepEqual(open().get('m').gpsTrack,p);
 const html=OperationalMap(operationalMissionView(m));
 assert.match(html,/data-gps-speed=/);assert.match(html,/D2 · 20 m/);assert.match(html,/data-attempt-toggle="0"/);
});
test('Reprise ordinaire et perte GPS conservent la couleur',()=>{
 const {store,advance,fix,get}=two();store.pauseTracking('m');advance(3000);store.resumeTracking('m');
 advance(1000);fix(700);advance(21000);fix(800);
 const p=get().gpsTrack;assert.equal(p.segments.length,4);assert.equal(ranges(p).length,2);
 assert.equal(Math.round(p.distanceM),50);
 const lines=[],pins=[],L={polyline:(xy,opts)=>({addTo:()=>lines.push([xy,opts.color])}),divIcon:x=>x,marker:(xy,opts)=>({addTo:()=>pins.push(opts.title)})};
 drawAttempts({L},p,{},ranges(p),new Set());assert.equal(lines.length,2);
 assert.notEqual(lines[0][1],lines[1][1]);assert.deepEqual(pins,['Départ 1','Départ 2']);
 lines.length=0;drawAttempts({L},p,{},ranges(p),new Set([0]));assert.equal(lines.length,1);
});
test('Réservé au GPS en pause, sans départ vide ni doublon',()=>{
 const {store,fix,advance,get}=setup();
 assert.throws(()=>store.newDeparture('m'));fix(0);
 assert.doesNotMatch(OperationalGpsScreen(operationalMissionView(get())),/restart-track/);
 store.pauseTracking('m');
 assert.match(OperationalGpsScreen(operationalMissionView(get())),/Nouveau départ · D2/);
 advance(5000);store.newDeparture('m');store.pauseTracking('m');
 assert.throws(()=>store.newDeparture('m'));assert.equal(get().trackingState,'paused');
});
test('Live OPS : les séparations sont transmises sans les informations de bilan',()=>{
 const {get}=two(),m=get();
 const frame=sanitizeOpsLiveFrame(projectOpsGpsLive(m,{share_live:true}));
 const {segments,departures}=frame.gpsTrack;
 assert.deepEqual(departures,[{index:1}]);
 const points=segments.flatMap((s,i)=>s.map(p=>({...p,segmentId:liveSegmentId(i,departures),capturedAt:new Date(p.timestamp).toISOString()})));
 const view=opsLiveProjection({id:'s',points,distanceM:m.gpsTrack.distanceM});
 assert.deepEqual(view.gpsTrack.departures,departures);
 assert.equal(view.gpsTrack.segments.length,2);
});
test('Anciennes pistes et pauses normales sans changement',()=>{
 const {store,fix,get,advance}=setup();fix(0);store.pauseTracking('m');advance(5000);
 store.resumeTracking('m');advance(2000);fix(60);store.stopTracking('m');
 assert.equal(attemptSummary(get().gpsTrack),'');assert.equal(get().gpsTrack.distanceM,0);
});
test('Même origine, troisième départ et GPS tardif pendant le retour',()=>{
 const {store,get,advance,fix}=two();
 store.pauseTracking('m');advance(20000);store.newDeparture('m');advance(1000);fix(350,1500);fix(0);advance(2000);fix(-15);
 store.stopTracking('m');const p=get().gpsTrack;
 assert.equal(ranges(p).length,3);assert.equal(Math.round(p.distanceM),65);
 assert.equal(p.segments[0][0].latitude,p.segments[2][0].latitude);
});
test('Fin sans nouvelle position : aucune tentative vide',()=>{
 const {store,fix,advance,get}=setup();fix(0);advance(1000);store.pauseTracking('m');
 advance(5000);store.newDeparture('m');store.stopTracking('m');
 assert.equal(ranges(get().gpsTrack).length,0);
});
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
test('Commande réelle Nouveau départ : confirmation unique et contrôle du compte',()=>{
 const source=readFileSync(new URL('../src/app.mjs',import.meta.url),'utf8');
 const start=source.indexOf(' const operationalAction=event.target.closest(');
 const body=source.slice(start,source.indexOf(' const corridorToggle',start));
 const {store,get,advance,fix}=setup();fix(0);advance(2000);store.pauseTracking('m');advance(2000);
 let dialog;
 const context={event:{target:{closest:()=>({dataset:{operationalAction:'restart-track'},closest:()=>({dataset:{operationalMissionId:'m'}})})}},
  currentUser:{user_id:'u'},location:{pathname:'/operational/missions/m'},previousOperationalDraft:()=>null,
  operationalStore:store,operationalGpsContext:()=>({route:{missionId:'m'},mission:get(),user:{user_id:'u'}}),
  ConfirmationDialog:d=>dialog=d,render:()=>{},Toast:m=>{throw Error(m)}};
 const click=()=>runInNewContext('(()=>{'+body+'})()',context);
 click();assert.equal(get().trackingState,'paused');context.currentUser.user_id='other';dialog.onConfirm();
 assert.equal(get().trackingState,'paused');context.currentUser.user_id='u';click();dialog.onConfirm();dialog.onConfirm();
 assert.equal(get().trackingState,'active');assert.equal(get().gpsTrack.departures.length,1);
});
test('Barre OPS : nouveau départ en pause uniquement, repères dans Options terrain',()=>{
 const {store,get,advance,fix}=setup();
 const screen=()=>OperationalGpsScreen(operationalMissionView(get()),{running:true});
 const check=paused=>{
  const html=screen(),[hud,rest]=html.split('<div class="gps-actions">');
  const [actions,tools]=rest.split('<details class="gps-tools">');
  assert.doesNotMatch(hud,/restart-track/);
  assert.doesNotMatch(actions,/data-ops="events"/);
  assert.match(tools,/Options terrain<\/summary><div><button[^>]+data-ops="events">Repères/);
  assert.equal((html.match(/data-ops="events"/g)||[]).length,1);
  assert.equal(actions.includes('restart-track'),paused);
  if(paused)assert.match(actions,/data-operational-action="stop".*gps-action-restart-track.*<svg.*Nouveau départ/);
 };
 fix(0);check(false);advance(2000);store.pauseTracking('m');check(true);
 store.newDeparture('m');check(false);store.pauseTracking('m');
 assert.match(screen(),/data-operational-action="restart-track"[^>]+disabled/);
 assert.match(OperationalGpsScreen(operationalMissionView(get()),{},{eventsOpen:true}),/data-ops-event-form/);
});
