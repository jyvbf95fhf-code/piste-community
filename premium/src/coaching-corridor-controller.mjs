import {terrainPanel} from './corridor-terrain-panel.mjs';
import {windSamples} from './corridor-wind-history.mjs';
import {selectCorridorWeather} from './session-weather-history.mjs';
import {buildGpsCorridor,corridorPoseSegments,applyWeatherCorrection,cleanCorridorWeather,CORRIDOR_WEATHER_FIELDS} from './coaching-corridor-model.mjs';
import {createCorridorWeatherService} from './coaching-corridor-weather.mjs';
let sharedWeather;
function browserStorage(){try{return globalThis.localStorage;}catch{return null;}}
function defaultWeather(){return sharedWeather??=createCorridorWeatherService({storage:browserStorage()});}
const labels={hidden:'Couloir masqué dans ce mode aveugle.',off:'Couloir désactivé.', 'age-unavailable':'Heure de disparition ou de dernier contact inconnue · renseignez-la dans Options terrain.', 'pose-unavailable':'Pose GPS autorisée indisponible · au moins deux points horodatés sont nécessaires.', 'weather-unavailable':'Vent indisponible · récupération automatique ou correction manuelle nécessaire.'};
export function createGpsCorridorController({root,map,L,getSource,weatherService=defaultWeather(),automaticAuthorized=false,clock=Date.now,storage=browserStorage(),schedule=setInterval,cancel=clearInterval}={}){
 const sessionId=root?.dataset?.gpsSessionId||getSource()?.sessionId,key='piste-v2-corridor:'+sessionId+(root.dataset.gpsCorridorReview==='true'?':archive':'');
 let windHistory=[];
 let enabled=true,manual=null,automatic=null,disposed=false,busy=false,generation=0;
 try{const saved=JSON.parse(storage?.getItem(key)||'null');if(saved?.version===1){enabled=saved.enabled!==false;manual=saved.manual?.manual===true?cleanCorridorWeather(saved.manual):null;}}catch{}
 let pane;
 if(map.createPane){pane='gpsCorridor';const p=map.getPane?.(pane)||map.createPane(pane);if(p?.style)p.style.zIndex='390';}
 const layer=L.layerGroup().addTo(map),form=()=>root.querySelector?.('[data-corridor-form]');
 const allowed=()=>root.dataset.gpsCorridorAllowed==='true';
 const historicalReview=()=>root.dataset.gpsCorridorReview==='true';
 const alive=()=>!disposed&&root.isConnected!==false;
 const save=()=>{try{if(sessionId)storage?.setItem(key,JSON.stringify({version:1,enabled,manual}));}catch{}};
 const text=value=>{const target=root.querySelector?.('[data-corridor-status]');if(target)target.textContent=value;};
 const coaching=()=>allowed()&&!root.dataset.gpsCorridorGuestSource&&root.dataset.gpsCorridorBasis!=='ops-recorded-path'&&['pose','search'].includes(root.dataset.gpsKind);
 const panel=coaching()?terrainPanel(root,paint,()=>alive()&&coaching()&&enabled):null;
 function paint(){
  if(!alive())return;
  const referenceAt=root.dataset.gpsCorridorReferenceAt||null,ops=root.dataset.gpsCorridorBasis==='ops-recorded-path',ageMissing=ops&&(!referenceAt||!Number.isFinite(Date.parse(referenceAt))||Date.parse(referenceAt)>clock());
  const source=getSource(),reviewAt=source?.segments?.flat().at(-1)?.timestamp;let history=[],snapshot=null;
  try{history=JSON.parse(root.dataset.gpsCorridorHistory||'[]');snapshot=JSON.parse(root.dataset.gpsCorridorWeather||'null');}catch{}
  const archived=historicalReview()?selectCorridorWeather(history,reviewAt,snapshot):null;
  const recorded=ops||root.dataset.gpsCorridorGuestSource?selectCorridorWeather([],reviewAt,snapshot):null;
  const liveWeather=manual||recorded||(automatic&&{...automatic,windHistory});
  const terrain=coaching()?panel?.profile():null;
  const result=historicalReview()?buildGpsCorridor({pose:source,terrain,weather:archived,allowed:allowed(),enabled,now:Number.isFinite(reviewAt)?reviewAt+1000:clock()}):ageMissing&&!recorded&&allowed()&&enabled?{state:'age-unavailable',features:[],weather:null,confidence:null}:buildGpsCorridor({pose:source,terrain,weather:liveWeather,allowed:allowed(),enabled,now:recorded&&!manual?reviewAt+1000:clock(),referenceAt:ops?referenceAt:null});layer.clearLayers();
  panel?.update(source,coaching()&&result.state==='available');
  if(result.state==='available')for(const feature of result.features){
   for(const [boundary,opacity] of [['outerBoundary',.045],['innerBoundary',.09]])L.polygon(feature[boundary].map(p=>[p.lat,p.lon]),{...(pane?{pane}:{}),stroke:false,fillColor:'#bca7ef',fillRule:'nonzero',fillOpacity:opacity,interactive:false}).addTo(layer);
  }
  const historicalAvailable=historicalReview()&&buildGpsCorridor({pose:source,weather:archived,allowed:allowed(),enabled:true,now:Number.isFinite(reviewAt)?reviewAt+1000:clock()}).state==='available';
  const toggle=root.querySelector?.('[data-corridor-toggle]');if(toggle){toggle.disabled=!allowed()||historicalReview()&&!historicalAvailable;toggle.setAttribute('aria-pressed',String(enabled&&result.state==='available'));toggle.textContent=historicalReview()&&!historicalAvailable?'Météo historique indisponible':enabled?'Masquer le couloir':'Afficher le couloir';}
  const summary=root.querySelector?.('[data-corridor-summary]');if(summary){summary.setAttribute('aria-label',result.state==='available'?'Couloir olfactif estimé · actif':'Couloir olfactif estimé');summary.dataset.active=String(result.state==='available');}
  const current=historicalReview()?archived:manual||recorded||automatic;
  if(result.state==='available'){
   const combined=result.features.filter(f=>f.windSummary).length;
   const basis=combined===0?'Vent ponctuel':combined===result.features.length?'Vents pondérés dans le temps':'Vents pondérés selon la couverture';
   const confidence={high:'élevée',medium:'moyenne',low:'faible'}[result.confidence];
   const hour=Number.isFinite(current.observedAt)?new Date(current.observedAt).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'}):'heure inconnue';
   text(`${result.features.some(f=>f.geometry.terrainDriftM)?'Simulation terrain · ':''}Couloir ${source?.illustrative?'illustratif · tracé préparé, âge simulé':historicalReview()?'historique estimé':'estimé'} · qualité des données ${confidence}. ${current.source==='Correction manuelle'?'Correction manuelle':'Météo modélisée · Open-Meteo'} · ${hour}${result.weather.stale?' · donnée ancienne':''}. ${basis} · relevé de ${current.wind_direction_deg}° · ${current.wind_speed_kmh} km/h.${ops?' Calcul autour du trajet GPS du binôme ; trajectoire de la personne recherchée inconnue.':''}`);
  }else if(historicalReview()){text(!allowed()?labels.hidden:!enabled?'Couloir historique masqué.':archived?'Couloir historique indisponible : le relevé archivé ne contient pas de vent exploitable pour cette pose.':'Couloir historique indisponible : aucun relevé de vent exploitable et daté de la séance n’est archivé. La pose GPS reste consultable.');}
  else text(result.state==='weather-unavailable'&&!automaticAuthorized?'Météo automatique inactive · renseignez les conditions manuellement.':labels[result.state]);
  const f=form();if(f){f.hidden=!allowed()||historicalReview();if(!f.contains?.(root.ownerDocument?.activeElement))for(const input of f.querySelectorAll?.('[data-corridor-field]')||[])input.value=current?.[input.name]??'';}
  return result;
 }
 async function update(){
  if(!alive())return;
  const displayed=paint();if(!enabled)return;const source=getSource(),segments=allowed()?corridorPoseSegments(source,clock()):[];
  if(historicalReview()||!automaticAuthorized||!allowed()||!enabled||manual||!segments.length||busy||root.dataset.gpsCorridorGuestSource&&displayed?.state==='available'&&!automatic)return;
  busy=true;const ticket=++generation;if(!automatic)text('Récupération de la météo…');
  try{const weather=await weatherService.get({latitude:segments[0][0].lat,longitude:segments[0][0].lon});if(alive()&&ticket===generation&&allowed()){automatic=weather;
   windHistory=windSamples([...windHistory,weather],clock());
   paint();}}
  catch{if(alive()&&ticket===generation)paint();}finally{busy=false;}
 }
 function setEnabled(value){if(!allowed())return;enabled=!!value;save();paint();if(enabled)void update();}
 function correct(patch){if(historicalReview()||!alive()||!allowed())throw Error('Correction non autorisée dans cette vue.');manual=applyWeatherCorrection(manual||automatic,patch,clock());save();paint();}
 async function useAutomatic(){if(!allowed()||historicalReview())return;manual=null;save();paint();await update();}
 const click=event=>{
  const button=event.target.closest?.('[data-corridor-toggle]');
  if(button&&!button.disabled&&allowed()){
   setEnabled(!enabled);
   const picker=button.closest?.('.gps-corridor-picker');
   if(picker){
    picker.open=false;
    picker.querySelector?.('[data-corridor-summary]')?.focus?.({preventScroll:true});
   }
  }else if(event.target.closest?.('[data-corridor-auto]'))void useAutomatic();
 };
 const submit=event=>{const f=event.target.closest?.('[data-corridor-form]');if(!f)return;event.preventDefault();try{const patch=Object.fromEntries([...f.querySelectorAll('[data-corridor-field]')].map(input=>[input.name,input.value]));correct(patch);}catch(error){text(error.message);}};
 root.addEventListener?.('click',click);root.addEventListener?.('submit',submit);
 const timer=schedule(()=>{void update();},60000);
 return {update,setEnabled,correct,useAutomatic,weather:()=>automatic,dispose(){panel?.remove();disposed=true;generation++;cancel(timer);layer.clearLayers();layer.remove?.();root.removeEventListener?.('click',click);root.removeEventListener?.('submit',submit);}};
}
