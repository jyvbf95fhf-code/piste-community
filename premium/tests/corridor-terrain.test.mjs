import test from 'node:test';
import assert from 'node:assert/strict';
import {buildGpsCorridor} from '../src/coaching-corridor-model.mjs';
import {gpsDistance} from '../src/coaching-gps-model.mjs';
import {terrainProfile,terrainLength} from '../src/corridor-terrain.mjs';

const now=1760000000000;
const point=i=>({latitude:48+i/111195,longitude:7,accuracy:4,timestamp:now-3600000+i*1000});
const pose={segments:[Array.from({length:801},(_,i)=>point(i))]};
const west=(p)=>gpsDistance({latitude:p.lat,longitude:7},{latitude:p.lat,longitude:p.lon});
const zones=[{end:200,cover:'open'},{end:500,cover:'forest'},{end:800,cover:'urban'}];
const calc=(terrain,opts={})=>buildGpsCorridor({pose,now,allowed:true,terrain,
 weather:{observedAt:now,wind_direction_deg:90,wind_speed_kmh:10},...opts});
test('Simulation désactivée ou inconnue : contour inchangé',()=>{
 const original=calc().features[0];
 for(const cover of ['unknown','open'])assert.deepEqual(calc([{cover,end:800}]).features[0].outerBoundary,original.outerBoundary);
 assert.equal(calc(zones,{allowed:false}).state,'hidden');
});
test('Milieux successifs et raccords sans inversion du trajet',()=>{
 const f=calc(zones).features[0];
 for(const [i,d] of [[100,190],[350,133],[650,152]])assert.ok(Math.abs(west(f.centerline[i])-d)<.02);
 const shifts=f.geometry.terrainDriftM;
 assert.ok(shifts.every((v,i)=>!i||Math.abs(v-shifts[i-1])<.51));
 assert.equal(f.geometry.driftM,null);
 assert.equal(calc(zones,{weather:{observedAt:now,wind_speed_kmh:0,wind_direction_deg:90}}).features[0].geometry.terrainDriftM[350],0);
});
test('Distances cumulées sans relier les coupures GPS',()=>{
 const split={segments:[[point(0),point(100)],[point(600),point(700)]]};
 assert.ok(Math.abs(terrainLength(split)-200)<.01);
 const f=calc([{end:100,cover:'forest'},{end:200,cover:'open'}],{pose:split}).features;
 assert.equal(f.length,2);
 assert.deepEqual(f[1].centerline[1],calc(null,{pose:split}).features[1].centerline[1]);
});
test('Refus des bornes invalides et du relief impossible',()=>{
 for(const bad of [{end:0},{end:801},{end:NaN},{cover:'other'},{rise:205},{surface:'other'}])
  assert.throws(()=>terrainProfile([{end:200,cover:'mixed',...bad}],800));
 assert.throws(()=>terrainProfile(zones.slice().reverse(),800));
 assert.equal(terrainProfile([{end:200,cover:'urban',surface:'hard',rise:-10}],800)[0].grade,-5);
});

import {createGpsCorridorController} from '../src/coaching-corridor-controller.mjs';
function fixture(attributes={}){
 const fields=new Map(),status={};
 const field=key=>{
  if(!fields.has(key))fields.set(key,{value:'',validity:{valid:true},replaceChildren(...nodes){this.nodes=nodes;}});
  return fields.get(key);
 };
 const host={ownerDocument:{createElement:()=>({querySelector:field,remove(){host.panel=null;}})},append(p){this.panel=p;}};
 const root={dataset:{gpsKind:'pose',gpsSessionId:'one',gpsCorridorAllowed:'true',...attributes},
  querySelector:q=>q==='.gps-corridor-info'?host:q==='[data-corridor-status]'?status:null};
 const plots=[];
 const L={layerGroup:()=>({addTo(){return this;},clearLayers(){plots.length=0;}}),polygon:coords=>({addTo(){plots.push(coords);}})};
 const writes=[];
 const controller=createGpsCorridorController({root,map:{},L,storage:{setItem:(k,v)=>writes.push(v)},getSource:()=>pose,
  automaticAuthorized:true,schedule:()=>0,cancel:()=>{},clock:()=>now,
  weatherService:{get:async()=>({source:'Open-Meteo',observedAt:now,wind_direction_deg:90,wind_speed_kmh:10})}});
 return {controller,field,host,status,plots,writes};
}
test('Panneau local : ajout, comparaison, retrait et absence de persistance',async()=>{
 const {controller,field,host,status,plots,writes}=fixture();
 await controller.update();
 assert.equal(host.panel.hidden,false);
 const original=structuredClone(plots);
 field('select[name=terrainCover]').value='forest';
 field('select[name=terrainSurface]').value='grass';
 Object.assign(field('[name=terrainEnd]'),{value:'400',valueAsNumber:400});
 Object.assign(field('[name=terrainRise]'),{value:'20',valueAsNumber:20});
 field('[data-add]').onclick();
 assert.match(field('ol').nodes[0].textContent,/Forêt · Herbe · 20 m \(5 %\)/);
 assert.match(status.textContent,/Simulation terrain/);
 assert.notDeepEqual(plots,original);
 field('select[name=terrainCover]').value='urban';
 field('[data-add]').onclick();
 assert.equal(field('ol').nodes.length,2);
 field('[data-compare]').onclick();
 assert.deepEqual(plots,original);
 field('[data-compare]').onclick();
 assert.notDeepEqual(plots,original);
 field('[data-undo]').onclick();
 field('[data-undo]').onclick();
 assert.deepEqual(plots,original);
 assert.equal(writes.length,0);
 controller.dispose();
 assert.equal(host.panel,null);
});
test('Simulation absente en OPS, accès invité et accès non autorisé',async()=>{
 for(const data of [{gpsKind:'ops'},{gpsCorridorBasis:'ops-recorded-path'},{gpsCorridorGuestSource:'reference'},{gpsCorridorAllowed:'false'}]){
  const {controller,host}=fixture(data);
  await controller.update();
  assert.equal(host.panel,undefined);
  controller.dispose();
 }
});
test('Relecture historique : simulation locale sans modification de la pose',async()=>{
 const snapshot=JSON.stringify({wind_direction_deg:90,wind_speed_kmh:10,observedAt:point(800).timestamp});
 const {controller,host,field,plots}=fixture({gpsCorridorReview:'true',gpsCorridorWeather:snapshot});
 const initial=structuredClone(pose);
 await controller.update();
 assert.equal(host.panel.hidden,false);
 const original=structuredClone(plots);
 field('select[name=terrainCover]').value='mixed';
 field('select[name=terrainSurface]').value='earth';
 field('[data-add]').onclick();
 assert.notDeepEqual(plots,original);
 assert.deepEqual(pose,initial);
 controller.dispose();
});
