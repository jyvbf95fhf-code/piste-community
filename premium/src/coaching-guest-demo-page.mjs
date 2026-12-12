import {guestFormat,decodeGuestFrame} from './guest-gps-wire.mjs';
import {coachingVideoSlot,syncCoachingVideo} from './coaching-video-pilot.mjs';
import {formatLiveTrackAge} from './coaching-time.mjs';
const root=document.querySelector('#guest-coaching');
const waiting=root.firstElementChild;
const retry=waiting.querySelector('[data-demo-retry]');
const status=waiting.querySelector('[data-demo-status]');
const token=location.hash.slice(1);
const kind=new URLSearchParams(location.search).get('kind')==='ops'?'ops':'coaching';
if(kind==='ops')waiting.querySelector('h1').textContent='Démo OPS';
const messages={
 PREPARATION:['Le traceur va bientôt poser la piste','Il ouvre le chemin que le chien devra retrouver.'],
 LAYING:['Le traceur pose la piste','Son trajet se dessine sur la carte.'],
 TRACK_FINISHED:['La piste est posée','Le conducteur et son chien vont bientôt partir.'],
 LAYING_WAIT:['La piste est posée','Le conducteur et son chien se préparent.'],
 SEARCH_READY:['Le conducteur va bientôt démarrer','L’équipe est prête à suivre la piste.'],
 SEARCH_RUNNING:['Le chien suit la piste','La ligne bleue montre le trajet du conducteur.'],
 paused:['Recherche en pause','Le temps de recherche reprendra au redémarrage.'],
 waiting:['La séance va bientôt commencer','Garde cette page ouverte pour suivre le direct.'],
 ending:['Mise à jour du récapitulatif','Le suivi touche à sa fin.']
};
const emptyGps={sessionId:'guest-demo',segments:[],distanceM:0,elapsedMs:0,phase:'before'};
let renderer,rendererRequest,screen,mapElement,guestMap,currentCourse=[],fitting=false,viewAdjusted=false,fitKey='';
let timer,fadeTimer,lastSuccess=0,finished=false,inflight=false,pollDelay=12000,frame,frameAt=0,lastHeading='';
let lastWeather=null;
retry.addEventListener('click',()=>location.reload());
root.addEventListener('click',event=>{if(event.target.closest('[data-gps-center]')&&currentCourse.length)fitCourse();});

