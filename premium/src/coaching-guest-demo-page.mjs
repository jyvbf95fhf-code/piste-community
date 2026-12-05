const root=document.querySelector('#guest-coaching');
const waiting=root.firstElementChild;
const retry=waiting.querySelector('[data-demo-retry]');
const token=location.hash.slice(1);
const kind=new URLSearchParams(location.search).get('kind')==='ops'?'ops':'coaching';
if(kind==='ops')waiting.querySelector('h1').textContent='Démo OPS';
let timer,lastSuccess=0,finished=false,inflight=false,previousCourse='';
let renderer,rendererRequest,guestMap,currentCourse=[],fitting=false,viewAdjusted=false;
root.addEventListener('click',event=>{
 if(event.target.closest('[data-gps-center]')&&guestMap&&currentCourse.length)fitCourse();
});

function fitCourse(){
 fitting=true;
 try{
  guestMap.stop();
  guestMap.fitBounds(currentCourse,{maxZoom:17,paddingTopLeft:[29,118],paddingBottomRight:[64,135],animate:false});
 }finally{fitting=false;}
}
retry.addEventListener('click',()=>location.reload());

function loadLeaflet(){
 if(globalThis.L)return Promise.resolve();
 return new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  script.src='/src/vendor/leaflet.js';
  script.onload=()=>globalThis.L?resolve():reject(Error('Carte indisponible'));
  script.onerror=()=>{script.remove();reject(Error('Carte indisponible'));};
  document.head.append(script);
 });
}

async function loadRenderer(){
 if(renderer)return;
 rendererRequest??=Promise.all([
  loadLeaflet(),import('./coaching-shared-cockpit.mjs'),import('./coaching-gps-screen.mjs'),import('./coaching-gps-ui.mjs')
 ]).then(([,cockpit,map,controls])=>{renderer={...cockpit,...map,...controls};}).catch(error=>{rendererRequest=null;throw error;});
 let timeout;
 try{
  await Promise.race([rendererRequest,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('Carte indisponible')),9000);})]);
 }finally{clearTimeout(timeout);}
}

function showWaiting(value,canRetry=false){
 if(waiting.parentNode!==root){
  renderer?.destroyGpsMaps();
  root.replaceChildren(waiting);
  previousCourse='';
  guestMap=null;
  currentCourse=[];
  viewAdjusted=false;
 }
 waiting.querySelector('[data-demo-status]').textContent=value;
 retry.hidden=!canRetry;
}

function readOnlyCockpit(data){
 const {SharedCoachingCockpit,GpsButton,gpsIcon}=renderer;
 const template=document.createElement('template');
 const segments=(data.reference||[]).map(segment=>segment.map(([latitude,longitude])=>({latitude,longitude})));
 const reference=segments.length?{name:'Parcours prévu',geometry:{provenance:'prepared-geographic',phase:'finished',segments}}:null;
 const projection={role:'coach',mode:'normal',id:'guest-demo',poseRecorder:'traceur',phase:data.phase,
  dog:kind==='ops'?'Démo OPS':'Démo Coaching',reference,referenceStatus:data.referenceProposed?'proposed':'available',
  pose:data.poseGps??null,search:data.searchGps??null,searchActiveMs:data.searchActiveMs??null,trackingState:data.trackingState};
 const actions=GpsButton('guest','open-messages','Messages','disabled')+
  (data.phase==='SEARCH_RUNNING'?GpsButton('guest',data.trackingState==='paused'?'resume-search':'pause-search',data.trackingState==='paused'?'Reprendre':'Pause','disabled'):'');
 template.innerHTML=SharedCoachingCockpit(projection,{gpsRunning:true},{actions,mediaPremium:true});
 const screen=template.content.firstElementChild;
 screen.classList.add('shared-terrain');
 const referenceLabel=screen.querySelector('[data-shared-reference]');
 if(referenceLabel&&data.referenceProposed)referenceLabel.textContent='Tracé proposé';
 if(kind==='ops'){
  screen.querySelector('.coaching-heading .eyebrow').textContent='LIVE · OPS';
  screen.dataset.gpsCorridorAllowed='false';
 }
 const camera=screen.querySelector('[data-coaching-video]');
 if(camera){
  const button=document.createElement('button');
  button.type='button';button.className='gps-map-control';button.disabled=true;
  button.setAttribute('aria-label','Caméra');
  button.innerHTML='<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="3" y="6" width="12" height="12" rx="2"/><path d="m15 10 5-3v10l-5-3"/></svg>';
  camera.replaceWith(button);
 }
 for(const details of screen.querySelectorAll('details')){
  const summary=details.querySelector(':scope > summary');
  if(!summary){details.remove();continue;}
  const button=document.createElement('button');
  button.type='button';
  button.className=summary.className;
  button.innerHTML=summary.innerHTML;
  if(summary.hasAttribute('aria-label'))button.setAttribute('aria-label',summary.getAttribute('aria-label'));
  if(summary.hasAttribute('data-corridor-summary')){
   button.setAttribute('data-corridor-summary','');
   if(!button.firstChild)button.innerHTML=gpsIcon('wind');
  }
  if(details.classList.contains('gps-tools')){
   const options=document.createElement('div');options.className='gps-tools';options.append(button);details.replaceWith(options);
  }else details.replaceWith(button);
 }
 screen.querySelector('.gps-touch-lock-panel')?.remove();
 for(const button of screen.querySelectorAll('button'))button.disabled=true;
 const recenter=screen.querySelector('[data-gps-center]');
 recenter.setAttribute('aria-label','Recentrer sur la piste');
 recenter.title='Recentrer sur la piste';
 return screen;
}

