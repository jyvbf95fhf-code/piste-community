// Local isolated UI test: real OSM extract, actual controller/API/engine and app handlers.
// No remote account or deployment; the API authorizer below accepts only this QA fixture.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdtemp,rm,writeFile,mkdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import os from 'node:os';import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createTrackNetworkHandler} from '../api/track-network.mjs';
const root=path.resolve(fileURLToPath(new URL('..',import.meta.url))),network=JSON.parse(await readFile(new URL('./fixtures/epfig-smart-network.json',import.meta.url),'utf8'));
const app=await readFile(path.join(root,'src/app.mjs'),'utf8'),part=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)));
const client=`import {mountTrackEditorMap} from '/src/track-editor-real-map.mjs';import {smartCommuneSuggestions} from '/src/track-smart-screen.mjs';import {GeographicTrackCockpit} from '/src/track-editor-cockpit.mjs';import {createTrackDraft,removeLastTrackSegment} from '/src/track-editor.mjs';import {trackHasPendingRoutes} from '/src/track-route-segments.mjs';import {createSmartTrackController} from '/src/track-smart-controller.mjs';import {createSmartTrackService} from '/src/track-smart-service.mjs';import {smartTrackDraft} from '/src/track-smart-engine.mjs';import {createTrackLibrary} from '/src/track-library.mjs';import {coachingTrackReturnState} from '/src/coaching-shared-wizard.mjs';
const originalFetch=globalThis.fetch;
globalThis.fetch=(url,options)=>originalFetch(typeof url==='string'&&url.startsWith('https://geo.api.gouv.fr')?'/__communes'+new URL(url).search:url,options);
const missionContext=()=>null;let coachingWizardState=null;
let access={entitlement_valid:true,entitlement:'premium'},mode='real',trackEditorActive=true;const currentUser={user_id:'isolated-QA'},trackLibrary=createTrackLibrary({storage:localStorage,ownerId:currentUser.user_id});let mapView=null;let trackEditor={draft:createTrackDraft({geographic:true}),routeKey:'qa',copySource:null};const smartTrackFingerprint=()=>JSON.stringify(trackEditor.draft),trackRouting={dispose(){}},ConfirmationDialog=({onConfirm})=>onConfirm(),Toast=message=>{throw Error(message)};
${part('function updateSmartCommuneSuggestions(','const trackSmart=createSmartTrackController')}
document.addEventListener('input',event=>{${part(" if(event.target.matches('[data-smart-query]'))","  trackSmart.suggest(event.target.value);\n  return;\n }")+"  trackSmart.suggest(event.target.value);\n  return;\n }"}});
const trackSmart=createSmartTrackController({onSuggestions:updateSmartCommuneSuggestions,getContext:()=>({ownerId:currentUser.user_id,key:'qa',fingerprint:smartTrackFingerprint(),access}),onChange:()=>render(),service:createSmartTrackService({timeoutMs:250,getAuthorization:async()=>({Authorization:'Bearer isolated-QA'}),fetch:async(url,o)=>{if(mode==='timeout'&&url.startsWith('/'))return new Promise(()=>{});if(mode==='error'&&url.startsWith('/'))return new Response(JSON.stringify({error:'Fournisseur indisponible. Réessayez.'}),{status:502});return fetch(url.startsWith('https://geo.api.gouv.fr')?'/__communes'+new URL(url).search:url,o)}})});
function render(){const wasOpen=document.querySelector('[data-smart-panel]')?.open;if(!trackEditor.draft){document.querySelector('#app').innerHTML='<h1>Tracé enregistré</h1>';return;}document.querySelector('#app').innerHTML=GeographicTrackCockpit({draft:trackEditor.draft,premiumAccess:access,smartState:trackSmart.view()});mountTrackEditorMap({draft:trackEditor.draft,onView:view=>{mapView=view;}});if(wasOpen)openSmartTrackPanel({focus:false});}
function editorChange(draft,patch){trackEditor={...trackEditor,...patch,draft};render();}
${part('function openSmartTrackPanel(','\nfunction selectSmartProposal(')}
${part('function selectSmartProposal(','\nasync function importEditorGpx')}
document.addEventListener('submit',event=>{${part(" if(event.target.matches('[data-smart-commune-form]'))",' const trackRename=')}});
document.addEventListener('click',event=>{const action=event.target.closest('[data-editor-action]')?.dataset.editorAction;if(action==='open-smart')openSmartTrackPanel();if(action==='close-smart'){document.querySelector('[data-smart-panel]').close();trackSmart.cancel();}if(event.target.closest('[data-smart-cancel]'))trackSmart.cancel();const commune=event.target.closest('[data-smart-commune]');if(commune)trackSmart.chooseCommune(commune.dataset.smartCommune);const proposal=event.target.closest('[data-smart-proposal]');if(proposal)selectSmartProposal(proposal.dataset.smartProposal);});
window.__qa={mapView:()=>mapView,view:()=>trackSmart.view(),draft:()=>trackEditor.draft,saved:()=>trackLibrary.list(),mode:v=>{mode=v;},access:v=>{access=v;trackSmart.reconcile();render();},adapt:()=>{editorChange(removeLastTrackSegment(trackEditor.draft),{});}};render();`;
let calls=0;const handler=createTrackNetworkHandler({authorize:async req=>req.headers.authorization==='Bearer isolated-QA',fetch:async()=>{calls++;return {ok:true,json:async()=>network}}});
const server=createServer(async(req,res)=>{try{const u=new URL(req.url,'http://local');if(u.pathname==='/api/track-network'){res.status=x=>{res.statusCode=x;return res};res.json=x=>res.end(JSON.stringify(x));return await handler(req,res);}let text,type='text/html';if(u.pathname==='/__fixture.mjs'){text=client;type='text/javascript';}else if(u.pathname==='/__communes'){text=JSON.stringify(u.searchParams.get('nom')?.startsWith('Meyen')?[{nom:'Meyenheim',code:'68204',centre:{coordinates:[7.355,47.914]},departement:{nom:'Haut-Rhin'}}]:[{nom:'Epfig',code:'67125',centre:{coordinates:[7.4675,48.3485]},departement:{nom:'Bas-Rhin'}}]);type='application/json';}else if(u.pathname.startsWith('/src/')){const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+'/src/'))throw Error('invalid path');text=await readFile(f);type=/\.m?js$/.test(f)?'text/javascript':f.endsWith('.css')?'text/css':'image/png';}else{text=(await readFile(path.join(root,'index.html'),'utf8')).replace('/src/app.mjs','/__fixture.mjs');}res.writeHead(200,{'Content-Type':type});res.end(text);}catch{res.writeHead(500).end();}});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const temp=await mkdtemp(path.join(os.tmpdir(),'piste-smart-')),debugPort=9300+Math.floor(Math.random()*500),chrome=spawn(process.env.CHROME_PATH||process.env.PISTE_CHROMIUM_PATH,['--headless=new','--no-sandbox','--disable-dev-shm-usage','--no-proxy-server',`--remote-debugging-port=${debugPort}`,`--user-data-dir=${temp}`,'about:blank'],{stdio:'ignore'});
let socket,id=1;const pending=new Map(),errors=[];const delay=ms=>new Promise(r=>setTimeout(r,ms));
const wait=async(fn)=>{for(let i=0;i<150;i++){try{if(await fn())return;}catch{}await delay(50);}throw Error('UI timeout; '+JSON.stringify(errors))};
try{let target;await wait(async()=>{target=(await(await fetch('http://127.0.0.1:'+debugPort+'/json/list')).json()).find(x=>x.type==='page');return target;});socket=new WebSocket(target.webSocketDebuggerUrl);await new Promise(r=>socket.addEventListener('open',r,{once:true}));socket.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails)};
 const cdp=(method,params={})=>new Promise(r=>{const n=id++;pending.set(n,r);socket.send(JSON.stringify({id:n,method,params}));});const evaluate=async expression=>{const r=await cdp('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.result?.exceptionDetails)throw Error(JSON.stringify(r.result.exceptionDetails));return r.result?.result?.value;};const click=s=>evaluate(`document.querySelector(${JSON.stringify(s)}).click()`);const submit=s=>evaluate(`document.querySelector(${JSON.stringify(s)}).requestSubmit()`);
 await cdp('Runtime.enable');await cdp('Page.enable');const widths=[320,390,430,1280];
 await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await cdp('Page.navigate',{url:base+'/track-builder'});
 await wait(()=>evaluate('Boolean(window.__qa?.mapView())'));
 await evaluate(`__qa.access({entitlement_valid:false,entitlement:'none'});document.querySelector('[data-creator-panel]').open=true`);
 const initialPoints=await evaluate('__qa.draft().points');
 await evaluate(`const field=document.querySelector('[data-editor-commune-query]');field.value='Meyen';field.dispatchEvent(new Event('input',{bubbles:true}))`);
 await wait(()=>evaluate(`Boolean(document.querySelector('[data-editor-commune="68204"]'))`));
 await click('[data-editor-commune="68204"]');
 await wait(()=>evaluate('__qa.mapView().zoom===16'));
 const centered=await evaluate('__qa.mapView()');
 assert.ok(Math.abs(centered.center[0]-47.914)<.001&&Math.abs(centered.center[1]-7.355)<.001);
 assert.equal(await evaluate(`document.querySelector('[data-creator-panel]').open`),false);
 assert.deepEqual(await evaluate('__qa.draft().points'),initialPoints);
 assert.equal(calls,0,'manual map centering does not request a route');

 for(const width of widths){await cdp('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width<768});await cdp('Page.navigate',{url:base+'/track-builder'});await wait(()=>evaluate('Boolean(window.__qa)'));
  await evaluate(`document.querySelector('[data-creator-panel]').open=true`);assert.equal(await evaluate(`!!document.querySelector('[data-creator-panel] [data-creator-section="smart"]')`),false);
  await click('[data-editor-action="open-smart"]');assert.equal(await evaluate(`document.querySelector('[data-smart-panel]').open&&!document.querySelector('[data-creator-panel]').open`),true);
  await evaluate(`window.field=document.querySelector('[data-smart-query]');field.value='Epf';field.dispatchEvent(new Event('input',{bubbles:true}))`);
  await wait(()=>evaluate(`!!document.querySelector('[data-smart-commune]')`));
  assert.equal(await evaluate(`field===document.querySelector('[data-smart-query]')`),true);
  assert.equal(await evaluate(`!!document.querySelector('[data-smart-commune-form] button')`),false);
  const beforeSelection=calls;
  await click('[data-smart-commune="67125"]');
  assert.equal(await evaluate(`document.querySelector('[data-smart-query]').value`),'Epfig');
  assert.equal(calls,beforeSelection);await evaluate(`document.querySelector('[name=transitions]').value='few';document.querySelector('[name=pathPreference]').value='prefer'`);await submit('[data-smart-generate-form]');await wait(()=>evaluate('!__qa.view().busy'));
  assert.equal(await evaluate('__qa.view().pathPreference'),'prefer');
  assert.match(await evaluate("document.querySelector('.smart-proposal').textContent"),/\d+ % de chemins et sentiers/);
  assert.ok(await evaluate(`document.querySelectorAll('[data-smart-proposal]').length>0`));assert.equal(await evaluate(`document.querySelectorAll('.smart-miniature').length`),await evaluate(`document.querySelectorAll('[data-smart-proposal]').length`));assert.equal(await evaluate(`document.querySelector('.creator-smart-dialog .creator-menu-sheet').scrollWidth>document.querySelector('.creator-smart-dialog .creator-menu-sheet').clientWidth`),false);
  if(width===390){await mkdir(path.join(root,'screenshots/track-smart'),{recursive:true});const shot=await cdp('Page.captureScreenshot',{format:'png'});await writeFile(path.join(root,'screenshots/track-smart/epfig-iphone.png'),Buffer.from(shot.result.data,'base64'));await evaluate("document.querySelector('.smart-proposal').scrollIntoView({block:'start'})");const results=await cdp('Page.captureScreenshot',{format:'png'});await writeFile(path.join(root,'screenshots/track-smart/epfig-proposals-iphone.png'),Buffer.from(results.result.data,'base64'));}
  await click('[data-smart-proposal]');assert.equal(await evaluate(`document.querySelector('[data-smart-panel]').open`),false);assert.ok(await evaluate('__qa.draft().points.length>1'));await evaluate('__qa.adapt()');await evaluate(`document.querySelector('[data-creator-panel]').open=true`);await submit('[data-track-editor-form]');assert.equal(await evaluate("__qa.saved().some(t=>t.provenance==='smart-osm')"),true,JSON.stringify(await evaluate('__qa.saved().map(t=>({id:t.id,name:t.name,provenance:t.provenance}))')));
 }
 // Errors, cancellation and successive searches preserve the selected commune/criteria.
 await cdp('Page.navigate',{url:base+'/track-builder'});await wait(()=>evaluate('Boolean(window.__qa)'));await click('[data-editor-action="open-smart"]');await evaluate(`const field=document.querySelector('[data-smart-query]');field.value='Epfig';field.dispatchEvent(new Event('input',{bubbles:true}))`);await wait(()=>evaluate(`!!document.querySelector('[data-smart-commune]')`));await click('[data-smart-commune="67125"]');await evaluate(`__qa.mode('error')`);await submit('[data-smart-generate-form]');await wait(()=>evaluate('!__qa.view().busy'));assert.match(await evaluate('__qa.view().error'),/indisponible/);
 await evaluate(`__qa.mode('timeout')`);await submit('[data-smart-generate-form]');await wait(()=>evaluate('!__qa.view().busy'));assert.match(await evaluate('__qa.view().error'),/longue/);await submit('[data-smart-generate-form]');await click('[data-smart-cancel]');assert.equal(await evaluate('__qa.view().commune.code'),'67125');assert.equal(await evaluate('__qa.view().busy'),false);
 await evaluate(`__qa.mode('real')`);await submit('[data-smart-generate-form]');await wait(()=>evaluate('!__qa.view().busy'));assert.ok(await evaluate('__qa.view().proposals.length>0'));const callsBeforeOffers=calls;
 for(const width of widths){await cdp('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width<768});
  for(const state of ['free','expired']){
   await evaluate(`__qa.access({entitlement_valid:false,entitlement:${JSON.stringify(state==='free'?'none':'premium')}})`);await click('[data-editor-action="open-smart"]');
   assert.equal(await evaluate(`document.querySelector('[data-smart-panel]').open`),true);assert.equal(await evaluate(`document.querySelector('#smart-panel-title').textContent`),'Fonctionnalité Premium');
   assert.match(await evaluate(`document.querySelector('[data-smart-panel]').textContent`),/Le Tracé intelligent est réservé aux membres Premium/);
   assert.equal(await evaluate(`document.querySelectorAll('[data-smart-generate-form],[data-smart-commune-form]').length`),0);
   assert.equal(await evaluate(`document.querySelector('[data-smart-discover]').getAttribute('href')`),'/jumolf/premium?from=smart-track');
   assert.equal(await evaluate(`document.querySelector('.creator-smart-dialog .creator-menu-sheet').scrollWidth>document.querySelector('.creator-smart-dialog .creator-menu-sheet').clientWidth`),false);
   if(width===390&&state==='free'){const shot=await cdp('Page.captureScreenshot',{format:'png'});await writeFile(path.join(root,'screenshots/track-smart/premium-offer-iphone.png'),Buffer.from(shot.result.data,'base64'));}
   await click('[data-editor-action="close-smart"]');assert.equal(await evaluate(`document.querySelector('[data-smart-panel]').open`),false);
  }
 }
 assert.equal(calls,callsBeforeOffers,'free and expired accounts never query the map API');
 await click('[data-editor-action="open-smart"]');await click('[data-smart-discover]');await wait(()=>evaluate(`location.pathname==='/jumolf/premium'`));assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,widths,realOsmData:true,freeCommuneCentering:true,apiCalls:calls,openAdaptSave:true,errorsTimeoutCancelRetry:true,freeAndExpiredOffer:true,offerLinksToExistingPremium:true}));
}finally{socket?.close();chrome.kill('SIGTERM');server.close();await delay(100);await rm(temp,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
