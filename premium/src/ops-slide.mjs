// Only display state survives an OPS rerender. No position or mission content is stored.
let last={};
const titles=['Progression','Météo','Binôme','Analyse','Repères'];
const qty=(n,u)=>Number.isFinite(n)?n.toLocaleString('fr-FR',{maximumFractionDigits:1})+u:'—';
const time=t=>Number.isFinite(t)?new Date(t).toLocaleString('fr-FR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'';
export function mountOpsSlide(root,v,weather){
 const actions=root?.querySelector(':scope > .gps-actions');
 if(!actions||!v||!['active','paused'].includes(v.trackingState)||root.querySelector('.ops-slide'))return;
 const state=last.id===v.id?last:(last={id:v.id,level:0,page:0});
 const sheet=document.createElement('section');
 sheet.className='ops-slide';
 sheet.setAttribute('aria-label','Informations de piste');
 sheet.innerHTML=`<button type="button" class="ops-grip"><span>Suivi de piste</span><b></b></button>
 <div class="ops-body"><div class="ops-tabs">${titles.map((t,i)=>`<button type="button" data-page="${i}">${t}</button>`).join('')}</div>
 <div class="ops-pages">${titles.map(t=>`<div class="ops-page" role="group" aria-label="${t}"></div>`).join('')}</div></div>`;
 actions.before(sheet);
 const grip=sheet.firstElementChild,body=sheet.lastElementChild,rail=body.lastElementChild;
 const tabs=[...body.querySelectorAll('button')],pages=[...rail.children];
 function add(i,label,value,extra=false){
  const row=document.createElement('div'),name=document.createElement('span'),val=document.createElement('strong');
  if(extra)row.className='ops-extra';
  name.textContent=label;val.textContent=value||'—';row.append(name,val);pages[i].append(row);return val;
 }
 const distance=add(0,'Distance',''),duration=add(0,'Temps actif','');
 add(0,'État',v.trackingState==='paused'?'En pause':'En piste',true);
 add(0,'Disparition',time(Date.parse(v.time?.disappearanceAt)),true);
 if(weather){
  add(1,'Vent',qty(weather.wind_speed_kmh,' km/h')+' · '+qty(weather.wind_direction_deg,'°'));
  add(1,weather.manual?'Saisie manuelle':'Modèle météo',time(weather.observedAt));
  add(1,'Température',qty(weather.temperature_c,' °C'),true);
  add(1,'Humidité',qty(weather.humidity_pct,' %'),true);
  add(1,'Rafales',qty(weather.wind_gusts_kmh,' km/h'),true);
 }else add(1,'Météo','Aucun relevé enregistré');
 add(2,'Conducteur',v.handlerName);add(2,'Chien',v.dogName);
 add(2,'Mission','Pistage opérationnel',true);
 const speed=add(3,'Vitesse moyenne',''),precision=add(3,'Précision GPS','');
 const segments=add(3,'Segments GPS','',true);
 const events=v.events||[];
 add(4,'Repères',String(events.length));
 const marker=document.createElement('button');marker.type='button';marker.dataset.ops='events';marker.textContent='Ouvrir les repères';pages[4].append(marker);
 for(const event of events.slice(-10).reverse())add(4,event.type,event.note||'Sans note',true);
 let latest;
 sheet.tick=elapsed=>{if(latest)sheet.update(latest.track,elapsed,latest.fix)};
 sheet.update=(track,elapsed,fix)=>{
  latest={track,fix};
  const d=track?.distanceM;
  distance.textContent=qty(d,' m');
  duration.textContent=root.querySelector('[data-operational-chrono]')?.textContent||'—';
  speed.textContent=qty(elapsed>0?d*3600/elapsed:null,' km/h');
  precision.textContent=fix&&Math.abs(Date.now()-fix.timestamp)<15000?qty(fix.accuracy,' m'):'Indisponible';
  segments.textContent=String(track?.segments?.length||0);
 };
 function select(i,move=true){
  state.page=Math.max(0,Math.min(4,i));
  tabs.forEach((t,j)=>t.setAttribute('aria-pressed',String(j===state.page)));
  if(move)rail.scrollLeft=rail.clientWidth*state.page;
 }
 function size(n){
  state.level=Math.max(0,Math.min(2,n));sheet.dataset.size=state.level;
  body.hidden=!state.level;
  grip.setAttribute('aria-expanded',String(!!state.level));
  grip.lastElementChild.textContent=['Ouvrir ↑','Agrandir ↑','Réduire ↓'][state.level];
  if(state.level)select(state.page);
 }
 let start=null,swiped=false;
 grip.onpointerdown=e=>{if(!e.isPrimary)return;start=e.clientY;swiped=false;grip.setPointerCapture(e.pointerId)};
 grip.onpointercancel=()=>{start=null};
 grip.onpointerup=e=>{
  if(start===null)return;
  const delta=start-e.clientY;start=null;
  if(Math.abs(delta)>20){swiped=true;size(state.level+Math.sign(delta))}
 };
 grip.onclick=e=>{if(!swiped||!e.detail)size((state.level+1)%3);swiped=false};
 tabs.forEach((t,i)=>t.onclick=()=>select(i));
 rail.onscroll=()=>{if(rail.clientWidth)select(Math.round(rail.scrollLeft/rail.clientWidth),false)};
 sheet.onkeydown=e=>{if(e.key==='Escape'){size(0);grip.focus()}};
 size(state.level);
}
