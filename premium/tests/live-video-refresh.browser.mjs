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

const browser=await chromium.launch({executablePath:process.env.PISTE_CHROMIUM_PATH,args:['--no-sandbox']});
try{
 const page=await browser.newPage();
 await page.route(`${origin}/**`,async route=>{
  const {pathname}=new URL(route.request().url());
  if(pathname==='/')return route.fulfill({contentType:'text/html',body:'<div id="app"></div>'});
  if(pathname==='/api/coaching-video')return route.fulfill({json:{available:true,url:'wss://test.invalid',token:'test'}});
  if(pathname==='/src/vendor/livekit-client.mjs')return route.fulfill({contentType:'text/javascript',body:mockSdk});
  const module=pathname.match(/^\/src\/([\w-]+\.mjs)$/)?.[1];
  if(!module)return route.abort();
  return route.fulfill({contentType:'text/javascript',body:await readFile(new URL(module,source),'utf8')});
 });
 await page.goto(origin);
 await page.evaluate(async()=>{
  const {coachingVideoSlot,retainLiveViewer,syncCoachingVideo}=await import('/src/coaching-video-pilot.mjs');
  const root=document.querySelector('#app');
  const markup=(label,session='mission-a')=>`<div><header>${label}</header><main><section><p>${label}</p>${session?coachingVideoSlot(session,'viewer','ops'):''}</section></main></div>`;
  const options={ownerId:'account-a',getAccessToken:async()=> 'test'};
  root.innerHTML=markup('Initial');
  syncCoachingVideo(document,options);
  window.videoTest={root,markup,retainLiveViewer,syncCoachingVideo,options};
 });
 await page.getByRole('button',{name:'Ouvrir la vidéo'}).click();
 await page.getByRole('button',{name:'Agrandir'}).click();
 const output=await page.evaluate(async()=>{
  const {root,markup,retainLiveViewer,syncCoachingVideo,options}=window.videoTest;
  const video=root.querySelector('video');
  const dialog=root.querySelector('dialog');
  const slot=video.closest('[data-coaching-video]');
  const observer=new MutationObserver(()=>{});
  observer.observe(root,{childList:true,subtree:true});
  const accepted=retainLiveViewer(root,markup('Actualisé'),options.ownerId);
  const removedVideo=observer.takeRecords().some(record=>[...record.removedNodes].some(node=>node===video||node.contains(video)));
  observer.disconnect();
  syncCoachingVideo(document,options);
  const stable=video===root.querySelector('video')&&slot.isConnected&&dialog.open&&dialog===root.querySelector('dialog');
  const updated=root.querySelector('header').textContent==='Actualisé'&&root.querySelector('main p').textContent==='Actualisé';
  const switched=retainLiveViewer(root,markup('Autre mission','mission-b'),options.ownerId);
  const otherAccount=retainLiveViewer(root,markup('Autre compte'),'account-b');
  const ended=retainLiveViewer(root,markup('Terminée',null),options.ownerId);
  root.innerHTML=markup('Terminée',null);
  syncCoachingVideo(document,options);
  return {accepted,removedVideo,stable,updated,switched,otherAccount,ended,disconnects:window.videoDisconnects};
 });
 assert.deepEqual(output,{accepted:true,removedVideo:false,stable:true,updated:true,switched:false,otherAccount:false,ended:false,disconnects:1});
 console.log('Live video stays mounted during refresh and disconnects when the Live ends.');
}finally{
 await browser.close();
}
