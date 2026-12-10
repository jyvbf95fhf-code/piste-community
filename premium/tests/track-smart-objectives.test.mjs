import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {generateSmartTracks} from '../src/track-smart-engine.mjs';
import {createSmartTrackController} from '../src/track-smart-controller.mjs';
import {createSmartTrackService} from '../src/track-smart-service.mjs';
import {forestPolygons} from '../src/track-smart-areas.mjs';

const commune={code:'68204',name:'Meyenheim',center:[7,48]};
const context=()=>({ownerId:'tester',key:'track',access:{entitlement_valid:true,entitlement:'premium'}});
const node=(id,lon,lat)=>({type:'node',id,lon,lat});
const way=(id,nodes,highway,surface)=>({type:'way',id,nodes,tags:{highway,surface}});
const rectangle=(west,south,east,north)=>[[west,south],[east,south],[east,north],[west,north],[west,south]];
const data={
 elements:[
  node(1,7,48),node(2,7.004,48),node(3,7.012,48),node(4,7.004,48.004),node(5,7.014,48.004),
  node(6,7.004,47.996),node(7,7.014,47.996),node(8,7.015,48.004),node(9,7.03,48.004),
  way(11,[1,2],'residential','asphalt'),way(12,[2,3],'residential','asphalt'),
  way(13,[2,4],'track','gravel'),way(14,[4,5],'track','grass'),
  way(15,[2,6],'path','ground'),way(16,[6,7],'path','ground'),way(17,[5,8,9],'track','earth')
 ],
 forests:[[rectangle(7.003,48.0001,7.0145,48.0045)]]
};
const options={commune,length:'medium',distanceKm:1,terrain:'any',transitions:'any'};

test('suggestions ignore stale responses and selecting Meyenheim never generates a route',async()=>{
 const pending=new Map();
 let networkCalls=0,notify;
 const controller=createSmartTrackController({getContext:context,suggestionDelay:0,service:{
  searchCommunes:(q)=>new Promise(resolve=>{pending.set(q,resolve);notify?.();}),
  loadNetwork:async()=>{networkCalls++;return data;}
 }});
 const wait=()=>new Promise(resolve=>{notify=resolve;});
 controller.suggest('Mey');await wait();
 controller.suggest('Meyen');await wait();
 pending.get('Meyen')([commune]);await Promise.resolve();
 pending.get('Mey')([{...commune,code:'68205',name:'Autre commune'}]);await Promise.resolve();
 assert.deepEqual(controller.view().communes,[commune]);
 controller.chooseCommune(commune.code);
 assert.equal(controller.view().query,'Meyenheim');
 assert.equal(networkCalls,0);
 await controller.generate();
 assert.equal(networkCalls,1);
});

test('the commune service ranks a matching prefix before looser matches',async()=>{
 const service=createSmartTrackService({fetch:async url=>{
  assert.equal(new URL(url).searchParams.get('nom'),'Meyen');
  return new Response(JSON.stringify(['Autre commune','Meyenheim'].map(nom=>({code:commune.code,nom,centre:{coordinates:commune.center}}))));
 }});
 assert.equal((await service.searchCommunes('Meyen…'))[0].name,'Meyenheim');
});

test('objective rankings use junction angles, known transitions, rural paths and wooded areas',()=>{
 const first=objective=>generateSmartTracks(data,{...options,objective})[0];
 assert.ok(first('angles').geometry.corners.some(({coordinate})=>coordinate[0]===7.004&&coordinate[1]===48));
 assert.ok(first('surfaces').transitions>=2);
 assert.equal(first('country').countryRatio,1);
 assert.ok(first('forest').forestRatio>.5);
 const urban=generateSmartTracks(data,{...options,objective:'urban',boundary:[[rectangle(6.999,47.999,7.013,48.001)]]});
 assert.ok(urban.length);
 assert.ok(urban.every(route=>route.urbanRatio===1&&route.coordinates.every(([x,y])=>x<=7.013&&y>=47.999&&y<=48.001)));
});

test('random proposals stay in the selected distance range, and nearby anchored starts can share a short lead-in',()=>{
 const range={short:[50,500],medium:[800,1200],long:[1201,3000]};
 for(const [length,[min,max]] of Object.entries(range)){
  const routes=generateSmartTracks(data,{...options,objective:'random',length},()=>0.4);
  assert.ok(routes.length&&routes.length<=3);
  assert.ok(routes.every(route=>route.distanceM>=min-1e-8&&route.distanceM<=max+1e-8));
 }
 const short=generateSmartTracks(data,{...options,objective:'random',startPoint:[7,48],length:'medium'},()=>.9);
 assert.ok(short.length>=2);
 assert.ok(short.every(route=>route.coordinates[0][0]===7));
});

test('wooded multipolygons retain their inner clearing when their outer ways are split',()=>{
 const geometry=coords=>coords.map(([lon,lat])=>({lon,lat}));
 const outer=rectangle(7,48,7.1,48.1),inner=rectangle(7.02,48.02,7.04,48.04);
 const mapped=forestPolygons([{type:'relation',tags:{landuse:'forest'},members:[
  {role:'outer',geometry:geometry(outer.slice(0,3))},{role:'outer',geometry:geometry(outer.slice(2))},{role:'inner',geometry:geometry(inner)}
 ]}]);
 assert.equal(mapped.length,1);
 assert.equal(mapped[0].length,2);
 assert.deepEqual(mapped[0][1],inner);
});

test('trail preference favors connected mapped paths at the requested distance in Epfig', async()=>{
 const network=JSON.parse(await readFile(new URL('./fixtures/epfig-smart-network.json',import.meta.url),'utf8'));
 const base={commune:{code:'67125',name:'Epfig',center:[7.4675,48.3485]},distanceKm:2,terrain:'mixed',
  transitions:'few',geometry:{maxTurns:30,minAngle:45},allowOverlap:true};
 const neutral=generateSmartTracks(network,base),preferred=generateSmartTracks(network,{...base,pathPreference:'prefer'});
 assert.equal(preferred.length,3);
 assert.ok(preferred.every(route=>Math.abs(route.distanceM-2000)<.01));
 assert.ok(preferred[0].countryRatio>neutral[0].countryRatio);
 assert.ok(preferred[0].continuousPathRatio>neutral[0].continuousPathRatio);
 assert.ok(preferred.every(route=>route.edges.slice(1).every((edge,i)=>route.edges[i].to===edge.from)));
});
