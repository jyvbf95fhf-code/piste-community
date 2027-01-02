import {retinaTrial} from './retina-trial.mjs';
import {navigation,navOptions,picker,preferred,vector} from './creator-atlas.mjs';
import {ranges,breaks,drawAttempts,departureColor} from './ops-departures.mjs';
import {gpsJournal,trackGpsAlert} from './gps-continuity.mjs';
import {drawOpsSpeed} from './ops-track-speed.mjs';
import {mountTrackTerrainDetails} from './track-terrain-details.mjs';
import {drawRouteEndpointMarkers} from './route-endpoint-markers.mjs';
import {createGpsCorridorController} from './coaching-corridor-controller.mjs';
import {createGpsTouchGuard,bindGpsTouchUnlock,bindOpsGpsUnlock} from './coaching-gps-touch-guard.mjs';
import {GpsButton,GpsMapStage,GpsTouchLockMarkup} from './coaching-gps-ui.mjs';
import {escapeHTML as e} from './components.mjs';
const labels={idle:'GPS à activer',acquiring:'Acquisition GPS en cours',fresh:'Position GPS reçue',poor:'Point exclu · précision ou date insuffisante',stale:'GPS sans position récente · coupure conservée',hidden:'GPS suspendu · reprendre explicitement',denied:'Localisation refusée · autorisez Safari puis réessayez',unsupported:'Localisation non disponible dans ce navigateur',unavailable:'GPS indisponible · réessayez'};
const button=(id,text,extra='')=>GpsButton('tracer',id,text,extra);
const clock=ms=>{const seconds=Math.floor(ms/1000);return `${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;};
import {createCoachingHeading} from './coaching-map-heading.mjs';
export const GpsMapMarkup=(p,reference=null,events=[],planned=null)=>`<div class="gps-map" data-gps-map data-gps-context="true" data-gps-pose="${e(JSON.stringify(p))}" data-gps-events="${e(JSON.stringify(events))}" data-gps-planned="${e(JSON.stringify(planned))}" ${reference?`data-gps-reference="${e(JSON.stringify(reference))}"`:''} aria-label="Carte de la pose GPS"><p class="gps-map-empty">${p.segments.length?'Chargement de la carte…':'En attente du premier point GPS. Aucun départ inventé.'}</p></div>`;
const count=p=>p.segments.reduce((n,s)=>n+s.length,0);
export function TracerGpsScreen(t,s={},ui={}){const p=t.gpsPose,active=t.phase==='active',closed=['finished','in_place'].includes(t.phase),banner=s.gpsBanner??(active?trackGpsAlert(p):'');return `<section class="coaching-flow tracer-gps" data-gps-live data-gps-kind="pose" data-gps-corridor-allowed="true" data-gps-session-id="${e(p.sessionId)}" data-gps-phase="${t.phase}" data-gps-running="${!!s.running}"><header class="coaching-heading"><span class="eyebrow">COACHING · TRACEUR</span><h1>Pose GPS réelle</h1><p>Ce téléphone uniquement · Safari ouvert, écran allumé.</p></header><p data-gps-continuity role="status" ${banner?'':'hidden'}>${e(banner)}</p>${GpsMapStage(GpsMapMarkup(p,ui.reference,[],ui.plannedReference))}<section class="card tracer-hud gps-hud"><p class="gps-recording">${active?'● Enregistrement':closed?'Pose terminée':'Prêt à tracer'}</p><div><strong data-gps-distance>${(p.distanceM/1000).toFixed(2).replace('.',',')} km</strong><strong data-gps-clock>${clock(p.elapsedMs)}</strong></div><p role="status" data-gps-status>${e(s.gpsAlert||labels[s.status]||labels.idle)}</p><p class="gps-precision" data-gps-precision>${s.lastFix?`Précision annoncée : ± ${Math.round(s.lastFix.accuracy)} m`:'Précision indisponible'}</p><details class="gps-details"><summary>Informations GPS</summary><small data-gps-count>${count(p)} points · ${p.segments.length} segments</small><p data-gps-wake>${s.wake==='active'?'Maintien de l’écran allumé demandé.':'Gardez l’écran allumé manuellement.'}</p><p>Distance GPS mesurée · déplacements pendant les coupures inconnus.</p>${ui.notice?`<p role="status">${e(ui.notice)}</p>`:''}<p class="sessions-readonly-note">La recherche, les positions de l’équipe et les messages restent simulés dans ce premier bloc. Aucun tracé fictif n’est superposé ici.</p></details></section><div class="gps-actions">${active?GpsButton('gps','touch-lock','Verrouiller l’écran tactile'):''}${!closed&&t.phase!=='before'&&!s.running?button('gps-resume',active?'Reprendre le GPS':'Activer le GPS'):''}${t.phase==='before'?button('start','Tracer la piste',ui.ready?'':'disabled'):active?button('finish','Terminer la pose de la piste'):t.phase==='finished'?button('in-place','Je suis en place'):ui.selfTrace?button('return-start','Revenir au départ · démarrer la relève'):'<p>✓ Vous êtes en place · pose GPS figée.</p>'}${button('messages',`Messages${ui.unread?' · '+ui.unread:''}`)}</div><details class="gps-tools"><summary>Options terrain</summary><div><div data-local-gps-journal data-segments="${p.segments.length}">${gpsJournal(p,"pose")}</div><a class="button button-dark" href="/">Retour à l’accueil</a></div></details>${GpsTouchLockMarkup()}${ui.messagesOpen?`<div class="tracer-shade"></div><section class="tracer-sheet" role="dialog" aria-modal="true" aria-labelledby="tracer-message-title"><header><h2 id="tracer-message-title">Messages</h2>${button('close-messages','Fermer')}</header><p>Échanges simulés · aucun envoi distant.</p>${(ui.messages||[]).map(m=>`<p><strong>${e(m.sender)}</strong> · ${e(m.text)}</p>`).join('')}<form data-tracer-reply><label for="tracer-reply">Réponse courte mock</label><input id="tracer-reply" name="reply" maxlength="120" required><button type="submit">Répondre</button></form></section>`:''}</section>`;}
export function GpsPoseReport(p,label='Pose'){if(!p)return '';return `<section class="card gps-report"><h2>${e(label)} · GPS réel</h2><p>${(p.distanceM/1000).toFixed(2).replace('.',',')} km · ${clock(p.elapsedMs)} · ${count(p)} points · ${p.segments.length} segments</p><p>Lecture seule · uniquement les points reçus par le téléphone. Les coupures restent séparées.</p>${GpsMapMarkup(p)}</section>`;}
let mounted=[],retainedViews=[];
let observerView=null;
let preferredBase='aerial';
let terrainDetailsVisible=false;
let speedSession=null;
const terrainAttribution='© <a href="https://geoservices.ign.fr/bdtopo">IGN · BD TOPO</a>';
const boundControls=new WeakSet();
const touchGuards=new Map();
export const GPS_BASE_LAYERS=Object.freeze({
 plan:Object.freeze({url:'https://tile.openstreetmap.org/{z}/{x}/{y}.png',maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors'}),
 aerial:Object.freeze({url:'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&FORMAT=image/jpeg&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}',maxZoom:19,attribution:'Photos aériennes © <a href="https://cartes.gouv.fr/rechercher-une-donnee/dataset/IGNF_BD-ORTHO" target="_blank" rel="noopener noreferrer">IGN · BD ORTHO</a>'})
});
const guestPlan=Object.freeze({url:'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&FORMAT=image%2Fpng&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}',maxZoom:19,attribution:'© <a href="https://geoservices.ign.fr/planign">IGN · Plan IGN</a>'});
function syncBaseControls(root,id){for(const button of root?.querySelectorAll?.('[data-gps-layer]')||[])button.setAttribute('aria-pressed',String(button.dataset.gpsLayer===id));if(root)root.dataset.gpsBase=id;}
function mapNotice(row,text){const el=row.root?.querySelector?.('[data-gps-map-status]');if(el)el.textContent=text;}
function syncTerrainDetails(row){
 const button=row.root?.querySelector?.('[data-gps-terrain-details]');
 if(row.readOnly||!button)return;
 row.disposeTerrainDetails?.();
 row.disposeTerrainDetails=null;
 const enabled=row.atlas?row.details:terrainDetailsVisible;
 button.hidden=!!row.atlas&&!['terrain','satellite'].includes(row.choice);
 button.setAttribute('aria-pressed',String(enabled));
 if(!enabled)return;
 const dispose=mountTrackTerrainDetails({
  map:row.map,L:row.L,outlined:row.base==='aerial',
  legend:row.root.querySelector('[data-gps-terrain-legend]')
 });
 row.map.attributionControl?.addAttribution(terrainAttribution);
 row.disposeTerrainDetails=()=>{
  dispose();
  row.map.attributionControl?.removeAttribution(terrainAttribution);
 };
}
let fieldPremium;
export function configureFieldAtlas(check){fieldPremium=check}
const fieldMenus=new WeakMap();
function fieldMenu(root){
 if(!fieldPremium||!['ops','pose','search'].includes(root?.dataset?.gpsKind)||!root.hasAttribute('data-gps-live')||root.hasAttribute('data-gps-follow-session'))return;
 const stage=root.querySelector('.gps-map-stage');
 if(!stage?.querySelector('.gps-layer-picker'))return;
 if(fieldMenus.has(stage))return fieldMenus.get(stage);
 const premium=root.dataset.atlasPremium===undefined?fieldPremium():root.dataset.atlasPremium==='true';
 const key=root.dataset.gpsKind==='ops'?'piste.ops.carto.v1':'piste.coaching.carto.v1';
 const menu={premium,choice:preferred(premium,premium?'satellite':'standard',key)};
 if(!['standard','terrain','satellite','hybrid','night'].includes(menu.choice))menu.choice='standard';
 menu.select=picker(stage,premium,id=>{
  const row=mounted.find(r=>r.root===root);
  menu.choice=id;menu.select(id);
  if(row)fieldBase(row,id);
 },key);
 if(!menu.select)return;
 menu.select(menu.choice);
 fieldMenus.set(stage,menu);
 return menu;
}
function fieldBase(row,choice){
 const menu=row.atlas;
 if(!menu.premium)choice='standard';
 if(row.choice===choice)return;
 const photo=choice==='satellite'||choice==='hybrid';
 const id=photo?'aerial':choice==='terrain'?'terrain':'plan';
 const def=id==='terrain'?{...guestPlan,url:guestPlan.url.replace('MATRIXSET=PM&','MATRIXSET=PM_0_19&')}:GPS_BASE_LAYERS[id];
 const tiles=row.L.tileLayer(def.url,{maxZoom:def.maxZoom,attribution:def.attribution,...(id==='aerial'?retinaTrial.options():{})});
 let old=row.visibleBase;
 if(row.tiles&&row.tiles!==old)row.map.removeLayer(row.tiles);
 row.tiles=tiles;row.base=id;row.choice=menu.choice=choice;
 row.names(photo);menu.select(choice);syncBaseControls(row.root,id);mapNotice(row,'');
 row.details=choice==='hybrid'||choice==='terrain';
 syncTerrainDetails(row);
 const current=()=>row.tiles===tiles&&mounted.includes(row);
 const reveal=()=>{
  if(!current()||row.visibleBase===tiles)return;
  tiles.setOpacity(1);
  if(old){row.map.removeLayer(old);old=null;}
  row.visibleBase=tiles;
 };
 let loaded=0,errors=0;
 tiles.on('tileload',()=>{if(current()){loaded++;delete row.element.dataset.tileError}});
 tiles.on('load',()=>{if(loaded)reveal();else if(current()&&errors&&choice!=='standard')fieldBase(row,'standard')});
 tiles.on('tileerror',()=>{
  if(!current())return;
  row.element.dataset.tileError='true';
  if(++errors<3&&tiles.isLoading?.())return;
  if(loaded)return;
  if(choice!=='standard'){
   fieldBase(row,'standard');mapNotice(row,'Fond indisponible · retour au plan.');
  }else mapNotice(row,'Connexion à vérifier · les points GPS restent conservés.');
 });
 if(old)tiles.setOpacity(0);
 tiles.addTo(row.map);
 if(choice==='night')tiles.getContainer().style.filter='invert(1) hue-rotate(180deg) brightness(.9)';
 if(row.vector){row.map.removeLayer(row.vector);row.vector=null}
 if(choice==='standard')vector(row,current,()=>{reveal();mapNotice(row,'')},()=>mapNotice(row,'Plan classique · rendu vectoriel indisponible.'));
}
function setBase(row,id){
 if(row.atlas)return fieldBase(row,id==='aerial'?'satellite':'standard');
 if(row.base===id)return;
 const def=row.readOnly&&id==='plan'?guestPlan:GPS_BASE_LAYERS[id],old=row.tiles;
 const tiles=row.L.tileLayer(def.url,{maxZoom:def.maxZoom,attribution:def.attribution,...(id==='aerial'?retinaTrial.options():{})});
 let loaded=0,errors=0;
 row.base=id;row.names(id==='aerial');row.tiles=tiles;tiles.addTo(row.map);
 if(old)row.map.removeLayer(old);
 syncBaseControls(row.root,id);mapNotice(row,'');syncTerrainDetails(row);
 tiles.on('tileerror',()=>{
  if(row.tiles!==tiles||!mounted.includes(row))return;
  row.element.dataset.tileError='true';
  errors++;
  if(id==='aerial'&&row.root&&(!row.readOnly||!loaded&&errors>=3)){
   if(!row.readOnly)preferredBase='plan';
   setBase(row,'plan');mapNotice(row,'Vue aérienne indisponible · fond Plan affiché.');
  }else if(id==='plan')mapNotice(row,'Fond indisponible · les points GPS restent conservés.');
 });
 tiles.on('tileload',()=>{if(row.tiles===tiles){loaded++;delete row.element.dataset.tileError;}});
}
export function selectGpsBaseLayer(id){if(!Object.hasOwn(GPS_BASE_LAYERS,id))return false;preferredBase=id;for(const row of mounted)if(row.root)setBase(row,id);return true;}
function openMapFullscreen(root,button){
 const doc=root.ownerDocument,stage=root.querySelector('.gps-map-stage');
 const dialog=doc.createElement('dialog');
 if(!stage||typeof dialog.showModal!=='function')return;
 dialog.className='gps-fullscreen-map';
 dialog.setAttribute('aria-label','Carte en plein écran');
 const close=doc.createElement('button');
 close.type='button';
 close.className='button button-dark gps-close-fullscreen';
 close.textContent='Fermer la carte';
 close.addEventListener('click',()=>dialog.close());
 const placeholder=doc.createComment('map');
 stage.before(placeholder);
 dialog.append(stage,close);
 root.append(dialog);
 const resize=()=>mounted.find(row=>row.root===root)?.map.invalidateSize();
 dialog.addEventListener('close',()=>{
  placeholder.replaceWith(stage);
  dialog.remove();
  resize();
  button.focus();
 },{once:true});
 dialog.showModal();
 resize();
}
function drawPrimaryTrack(row,pose){
 const parts=ranges(pose),hidden=row.hiddenAttempts||new Set();
 const toggle=row.root?.querySelector?.('[data-gps-speed]');
 if(toggle){
  row.speedLayers??=row.L.layerGroup().addTo(row.map);
  row.speedLayers.clearLayers();
  const enabled=speedSession!==null&&speedSession===pose.sessionId;
  toggle.setAttribute('aria-pressed',String(enabled));
  row.root.querySelector('[data-gps-speed-legend]').hidden=!enabled;
  if(enabled){
   const track=parts.length&&hidden.size?{...pose,segments:parts.flatMap((part,i)=>hidden.has(i)?[]:pose.segments.slice(part.first,part.limit))}:pose;
   drawOpsSpeed(row.L,row.speedLayers,track,JSON.parse(toggle.dataset.gpsSpeed));
   return;
  }
 }
 if(parts.length&&!toggle){
  row.speedLayers??=row.L.layerGroup().addTo(row.map);
  row.speedLayers.clearLayers();
 }
 const layer=row.speedLayers||row.layers;
 if(parts.length){drawAttempts(row,pose,layer,parts,hidden);return;}
 for(const segment of pose.segments){let group=segment.length?[segment[0]]:[],state=segment[1]?.trackingState||'active';const draw=()=>{if(group.length>1)row.L.polyline(group.map(x=>[x.latitude,x.longitude]),{pisteTrace:state!=='paused',color:state==='paused'?'#a5adb5':['search','ops'].includes(row.root?.dataset.gpsKind)||row.root?.closest?.('[data-live-role="ops_trace_observer"]')?'#62c6e5':row.root?.dataset.gpsKind==='pose'?'#ff405d':'#63ff70',weight:4,...(state==='paused'?{dashArray:'5 7'}:{})}).addTo(layer);};for(let i=1;i<segment.length;i++){const next=segment[i].trackingState||'active';if(next!==state){draw();group=[segment[i-1]];state=next;}group.push(segment[i]);}draw();}
}
function bindMapControls(root){if(!root||boundControls.has(root))return;boundControls.add(root);syncBaseControls(root,preferredBase);
 const panel=root.querySelector?.('.gps-touch-lock-panel'),unlockButton=root.querySelector?.('[data-gps-touch-unlock]'),keyboard=root.querySelector?.('[data-gps-touch-keyboard]');
 let inert=[],cancelHold=()=>{};
 const realOps=root.dataset?.gpsKind==='ops';
 const note=code=>{if(realOps)root.dispatchEvent(new CustomEvent('ops-guard-event',{detail:code,bubbles:true}));};
 const guard=panel?createGpsTouchGuard({onLock:()=>{if(!panel.hidden)return;note('screen_locked');inert=[...root.children].filter(el=>el!==panel).map(el=>[el,el.inert]);for(const [el] of inert)el.inert=true;panel.hidden=false;unlockButton.focus();},onUnlock:()=>{note("unlock_ok");cancelHold();panel.hidden=true;for(const [el,value] of inert)el.inert=value;root.querySelector('[data-gps="touch-lock"]')?.focus();root.dispatchEvent?.(new Event('gps-touch-unlocked',{bubbles:true}));}}):null;
 if(guard){touchGuards.set(root,guard);if(realOps)cancelHold=bindOpsGpsUnlock(panel,guard,note);
 else{cancelHold=bindGpsTouchUnlock(unlockButton,guard);keyboard.addEventListener('click',event=>{if(event.detail===0)guard.unlock();});}}
 root.addEventListener?.('click',event=>{
  const attemptChoice=event.target.closest?.('[data-attempt-toggle]');
  if(attemptChoice){
   const row=mounted.find(item=>item.root===root&&item.pose);
   if(row){
    row.hiddenAttempts??=new Set();
    const i=Number(attemptChoice.dataset.attemptToggle);
    if(attemptChoice.checked)row.hiddenAttempts.delete(i);else row.hiddenAttempts.add(i);
    drawPrimaryTrack(row,row.pose);
   }
   return;
  }
  if(event.target.closest?.('[data-gps-speed]')){
   const row=mounted.find(item=>item.root===root&&item.pose?.sessionId);
   if(row){
    speedSession=speedSession===row.pose.sessionId?null:row.pose.sessionId;
    drawPrimaryTrack(row,row.pose);
   }
   return;
  }

  if(event.target.closest?.('[data-gps-terrain-details]')&&mounted.some(row=>row.root===root&&!row.readOnly)){
   const field=mounted.find(r=>r.root===root&&r.atlas);
   if(field){if(field.atlas.premium&&['terrain','satellite'].includes(field.choice)){field.details=!field.details;syncTerrainDetails(field)}return}
   terrainDetailsVisible=!terrainDetailsVisible;
   for(const row of mounted)syncTerrainDetails(row);
   return;
  }
  const expand=event.target.closest?.('[data-gps-expand-map]');if(expand){openMapFullscreen(root,expand);return;}const center=event.target.closest?.('[data-gps-center]'),choice=event.target.closest?.('[data-gps-layer]'),lock=event.target.closest?.('[data-gps="touch-lock"]');if(lock){guard?.lock();return;}if(center){if(root.dataset?.gpsFollowSession&&observerView?.id===root.dataset.gpsFollowSession)observerView.following=true;centerGpsMap(root);return;}if(choice){selectGpsBaseLayer(choice.dataset.gpsLayer);syncBaseControls(root,preferredBase);const picker=choice.closest('.gps-layer-picker');if(picker)picker.open=false;}});
}
export function destroyGpsMaps({preserveView=false}={}){retainedViews=preserveView?mounted.filter(row=>row.position&&row.root?.dataset.gpsSessionId&&row.map.getCenter).map(row=>({id:row.root.dataset.gpsSessionId,kind:row.root.dataset.gpsKind,center:row.map.getCenter(),zoom:row.map.getZoom()})):[];for(const guard of touchGuards.values())guard.dispose();touchGuards.clear();for(const row of mounted){row.disposeTerrainDetails?.();row.corridor?.dispose();row.resizeObserver?.disconnect();row.map.remove();}mounted=[];}
export function mountedGpsMap(element){return mounted.find(row=>row.element===element);}
// Compare the complete observer payload, including marker visibility. A track
// can change in the middle even if its length and last fix are identical.
function observerInputs(element,root){
 const data=element.dataset,view=root.dataset;
 return [data.gpsPose,data.gpsReference,data.gpsPlanned,data.gpsEvents,
  view.gpsFollowSession,view.gpsKind,view.gpsTracerMarker,view.observerConductorMarker,
  view.gpsSessionId,view.gpsCorridorAllowed,view.gpsCorridorBasis,view.gpsCorridorWeather,
  view.gpsCorridorHistory,view.gpsCorridorReview,view.gpsCorridorGuestSource];
}
export function mountGpsMaps({document=globalThis.document,L=globalThis.L,livePose=null,lastFix=null,ResizeObserver=globalThis.ResizeObserver,readOnly=false,allowMapNavigation=false,guestPreview=false}={}){if(!document)return;const containers=[...document.querySelectorAll('[data-gps-map]')];
 const followRoot=containers.map(el=>el.closest('[data-gps-follow-session]')).find(Boolean);
 const followId=followRoot?.dataset.gpsFollowSession;
 if(observerView?.id!==followId)observerView=followId?{id:followId,following:true}:null;
 const oldObserver=mounted.find(row=>row.root?.dataset.gpsFollowSession===followId&&row.root?.dataset.gpsFollowSession);
 if(observerView&&!observerView.following&&oldObserver&&!containers.includes(oldObserver.element)){
  observerView.center=oldObserver.map.getCenter();observerView.zoom=oldObserver.map.getZoom();
 }
for(const [root,guard] of touchGuards)if(!containers.some(el=>el.closest('[data-gps-live]')===root)){guard.dispose();touchGuards.delete(root);}for(const row of [...mounted])if(!containers.includes(row.element)){row.disposeTerrainDetails?.();row.corridor?.dispose();row.resizeObserver?.disconnect();row.map.remove();mounted=mounted.filter(x=>x!==row);}for(const element of containers){
 let row=mounted.find(r=>r.element===element);
 const reader=element.closest('[data-real-map-reader]');
 const inputs=L&&reader&&reader===followRoot&&followId&&!element.closest('[data-gps-live]')&&!guestPreview
  ?observerInputs(element,reader):null;
 if(inputs&&row?.root===reader&&row.L===L&&row.readOnly===readOnly&&row.observerInputs&&
    inputs.every((value,i)=>value===row.observerInputs[i])){
  // Weather can evolve independently of the track.
  void row.corridor?.update();
  continue;
 }
 if(row)row.observerInputs=null;
 let p;try{p=livePose&&element.closest('[data-gps-live]')?livePose:JSON.parse(element.dataset.gpsPose);}catch{continue;}const root=element.closest('[data-gps-live]')||element.closest('[data-real-map-reader]');if(!readOnly)bindMapControls(root);const atlas=!readOnly&&!guestPreview&&fieldMenu(root);const points=p.segments.flat(),position=lastFix&&element.closest('[data-gps-live]')?lastFix:points.at(-1);let reference=null,planned=null;try{reference=JSON.parse(element.dataset.gpsReference||'null');planned=JSON.parse(element.dataset.gpsPlanned||'null');}catch{}const center=position||reference?.segments?.[0]?.[0]||planned?.segments?.[0]?.[0]||(element.dataset.localPhotoCenter?JSON.parse(element.dataset.localPhotoCenter):null)||(guestPreview?{latitude:46.7,longitude:2.4}:null);if(!center){element.textContent=element.dataset.gpsWaiting||'En attente de la première position GPS. Vérifiez la localisation puis reprenez le GPS.';continue;}if(!L){element.textContent='Fond de carte indisponible. Les points GPS restent conservés.';continue;}if(!row){element.textContent='';const instance=L.map(element,{attributionControl:true,zoomControl:!root&&!readOnly,...navOptions(!readOnly||allowMapNavigation),...(readOnly&&!allowMapNavigation?{dragging:false,scrollWheelZoom:false,doubleClickZoom:false,boxZoom:false,keyboard:false,touchZoom:false}:{})}).setView([center.latitude,center.longitude],position||reference?.segments?.length||planned?.segments?.length?17:6);const retained=retainedViews.find(v=>v.id===root?.dataset.gpsSessionId&&v.kind===root?.dataset.gpsKind);if(retained)instance.setView(retained.center,retained.zoom);row={element,root,map:instance,L,readOnly,layers:L.layerGroup().addTo(instance)};row.names=navigation(instance,L,root?.dataset.gpsFollowSession||root?.dataset.gpsSessionId||p.sessionId);if(atlas){row.atlas=atlas;fieldBase(row,atlas.choice)}else setBase(row,guestPreview||root?.dataset.gpsDefaultBase==='aerial'?'aerial':root?preferredBase:'plan');if(ResizeObserver){row.resizeObserver=new ResizeObserver(()=>{if(mounted.includes(row))instance.invalidateSize()});row.resizeObserver.observe(element);}mounted.push(row);
 if(!readOnly&&root?.dataset.coachingHeading)row.heading=createCoachingHeading(instance,root);
 if(root===followRoot&&observerView){
  if(!observerView.following&&observerView.center)instance.setView(observerView.center,observerView.zoom,{animate:false});
  const stopFollowing=()=>{if(observerView?.id===followId)observerView.following=false;};
  instance.on?.('dragstart',stopFollowing);
  instance.on?.('zoomstart',()=>{if(!instance.touchGestures?._active)stopFollowing()});
 }
 if(root!==followRoot&&root?.matches?.('[data-real-map-reader]')||!retained&&root?.matches?.('.shared-terrain')&&!points.length&&[...(reference?.segments||[]).flat(),...(planned?.segments||[]).flat()].length>1){const coordinates=[...points,...(reference?.segments||[]).flat(),...(planned?.segments||[]).flat()].map(p=>[p.latitude,p.longitude]);if(coordinates.length>1)instance.fitBounds?.(coordinates,{padding:[24,24],maxZoom:17,...(root?.matches?.('.shared-terrain,[data-real-map-reader]')?{animate:false}:{})});}}if(root?.dataset.gpsKind==='pose'&&p.phase==='active'&&position&&!row.startupPositionCentered){row.startupPositionCentered=true;row.map.setView([position.latitude,position.longitude],17,{animate:false});}row.heading?.update();row.layers.clearLayers();row.localLayer?.clearLayers();row.localRevision=null;row.pose=p;row.reference=reference;row.planned=planned;if(row.root!==root||root?.dataset.gpsCorridorAllowed!=='true'){row.corridor?.dispose();row.corridor=null;}row.root=root;if(root?.dataset.gpsCorridorAllowed==='true'&&!row.corridor)row.corridor=createGpsCorridorController({root,map:row.map,L,automaticAuthorized:true,...(readOnly?{storage:null}:{}),getSource:()=>{
 const actual=root.dataset.gpsKind==='search'&&root.dataset.gpsCorridorGuestSource!=='primary'?row.reference:row.pose;
 if(!row.planned||root.dataset.gpsCorridorAllowed!=='true'||!['pose','search'].includes(root.dataset.gpsKind)||root.dataset.gpsCorridorGuestSource||root.dataset.gpsCorridorReview==='true'||actual?.segments?.some(s=>s.length>1))return actual;
 return {...row.planned,illustrative:true};
}});void row.corridor?.update();for(const segment of planned?.segments||[])if(segment.length>1)L.polyline(segment.map(x=>[x.latitude,x.longitude]),{pisteTrace:true,color:'#63ff70',weight:3}).addTo(row.layers);drawRouteEndpointMarkers(L,row.layers,planned);for(const segment of reference?.segments||[])if(segment.length>1)L.polyline(segment.map(x=>[x.latitude,x.longitude]),{pisteTrace:true,color:reference?.provenance==='prepared-geographic'?'#63ff70':['search','ops'].includes(root?.dataset.gpsKind)?'#ff405d':'#62c6c7',weight:3}).addTo(row.layers);drawPrimaryTrack(row,p);let events=[];try{events=JSON.parse(element.dataset.gpsEvents||'[]');}catch{}for(const event of Array.isArray(events)?events:[])if(event.point?.space==='wgs84'&&Number.isFinite(event.point.latitude)&&Number.isFinite(event.point.longitude)){
 if(event.type==='traceur-photo'&&L.marker&&L.divIcon){
  const time=new Date(event.createdAt).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
  L.marker([event.point.latitude,event.point.longitude],{
   icon:L.divIcon({className:'field-photo-pin',html:'<span aria-hidden="true">📷</span>',iconSize:[34,34],iconAnchor:[17,17]}),
   title:'Photo du traceur',keyboard:true,zIndexOffset:1200
  }).bindPopup(`Photo du traceur · ${time} · précision GPS ± ${Math.round(event.point.accuracy)} m`).addTo(row.layers);
 }else L.circleMarker([event.point.latitude,event.point.longitude],{radius:5,color:'#efbf65',fillColor:'#efbf65',fillOpacity:.95}).addTo(row.layers);
 }
 row.liveDot=row.liveAccuracy=row.liveBadge=null;
 if(position){row.liveDot=L.circleMarker([position.latitude,position.longitude],{radius:7,color:['search','ops'].includes(root?.dataset.gpsKind)?'#62c6e5':root?.dataset.gpsKind==='pose'?'#ff405d':'#63ff70',fillOpacity:.9}).addTo(row.layers);row.liveAccuracy=L.circle([position.latitude,position.longitude],{radius:position.accuracy,color:'#62c6c7',weight:1,fillOpacity:.08}).addTo(row.layers);}drawRouteEndpointMarkers(L,row.layers,reference);drawRouteEndpointMarkers(L,row.layers,breaks(p).length?{...p,showStart:false}:p);if((root?.dataset.observerConductorMarker==='true'||['ops','search'].includes(root?.dataset.gpsKind))&&points.length&&L.marker&&L.divIcon){const current=points.at(-1),beacon=departureColor(breaks(p).length);
 const pulse=(root.dataset.gpsFollowSession||root.dataset.gpsRunning==='true')&&!['finished','stopped','paused'].includes(p.phase);
 row.liveBadge=L.marker([current.latitude,current.longitude],{icon:L.divIcon({className:'gps-conductor-marker',html:'<span class="gps-conductor-badge" '+(pulse?'data-pulse':'')+' aria-label="Dernière position du conducteur">C</span>',iconSize:[36,36],iconAnchor:[18,18]}),title:'Conducteur · dernière position GPS reçue',zIndexOffset:1200,keyboard:true}).addTo(row.layers);
 row.liveBadge?.getElement?.()?.style?.setProperty('--beacon',beacon);
 }const tracerMarker=root?.dataset.gpsTracerMarker;
 if(tracerMarker&&L.marker&&L.divIcon){
  const last=(tracerMarker==='primary'?p:reference)?.segments.flat().at(-1);
  if(last){const badge=L.marker([last.latitude,last.longitude],{
   icon:L.divIcon({className:'gps-tracer-marker',html:'<span class="gps-conductor-badge" aria-hidden="true">T</span>',iconSize:[36,36],iconAnchor:[18,18]}),
   title:'Traceur · dernière position GPS enregistrée',keyboard:true,zIndexOffset:1100
  }).addTo(row.layers);if(tracerMarker==='primary')row.liveBadge=badge;}
 }
 row.observerInputs=inputs;
 row.position=position;row.contextCenter=center;if(root===followRoot&&observerView?.following&&!row.map.touchGestures?._active&&position)row.map.panTo?.([position.latitude,position.longitude],{animate:false});}}
export function centerGpsMap(root=null){for(const row of mounted)if(!root||row.root===root){if(row.heading?.recenter())continue;if(!row.position&&!row.root?.matches?.('[data-real-map-reader]'))continue;const point=row.position||row.contextCenter,zoom=row.map.getZoom();row.map.setView([point.latitude,point.longitude],row.root&&!row.root.matches?.('[data-real-map-reader]')?Math.max(17,zoom):zoom);}}
export function refreshLocalGpsBanner(root,track,now=Date.now()){
 const warning=root?.querySelector('[data-gps-continuity]');
 if(!warning)return;
 const text=root.dataset.gpsPhase==='active'?trackGpsAlert(track,now):'';
 if(warning.textContent!==text)warning.textContent=text;
 warning.hidden=!text;
}
export function refreshGpsScreen(p,status,{document=globalThis.document,now=Date.now()}={}){
 refreshLocalGpsBanner(document.querySelector('[data-gps-live]'),p,now);
 const log=document.querySelector('[data-local-gps-journal]');
 if(log&&log.dataset.segments!==String(p.segments.length)){
  log.dataset.segments=String(p.segments.length);
  log.innerHTML=gpsJournal(p,log.closest('[data-gps-kind="search"]')?'search':'pose');
 }
 const set=(selector,value)=>{const el=document.querySelector(selector);if(el)el.textContent=value;};set('[data-gps-distance]',`${(p.distanceM/1000).toFixed(2).replace('.',',')} km`);set('[data-gps-clock]',clock(p.phase==='active'?Math.max(p.elapsedMs,now-p.startedAt):p.elapsedMs));set('[data-gps-status]',status.gpsAlert||labels[status.status]||labels.idle);set('[data-gps-precision]',status.lastFix?`Précision annoncée : ± ${Math.round(status.lastFix.accuracy)} m`:'Précision indisponible');set('[data-gps-count]',`${count(p)} points · ${p.segments.length} segments`);set('[data-gps-wake]',status.wake==='active'?'Maintien de l’écran allumé demandé.':'Gardez l’écran allumé manuellement.');mountGpsMaps({document,livePose:p,lastFix:status.lastFix});}