function redraw(data){
 const {mountGpsMaps,mountedGpsMap}=renderer;
 const next=readOnlyCockpit(data);
 const current=root.querySelector('.shared-terrain');
 const restoreFocus=document.activeElement?.matches('[data-gps-center]');
 if(!current){root.replaceChildren(next);}
 else{
  // Keep the Leaflet node attached while the phase and map data change.
  const stage=current.querySelector('.gps-map-stage');
  const nextStage=next.querySelector('.gps-map-stage');
  const map=stage.querySelector('[data-gps-map]');
  const nextMap=nextStage.querySelector('[data-gps-map]');
  for(const name of Object.keys(map.dataset))if(!(name in nextMap.dataset))delete map.dataset[name];
  Object.assign(map.dataset,nextMap.dataset);
  stage.querySelector('.gps-map-controls').replaceWith(nextStage.querySelector('.gps-map-controls'));
  current.className=next.className;
  for(const name of Object.keys(current.dataset))if(!(name in next.dataset))delete current.dataset[name];
  Object.assign(current.dataset,next.dataset);
  for(const child of [...current.children])if(child!==stage)child.remove();
  for(const child of [...next.children]){
   if(child===nextStage)continue;
   if(child.compareDocumentPosition(nextStage)&Node.DOCUMENT_POSITION_FOLLOWING)stage.before(child);
   else current.append(child);
  }
 }
 mountGpsMaps({readOnly:true,allowMapNavigation:true});
 const row=mountedGpsMap(root.querySelector('[data-gps-map]'));
 const reference=(data.reference||[]).flat();
 const gps=(data.poseGps?.segments.flat().length?data.poseGps:data.searchGps)?.segments.flat()||[];
 currentCourse=reference.length?reference:gps.map(({latitude,longitude})=>[latitude,longitude]);
 const recenter=root.querySelector('[data-gps-center]');
 recenter.disabled=!row||!currentCourse.length;
 if(restoreFocus&&!recenter.disabled)recenter.focus({preventScroll:true});
 if(!row)return;
 const key=JSON.stringify(reference);
 if(guestMap!==row.map){
  guestMap=row.map;
  row.L.control.zoom({position:'bottomleft',zoomInTitle:'Zoom avant',zoomOutTitle:'Zoom arrière'}).addTo(guestMap);
  guestMap.on('dragstart zoomstart',()=>{if(!fitting)viewAdjusted=true;});
 }
 if(!viewAdjusted&&reference.length&&key!==previousCourse)fitCourse();
 previousCourse=key;
}

async function refresh(){
 if(finished||inflight||document.hidden)return;
 inflight=true;
 try{
  const response=await fetch('/api/coaching-guest-demo',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({action:'watch',token,...(kind==='ops'?{kind}:{})}),cache:'no-store',signal:AbortSignal.timeout(7000)});
  if(!response.ok)throw Error('Live indisponible');
  const data=await response.json();
  if(data.status==='waiting')showWaiting('En attente du début de la séance. Garde cette page ouverte.');
  else if(data.status==='live'){
   if(waiting.parentNode===root)showWaiting('Séance reçue · chargement de la carte…');
   try{await loadRenderer();redraw(data);}
   catch{
    if(Date.now()-lastSuccess>15000)showWaiting('Séance reçue, mais la carte est momentanément indisponible.',true);
    return;
   }
  }
  else{finished=true;showWaiting('La démonstration est terminée ou ce lien est fermé.');}
  lastSuccess=Date.now();
 }catch{
  if(Date.now()-lastSuccess>15000)showWaiting('Connexion interrompue · nouvelle tentative automatique.',true);
 }finally{
  inflight=false;
  if(!finished&&!document.hidden)timer=setTimeout(refresh,5000);
 }
}
if(!/^[A-Za-z0-9_-]{43}$/.test(token)){
 showWaiting('Ouvre le lien de démonstration envoyé par le coach.');
}else{
 void refresh();
 document.addEventListener('visibilitychange',()=>{
  clearTimeout(timer);
  if(!document.hidden){if(Date.now()-lastSuccess>15000)showWaiting('Connexion à la démo…');void refresh();}
 });
}