function fitCourse(){
 fitting=true;
 try{
  guestMap.stop();
  guestMap.fitBounds(currentCourse,{maxZoom:17,paddingTopLeft:[32,85],paddingBottomRight:[70,115],animate:false});
 }finally{fitting=false;}
}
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
 rendererRequest??=Promise.all([loadLeaflet(),import('./coaching-gps-screen.mjs'),import('./coaching-gps-ui.mjs')])
  .then(([,map,ui])=>{renderer={...map,...ui};}).catch(error=>{rendererRequest=null;throw error;});
 let timeout;
 try{await Promise.race([rendererRequest,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('Carte indisponible')),9000);})]);}
 finally{clearTimeout(timeout);}
}
function showWaiting(value,canRetry=false){
 syncCoachingVideo(document);
 if(waiting.parentNode!==root){
  renderer?.destroyGpsMaps();
  root.replaceChildren(waiting);
  screen=null;guestMap=null;currentCourse=[];viewAdjusted=false;fitKey='';lastHeading='';
 }
 status.textContent=value;
 retry.hidden=!canRetry;
}
function by(selector){return screen.querySelector(selector);}
function mountScreen(){
 screen=document.createElement('section');
 screen.className='guest-live';
 screen.dataset.gpsLive='';
 screen.dataset.gpsSessionId='guest-demo';
 screen.innerHTML=`
  <div class="gps-map-stage">${renderer.GpsMapMarkup(emptyGps)}</div>
  <div class="guest-top"><span class="guest-readonly">Lecture seule</span><p class="guest-stage" role="status"></p><p data-gps-map-status></p></div>
  <button type="button" class="gps-map-control guest-recenter" data-gps-center aria-label="Recentrer sur la piste">${renderer.gpsIcon('center')}</button>
  <div class="guest-message"><strong></strong><p></p><ul class="guest-legend">
   <li data-legend-endpoint>Repères D / A · Départ et arrivée</li>
   <li data-legend-plan><i></i> Parcours prévu</li>
   <li data-legend-pose><i></i> Piste posée par le traceur</li>
   <li data-legend-search><i></i> Trajet du conducteur</li>
   <li data-legend-corridor><i></i> Couloir olfactif · dispersion estimée selon le vent</li>
  </ul></div>
  <div class="guest-bottom-notes"><p class="guest-corridor-note" hidden>Violet · dispersion estimée de l’odeur selon le vent</p><p class="guest-freshness"></p></div>
  <div class="guest-video" data-guest-video></div>
  <dl class="guest-metrics"><div><dt>Distance</dt><dd data-distance></dd></div><div><dt>Temps actif</dt><dd data-active></dd></div>
   <div><dt>Pauses <span data-approximate hidden>estimées</span></dt><dd data-pause></dd></div>
   <div data-track-age hidden><dt>Âge au départ</dt><dd></dd></div></dl>`;
 root.replaceChildren(screen);
 mapElement=by('[data-gps-map]');
}
const number=ms=>Number.isFinite(ms)?Math.max(0,ms):null;
function duration(ms){
 if(number(ms)===null)return '—';
 const seconds=Math.floor(ms/1000);
 return Math.floor(seconds/60)+' min '+String(seconds%60).padStart(2,'0')+' s';
}
const formatDistance=new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2});
const distance=metres=>number(metres)===null?'—':metres<1000?Math.round(metres)+' m':formatDistance.format(metres/1000)+' km';
const trackPoints=gps=>gps?.segments.flat()||[];
function paintMetrics(){
 if(!screen||!frame||frame.status!=='live')return;
 const pose=frame.phase==='LAYING'&&kind==='coaching'&&!frame.blind;
 const track=pose?frame.poseGps:frame.searchGps;
 const stamp=track?.segments?.at(-1)?.at(-1)?.timestamp;
 const ago=Number.isFinite(stamp)?Math.max(0,Math.floor((Date.now()-stamp)/1000)):null;
 const age=Math.min(15000,Math.max(0,Date.now()-frameAt));
 const paused=frame.trackingState==='paused';
 const running=frame.phase==='SEARCH_RUNNING';
 const canTick=Date.now()-frameAt<=15000;
 by('[data-distance]').textContent=distance(track?.distanceM);
 by('[data-active]').textContent=duration(pose?track?.elapsedMs:number(frame.searchActiveMs)===null?null:frame.searchActiveMs+(running&&!paused&&canTick?age:0));
 const trackAge=kind==='coaching'?formatLiveTrackAge(frame.trackAgeAtSearchStart):null;
 const ageMetric=by('[data-track-age]');
 ageMetric.hidden=trackAge===null;
 ageMetric.querySelector('dd').textContent=trackAge||'';
 by('.guest-metrics').classList.toggle('guest-metrics-with-age',trackAge!==null);
 by('[data-pause]').textContent=duration(number(frame.pauseMs)===null?null:frame.pauseMs+(running&&paused&&canTick?age:0));
 by('[data-approximate]').hidden=!frame.pauseEstimated||number(frame.pauseMs)===null;
 by('.guest-freshness').textContent=ago>=15&&(pose||running)?`Dernière position GPS reçue il y a ${duration(ago*1000)}`:'';
}
function paintStage(data){
 const hiddenPose=kind==='ops'||data.blind||data.directSearch;
 const key=data.status==='ending'?'ending':data.trackingState==='paused'?'paused':data.phase||'waiting';
 const copy=data.traceurInPlace&&key==='SEARCH_READY'?['Traceur en place','Le conducteur et son chien vont bientôt partir.']:
  key==='PREPARATION'&&hiddenPose?['Le conducteur va bientôt démarrer','Tu verras son trajet dès son départ.']:
  hiddenPose&&['LAYING','TRACK_FINISHED','LAYING_WAIT'].includes(key)?messages.SEARCH_READY:messages[key]||messages.waiting;
 by('.guest-stage').textContent=copy[0];
 by('.guest-message strong').textContent=copy[0];
 by('.guest-message p').textContent=copy[1];
 by('[data-legend-plan]').hidden=hiddenPose||!data.reference?.length;
 by('[data-legend-pose]').hidden=hiddenPose;
 by('[data-legend-corridor]').hidden=!!(data.blind||data.directSearch);
 const message=by('.guest-message');
 if(lastHeading!==key){
  lastHeading=key;clearTimeout(fadeTimer);message.hidden=false;
  const moving=['LAYING','SEARCH_RUNNING','paused'].includes(key)&&!(data.blind&&key==='LAYING');
  by('.guest-legend').hidden=false;
  if(moving)fadeTimer=setTimeout(()=>{message.hidden=true;},4200);
 }
}
function redraw(data){
 if(!screen)mountScreen();
 const video=by('[data-guest-video]');
 if(data.video){
  if(!video.firstElementChild)video.innerHTML=coachingVideoSlot('guest-demo','viewer',kind);
  syncCoachingVideo(document,{ownerId:'guest',requestVideo:action=>fetch('/api/coaching-guest-demo',{
   method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({action:'video-'+action,token,kind}),cache:'no-store',signal:AbortSignal.timeout(7000)
  })});
 }else{
  syncCoachingVideo(document);
  video.replaceChildren();
 }
 frame=data;frameAt=Date.now();
 if(data.weather)lastWeather=data.weather;
 const segments=(data.reference||[]).map(segment=>segment.map(([latitude,longitude])=>({latitude,longitude})));
 const planned=segments.length?{provenance:'prepared-geographic',phase:'finished',segments}:null;
 mapElement.dataset.gpsPose=JSON.stringify(data.searchGps||emptyGps);
 mapElement.dataset.gpsReference=JSON.stringify(data.poseGps||null);
 mapElement.dataset.gpsPlanned=JSON.stringify(planned);
 screen.dataset.gpsKind='search';
 screen.dataset.gpsCorridorWeather=JSON.stringify(data.weather||null);
 screen.dataset.gpsCorridorGuestSource=kind==='ops'?'primary':'reference';
 const source=kind==='ops'?data.searchGps:data.poseGps;
 screen.dataset.gpsCorridorAllowed=String(!data.blind&&trackPoints(source).length>0);
 renderer.mountGpsMaps({readOnly:true,allowMapNavigation:true,guestPreview:true});
 const row=renderer.mountedGpsMap(mapElement);
 by('.guest-corridor-note').hidden=screen.dataset.gpsCorridorAllowed!=='true';
 const terrainWeather=row?.corridor?.weather?.();
 if(!data.weather&&terrainWeather)lastWeather=terrainWeather;
 const reference=(data.reference||[]).flat();
 const gps=trackPoints(data.poseGps).concat(trackPoints(data.searchGps));
 currentCourse=reference.length?reference:gps.map(({latitude,longitude})=>[latitude,longitude]);
 by('[data-gps-center]').disabled=!currentCourse.length;
 if(row&&guestMap!==row.map){
  guestMap=row.map;
  row.L.control.zoom({position:'topright',zoomInTitle:'Zoom avant',zoomOutTitle:'Zoom arrière'}).addTo(guestMap);
  guestMap.on('dragstart zoomstart',()=>{if(!fitting)viewAdjusted=true;});
 }
 const key=reference.length?JSON.stringify(reference):gps.length?'gps':'';
 if(guestMap&&!viewAdjusted&&key&&key!==fitKey)fitCourse();
 fitKey=key;
 paintStage(data);paintMetrics();
}

