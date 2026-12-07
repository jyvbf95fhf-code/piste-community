import {test} from 'node:test';import assert from 'node:assert/strict';
import {createOperationalMissionStore} from '../src/operational-missions.mjs';import {operationalMissionView} from '../src/operational-views.mjs';
import {operationalReplayView} from '../src/operational-views.mjs';import {OperationalReplayScreen} from '../src/operational-replay-screen.mjs';
const api=await import('../src/operational-gps-screen.mjs').catch(()=>({}));
test('OPS GPS screen keeps validated map controls, metrics and real field commands',()=>{assert.equal(typeof api.OperationalGpsScreen,'function');const now=Date.parse('2026-10-13T18:00:00Z'),store=createOperationalMissionStore({clock:()=>now,idFactory:()=> 'ops',ownerId:'u'}),m=store.createDraft({dog:{id:'d',name:'Ninja'},handler:{id:'h',name:'Conducteur'},time:{disappearanceAt:new Date(now-3600000).toISOString()}});store.enableGps(m.id,'u');let view=operationalMissionView(store.get(m.id));let h=api.OperationalGpsScreen(view,{running:true});assert.match(h,/data-operational-action="start"/);assert.match(h,/data-gps-kind="ops"/);assert.match(h,/data-gps-center/);assert.match(h,/data-gps-layer="aerial"/);assert.match(h,/data-gps-corridor-reference-at=/);assert.doesNotMatch(h,/Position GPS reçue|Informations GPS|CHRONO MOCK|data-operational-map-mode/);store.startTracking(m.id);view=operationalMissionView(store.get(m.id));h=api.OperationalGpsScreen(view,{running:true},{eventsOpen:true});for(const id of ['pause','stop'])assert.match(h,new RegExp('data-operational-action="'+id+'"'));assert.match(h,/data-gps="touch-lock"/);assert.match(h,/data-ops-event-form/);assert.match(h,/data-ops="events"/);});
test('OPS mission projections expose actual GPS metrics without converting points to drawing units',()=>{const now=Date.parse('2026-10-13T18:00:00Z'),store=createOperationalMissionStore({clock:()=>now,idFactory:()=> 'ops',ownerId:'u'}),m=store.createDraft({dog:{id:'d',name:'Ninja'},handler:{id:'h',name:'Conducteur'}});store.enableGps(m.id,'u');store.startTracking(m.id);store.appendGpsPoint(m.id,{timestamp:now,coords:{latitude:48.29,longitude:7.39,accuracy:5}});const v=operationalMissionView(store.get(m.id));assert.ok(v.gpsTrack);assert.equal(v.distance,0);assert.equal(v.gpsTrack.segments[0][0].latitude,48.29);assert.deepEqual(v.progress,[]);});
test('finalized GPS consultation shows actual trace without describing it as a mock',()=>{const now=Date.parse('2026-10-13T18:00:00Z'),store=createOperationalMissionStore({clock:()=>now,idFactory:()=> 'ops',ownerId:'u'}),m=store.createDraft({dog:{id:'d',name:'Ninja'},handler:{id:'h',name:'Conducteur'}});store.enableGps(m.id,'u');store.startTracking(m.id);store.appendGpsPoint(m.id,{timestamp:now,coords:{latitude:48.29,longitude:7.39,accuracy:5}});store.stopTracking(m.id);store.complete(m.id);const html=OperationalReplayScreen(operationalReplayView(store.get(m.id)));assert.match(html,/data-gps-map/);assert.match(html,/GPS RÉEL/);assert.doesNotMatch(html,/MOCK · AUCUN GPS RÉEL|progression mock|Journal terrain · simulation/);});

test('the OPS terrain map mounts local photos for the same mission as the camera',()=>{
 const now=Date.parse('2026-10-13T18:00:00Z');
 const store=createOperationalMissionStore({clock:()=>now,idFactory:()=> 'ops',ownerId:'u'});
 const mission=store.createDraft({dog:{id:'d',name:'Ninja'},handler:{id:'h',name:'Conducteur'}});
 store.enableGps(mission.id,'u');
 store.startTracking(mission.id);
 const view=operationalMissionView(store.get(mission.id));
 const html=api.OperationalGpsScreen(view,{running:true},{realMode:true,mediaPremium:true});
 assert.match(html,/class="gps-map-stage" data-field-map data-field-live data-field-session="ops" data-field-type="ops"/);
 assert.match(html,/data-field-capture[^>]*data-field-session="ops" data-field-type="ops"/);
 assert.doesNotMatch(api.OperationalGpsScreen(view,{running:true},{realMode:true,mediaPremium:false}),/data-field-live/);
});

test('guest sharing is inside the upper-right Mission menu on the GPS cockpit',()=>{
 const store=createOperationalMissionStore({ownerId:'owner',idFactory:()=> 'ops'});
 const {id}=store.createDraft({dog:{id:'d',name:'Bobby'},handler:{id:'owner',name:'Conducteur'}});
 store.enableGps(id,'owner');
 const render=ui=>api.OperationalGpsScreen(operationalMissionView(store.get(id)),{},ui);
 assert.doesNotMatch(render({}),/data-ops-cockpit-guest/);
 const preview=render({guestLinkAvailable:true});
 assert.match(preview,/<details[^>]+data-ops-cockpit-menu><summary>Mission ▾<\/summary><div class="session-exit-options"><div[^>]+data-ops-cockpit-guest/);
 assert.equal((preview.match(/data-ops-cockpit-guest/g)||[]).length,1);
 store.startTracking(id);
 assert.match(render({guestLinkAvailable:true}),/data-ops-cockpit-guest/);
});
