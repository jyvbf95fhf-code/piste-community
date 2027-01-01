import test from 'node:test';
import assert from 'node:assert/strict';
import {opsBellItems,opsMapInfo,createLiveCommune} from '../src/ops-observer-info.mjs';
import {drawRouteEndpointMarkers} from '../src/route-endpoint-markers.mjs';
import {LiveDetailScreen} from '../src/live-screen.mjs';
import {NotificationsScreen} from '../src/notifications-screen.mjs';

const point={latitude:48.12345,longitude:7.12345,timestamp:1000,accuracy:4};
const track={provenance:'device-geolocation',phase:'recording',segments:[[point],[point],[{...point,latitude:49}]],departures:[{index:2}]};
test('OPS · same session, pause, signal loss, finish and broadcast closure',()=>{
 const p={sessionType:'ops',sessionId:'a',gpsTrack:track,state:'Pause',lastPositionAt:1000,activity:{state:'disconnected'}};
 for(const wide of [true,false]){
  const pause=LiveDetailScreen(p,{wide});
  assert.match(pause,/ops-state-banner[^>]*>En pause/);
  assert.match(pause,/Départ D2/);
  assert.doesNotMatch(LiveDetailScreen({...p,state:'En cours'},{wide}),/ops-state-banner|Piste terminée/);
  assert.doesNotMatch(LiveDetailScreen({...p,ended:true},{wide}),/Piste terminée|data-live-commune/);
  const end=LiveDetailScreen({...p,ended:true,missionFinished:true},{wide});
  assert.match(end,/Piste terminée/);
  assert.match(end,/2 départs/);
  assert.match(end,/opsStop/);
  assert.doesNotMatch(end,/data-observer-conductor-marker/);
 }
 assert.doesNotMatch(opsMapInfo({...track,departures:[]},false),/Départ/);
 const markers=[];
 drawRouteEndpointMarkers({marker:(pos,opt)=>({addTo:()=>markers.push({pos,opt})}),divIcon:o=>o},[],{...track,opsStop:true,phase:'finished'});
 assert.deepEqual(markers.at(-1).pos,[49,point.longitude]);
 assert.equal(markers.at(-1).opt.title,'Arrêt de la piste');
});
test('OPS bell · only current authorized notices, unique and named',()=>{
 const sessions=['a','b','c','d'].map(id=>({id,generation:1,closed:id==='c'}));
 const notices=['a','a','b','c','d','x'].map(id=>({type:'live_session_started',session_type:'ops',id:id+':1:user',recipient_user_id:'user',session_id:id}));
 const items=opsBellItems({view:()=>({notifications:notices,sessions}),projection:id=>({handlerName:id==='a'?'Alex Test':'Sam Test',state:id==='a'?'Pause':'En cours',missionFinished:id==='d'})});
 assert.equal(items.length,2);
 const html=NotificationsScreen(items,2);
 assert.match(html,/Alex Test/);
 assert.match(html,/Sam Test/);
 assert.match(html,/En pause/);
 assert.doesNotMatch(html,/Date indisponible|Un membre/);
});
test('OPS commune · rounded last fix, no repeated lookup',async()=>{
 const key='49.000,7.123';
 assert.ok(opsMapInfo(track,true).includes(key));
 let calls=0;
 const mount=createLiveCommune(async url=>{calls++;assert.equal(new URL(url).searchParams.get('lon'),'7.123');return {ok:true,json:async()=>[{nom:'Village'}]};});
 const node={isConnected:true,closest:()=>({dataset:{liveViewSession:'a'}}),dataset:{liveCommune:key}};
 const root={querySelector:()=>node};
 await Promise.all([mount(root),mount(root)]);
 await mount(root);
 assert.equal(node.textContent,'Village');
 assert.equal(calls,1);
});