function showRecap(data){
 syncCoachingVideo(document);
 finished=true;
 clearTimeout(fadeTimer);
 renderer?.destroyGpsMaps();
 const card=document.createElement('section');
 card.className='guest-recap';
 card.innerHTML='<p class="eyebrow">LECTURE SEULE</p><h1></h1><dl></dl>';
 card.querySelector('h1').textContent=kind==='ops'?'Fin du suivi OPS':'Séance terminée';
 const weather=data.weather||lastWeather;
 const conditions=[Number.isFinite(weather?.temperature_c)?Math.round(weather.temperature_c)+' °C':null,
  Number.isFinite(weather?.wind_speed_kmh)?'Vent '+Math.round(weather.wind_speed_kmh)+' km/h':null].filter(Boolean).join(' · ');
 const trackAge=kind==='coaching'?formatLiveTrackAge(data.trackAgeAtSearchStart):null;
 for(const [name,value] of [['Distance',distance(data.distanceM)],['Temps actif',duration(data.activeMs)],
  [data.pauseEstimated?'Pauses estimées':'Pauses',duration(data.pauseMs)],...(trackAge===null?[]:[['Âge au départ',trackAge]]),['Météo estimée',conditions||'Indisponible']]){
  const label=document.createElement('dt'),measure=document.createElement('dd');
  label.textContent=name;measure.textContent=value;card.querySelector('dl').append(label,measure);
 }
 root.replaceChildren(card);
 setTimeout(()=>showWaiting('Le récapitulatif a expiré.'),Math.max(0,data.recapUntil-Date.now()));
}

async function refresh(){
 if(finished||inflight||document.hidden)return;
 inflight=true;
 try{
  const response=await fetch('/api/coaching-guest-demo',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({action:'watch',format:guestFormat,token,...(kind==='ops'?{kind}:{})}),cache:'no-store',signal:AbortSignal.timeout(7000)});
  if(!response.ok)throw Error('Live indisponible');
  const data=decodeGuestFrame(await response.json());
  if(data.status==='finished'){showRecap(data);return;}
  if(data.status==='closed'){finished=true;showWaiting('Ce lien invité est fermé.');return;}
  const idle=data.status==='waiting'||['PREPARATION','TRACK_FINISHED','LAYING_WAIT','SEARCH_READY'].includes(data.phase);
  pollDelay=idle?12000:5000;
  if(data.status==='ending'&&screen){syncCoachingVideo(document);by('[data-guest-video]').replaceChildren();paintStage(data);}
  else{
   try{await loadRenderer();redraw(data);}
   catch{showWaiting('Séance reçue, mais la carte est momentanément indisponible.',true);return;}
  }
  lastSuccess=Date.now();
 }catch{
  if(screen&&Date.now()-lastSuccess>15000)by('.guest-stage').textContent='Connexion interrompue · nouvelle tentative…';
  else if(!screen)showWaiting('Connexion interrompue · nouvelle tentative automatique.',true);
 }finally{
  inflight=false;
  if(!finished&&!document.hidden)timer=setTimeout(refresh,pollDelay);
 }
}
if(!/^(?:v\.)?[A-Za-z0-9_-]{43}$/.test(token))showWaiting('Ouvre le lien de démonstration envoyé par le coach.');
else{
 void refresh();
 setInterval(()=>{if(!finished&&!document.hidden)paintMetrics();},1000);
 document.addEventListener('visibilitychange',()=>{
  clearTimeout(timer);
  if(!document.hidden&&!finished)void refresh();
 });
}
