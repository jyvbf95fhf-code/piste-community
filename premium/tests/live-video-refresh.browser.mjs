import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';

const origin='http://piste.test';
const source=new URL('../src/',import.meta.url);
const mockSdk=`
  export const RoomEvent={TrackSubscribed:'track',TrackUnsubscribed:'removed',Disconnected:'disconnected'};
  export class Room {
    events=new Map();
    on(name,callback){this.events.set(name,callback);}
    async connect(){this.events.get('track')({kind:'video',attach:()=>document.createElement('video')});}
    async disconnect(){window.videoDisconnects=(window.videoDisconnects||0)+1;}
  }
`;
const tile='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0y8AAAAASUVORK5CYII=';
const browser=await chromium.launch({executablePath:process.env.PISTE_CHROMIUM_PATH,args:['--no-sandbox']});
try{
 const page=await browser.newPage();
 const coachCalls=[];
 await page.route('https://**',route=>route.fulfill({contentType:'image/png',body:Buffer.from(tile,'base64')}));
 await page.route(`${origin}/**`,async route=>{
  const {pathname}=new URL(route.request().url());
  if(pathname==='/')return route.fulfill({contentType:'text/html',body:'<link rel="stylesheet" href="/src/vendor/leaflet.css"><style>.gps-map{height:320px}</style><div id="app"></div>'});
  if(pathname==='/api/coaching-video'){
   const body=route.request().postDataJSON();
   if(body.sessionId?.startsWith('coach-watch-')){
    coachCalls.push([body.sessionId,body.action,body.kind,body.surface]);
    if(body.action==='check')return route.fulfill({json:{available:true,broadcasting:body.sessionId==='coach-watch-live',canPublish:true}});
    if(body.kind==='camera')return route.fulfill({status:409,json:{error:'Une caméra diffuse déjà dans cette séance.'}});
   }
   return route.fulfill({json:{available:true,url:'wss://test.invalid',token:'test'}});
  }
  if(pathname==='/src/vendor/livekit-client.mjs')return route.fulfill({contentType:'text/javascript',body:mockSdk});
  if(pathname==='/src/vendor/leaflet.js')return route.fulfill({contentType:'text/javascript',body:await readFile(new URL('vendor/leaflet.js',source),'utf8')});
  if(pathname==='/src/vendor/leaflet.css')return route.fulfill({contentType:'text/css',body:await readFile(new URL('vendor/leaflet.css',source),'utf8')});
  const module=pathname.match(/^\/src\/([\w-]+\.mjs)$/)?.[1];
  if(!module)return route.abort();
  return route.fulfill({contentType:'text/javascript',body:await readFile(new URL(module,source),'utf8')});
 });
 await page.goto(origin);
 await page.addScriptTag({url:'/src/vendor/leaflet.js'});
 await page.evaluate(async()=>{
  const {retainLiveScreen}=await import('/src/live-render.mjs');
  const {LiveDetailScreen}=await import('/src/live-screen.mjs');
  const {syncCoachingVideo}=await import('/src/coaching-video-pilot.mjs');
  const {mountGpsMaps,mountedGpsMap,selectGpsBaseLayer}=await import('/src/coaching-gps-screen.mjs');
  const root=document.querySelector('#app');
  const first={latitude:48.265,longitude:7.405,accuracy:5,space:'wgs84'};
  const second={...first,latitude:48.2655};
  const options={ownerId:'account-a',getAccessToken:async()=> 'test'};
  const markup=({session='mission-a',points=[first],state='En cours',distance=0}={})=>
   '<div><main>'+LiveDetailScreen({sessionType:'ops',sessionId:session,isOwner:false,state,
    gpsTrack:{provenance:'device-geolocation',segments:[points]},distance,dogName:'Test'})+'</main></div>';
  function render(html){
   if(!retainLiveScreen(root,html,options.ownerId))root.innerHTML=html;
   syncCoachingVideo(document,options);
   mountGpsMaps();
  }
  selectGpsBaseLayer('plan');
  render(markup());
  window.liveTest={root,markup,LiveDetailScreen,retainLiveScreen,options,second,first,render,mountedGpsMap};
 });
 await page.getByRole('button',{name:'Ouvrir la vidéo'}).click();
 await page.getByRole('button',{name:'Agrandir'}).click();
 const output=await page.evaluate(()=>{
  const {root,markup,retainLiveScreen,options,second,first,render,mountedGpsMap}=window.liveTest;
  const video=document.querySelector('.terrain-stream video');
  const dialog=document.querySelector('.terrain-stream');
  const mapElement=root.querySelector('[data-gps-map]');
  const row=mountedGpsMap(mapElement);
  const tiles=row.tiles;
  row.map.setView(row.map.getCenter(),15,{animate:false});
  const observer=new MutationObserver(()=>{});
  observer.observe(document.body,{childList:true,subtree:true});
  render(markup({points:[first,second],state:'Pause',distance:55}));
  const removedMedia=observer.takeRecords().some(record=>[...record.removedNodes].some(node=>
   node===video||node===mapElement||node.contains(video)||node.contains(mapElement)));
  observer.disconnect();
  const stable=video===document.querySelector('.terrain-stream video')&&dialog.classList.contains('stream-large')&&dialog===document.querySelector('.terrain-stream');
  const sameMap=root.querySelector('[data-gps-map]')===mapElement&&mountedGpsMap(mapElement)===row&&row.tiles===tiles&&row.map.getZoom()===15;
  const marker=root.querySelector('.gps-conductor-badge');
  const updated=row.position.latitude===second.latitude&&!!marker&&root.querySelector('.live-observer-status').textContent.includes('En pause')&&root.querySelector('.live-observer-metrics').textContent.includes('55 m');
  const switched=retainLiveScreen(root,markup({session:'mission-b'}),options.ownerId);
  const otherAccount=retainLiveScreen(root,markup(),'account-b');
  render(markup({state:'Fin de piste'}));
  const ended=root.querySelector('[data-live-ended]')!==null&&mountedGpsMap(mapElement)===undefined;
  render(markup({session:'mission-c'}));
  const mapOnly=root.querySelector('[data-gps-map]');
  render(markup({session:'mission-c',points:[first,second]}));
  const mapOnlyRow=mountedGpsMap(mapOnly);
  const stableWithoutVideo=root.querySelector('[data-gps-map]')===mapOnly&&mapOnlyRow.position.latitude===second.latitude;
  const followsPosition=Math.abs(mapOnlyRow.map.getCenter().lat-second.latitude)<0.0001;
  return {removedMedia,stable,sameMap,updated,switched,otherAccount,ended,stableWithoutVideo,followsPosition,disconnects:window.videoDisconnects};
 });
 assert.deepEqual(output,{removedMedia:false,stable:true,sameMap:true,updated:true,switched:false,otherAccount:false,ended:true,stableWithoutVideo:true,followsPosition:true,disconnects:1});
 const coaching=await page.evaluate(()=>{
  const {root,first,second,render,mountedGpsMap}=window.liveTest;
  const {LiveDetailScreen}=window.liveTest;
  const gps=points=>({provenance:'device-geolocation',segments:[points],distanceM:215,elapsedMs:64000});
  const markup=search=>'<div><main>'+LiveDetailScreen({id:'coach-1',sessionType:'coaching',mode:'normal',
    phase:search?'SEARCH_RUNNING':'LAYING',map:{gpsPose:gps([first]),...(search?{gpsSearch:gps([second])}:{})}},{wide:true})+'</main></div>';
  render(markup(false));
  const map=root.querySelector('[data-gps-map]'),row=mountedGpsMap(map);
  const startedAerial=row.base==='aerial';
  row.map.setView(row.map.getCenter(),15,{animate:false});
  render(markup(true));
  return {startedAerial,same:root.querySelector('[data-gps-map]')===map,zoom:row.map.getZoom(),
   marker:!!root.querySelector('.gps-conductor-badge'),metrics:root.querySelector('.live-observer-metrics').textContent};
 });
 assert.equal(coaching.startedAerial,true);
 assert.equal(coaching.same,true);
 assert.equal(coaching.zoom,15);
 assert.equal(coaching.marker,true);
 assert.match(coaching.metrics,/215 m/);
 for(const [suffix,control,joins] of [
  ['live','Ouvrir la vidéo · caméra en direct',[['join','viewer','session']]],
  ['race','Activer la caméra',[['join','camera',undefined],['join','viewer','session']]]
 ]){
  const sessionId='coach-watch-'+suffix;
  await page.evaluate(async id=>{
   const {coachingVideoSlot,syncCoachingVideo}=await import('/src/coaching-video-pilot.mjs');
   const {root,options}=window.liveTest;
   root.innerHTML=coachingVideoSlot(id,'viewer','coaching',id,'coach');
   syncCoachingVideo(document,options);
  },sessionId);
  await page.getByRole('button',{name:control,exact:true}).click();
  await page.getByText('Vidéo en direct',{exact:true}).waitFor();
  await page.locator('[data-video-surface=coach] video').waitFor();
  assert.deepEqual(coachCalls.filter(call=>call[0]===sessionId&&call[1]==='join').map(call=>call.slice(1)),joins);
 }
 console.log('Live video stays mounted, and the Coach can watch an existing stream or join as a viewer after a camera conflict.');
}finally{
 await browser.close();
}
