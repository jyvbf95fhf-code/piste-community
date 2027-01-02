import {ranges,drawAttempts,conductorPin} from './ops-departures.mjs';
import {retinaTrial} from './retina-trial.mjs';
import {navigation,navOptions} from './creator-atlas.mjs';
import {GPS_BASE_LAYERS} from './coaching-gps-screen.mjs';
const mounted=new Map();
const boundExpand=new WeakSet();
let overlay=null;
let escapeHandler=null;
function paint(element,L,geometry,{fullscreen=false}={}){
 const map=L.map(element,{...navOptions(),scrollWheelZoom:fullscreen,zoomControl:true});
 const layer=GPS_BASE_LAYERS.aerial;
 let tiles=L.tileLayer(layer.url,{maxZoom:layer.maxZoom,attribution:layer.attribution,...retinaTrial.options()}).addTo(map);
 const bounds=[];
 const searchBounds=[];
 // Use only explicitly shared restart boundaries. Pauses are separate lines
 // within the same attempt. An older publication keeps its original D/A.
 const offsets=geometry.departures;
 const split=Array.isArray(offsets)&&offsets.length&&offsets.every((n,i)=>
   Number.isSafeInteger(n)&&n>(offsets[i-1]??0)&&n<geometry.segments?.length);

 for(const [segments,color] of [[geometry.plannedSegments,'#63ff70'],[geometry.poseSegments,'#ef635c'],[geometry.segments,'#36c9f4']]){
  if(split&&segments===geometry.segments){
   const pose={segments:segments.map(s=>s.map(p=>({latitude:p.y,longitude:p.x}))),
    departures:offsets.map(index=>({index}))};
   const parts=ranges(pose);
   drawAttempts({L},pose,map,parts,new Set());
   for(const segment of segments)for(const p of segment){
    const xy=[p.y,p.x];bounds.push(xy);searchBounds.push(xy);
   }
   const last=pose.segments.at(-1).at(-1);
   conductorPin(L,map,last,parts.length-1);
   continue;
  }
  for(const segment of segments||[]){
   const coords=segment.filter(p=>Number.isFinite(p.y)&&Number.isFinite(p.x)).map(p=>[p.y,p.x]);
   if(coords.length<2)continue;
   L.polyline(coords,{pisteTrace:true,color,weight:segments===geometry.plannedSegments?7:5,...(segments===geometry.plannedSegments?{dashArray:'10 6'}:{})}).addTo(map);
   bounds.push(...coords);
   if(segments===geometry.segments)searchBounds.push(...coords);
  }
 }
 // Reuse only corridor polygons explicitly included in the shared publication.
 // No synthetic wind or reconstructed scent is generated for viewers.
 for(const polygon of geometry.corridor?.polygons||[]){
  if(!Array.isArray(polygon)||polygon.length<3)continue;
  const coords=polygon.filter(p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y)&&Math.abs(p.x)<=180&&Math.abs(p.y)<=90).map(p=>[p.y,p.x]);
  if(coords.length<3)continue;
  L.polygon(coords,{color:'#bca7ef',weight:1,opacity:.45,fillColor:'#bca7ef',fillRule:'nonzero',fillOpacity:.13,interactive:false}).addTo(map);
 }
 // A single start/end marker for the entire shared trace, not one per segment.
 if(bounds.length){
  const endpoint=(point,label,color,title)=>L.marker(point,{icon:L.divIcon({className:'community-route-marker',html:`<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36" role="img" aria-label="${title}"><circle cx="18" cy="18" r="15" fill="#071912" stroke="${color}" stroke-width="4"/><text x="18" y="25" text-anchor="middle" font-family="system-ui,sans-serif" font-weight="800" font-size="20" fill="#fff">${label}</text></svg>`,iconSize:[36,36],iconAnchor:[18,18]}),title,keyboard:true,zIndexOffset:1000}).addTo(map).bindTooltip(title);
  if(!split)endpoint((searchBounds.length?searchBounds:bounds)[0],'D','#38e76a','Départ');
  if(!split)endpoint((searchBounds.length?searchBounds:bounds).at(-1),'A','#e76b71',searchBounds.length?'Fin de conduite':'Fin de pose');
  map.fitBounds(bounds,{padding:split?[46,55]:[24,24],maxZoom:17});
 }
 const names=bounds.length?navigation(map,L):()=>{};names(true);
 const switchLayer=id=>{const next=GPS_BASE_LAYERS[id];if(!next)return;names(id==='aerial');const newTiles=L.tileLayer(next.url,{maxZoom:next.maxZoom,attribution:next.attribution,...(id==='aerial'?retinaTrial.options():{})});newTiles.addTo(map);map.removeLayer(tiles);tiles=newTiles;};
 return {map,switchLayer};
}
function closeOverlay(){if(escapeHandler){document.removeEventListener('keydown',escapeHandler);escapeHandler=null;}if(!overlay)return;const {row,element,trigger}=overlay;overlay=null;row.map.remove();element.remove();if(trigger.isConnected)trigger.focus({preventScroll:true});}
function openOverlay(element,L,trigger,original){
 closeOverlay();let geometry;try{geometry=original||JSON.parse(element.dataset.communityMap);}catch{return;}
 const panel=document.createElement('section');panel.className='community-map-fullscreen';panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label','Carte de la publication en grand écran');
 const toolbar=document.createElement('div');toolbar.className='community-map-fullscreen-toolbar';
 const close=document.createElement('button');close.type='button';close.textContent='✕ Fermer la carte';close.addEventListener('click',closeOverlay);
 const layer=document.createElement('button');layer.type='button';layer.textContent='Fond : satellite';
 let aerial=true;layer.addEventListener('click',()=>{aerial=!aerial;overlay?.row.switchLayer(aerial?'aerial':'plan');layer.textContent=aerial?'Fond : satellite':'Fond : plan';});
 toolbar.append(close,layer);
 const mapElement=document.createElement('div');mapElement.className='community-map-fullscreen-canvas';
 const stats=document.createElement('div');stats.className='community-map-fullscreen-stats';
 const attachment=element.closest('.community-attachment');
 const fields=[...attachment?.querySelectorAll('.community-attachment-copy span')||[]].filter(el=>/Distance|Âge de piste|Durée|Temps|Délai/i.test(el.textContent||''));
 for(const field of fields){const item=document.createElement('span');item.textContent=field.textContent;stats.append(item);}
 const present=fields.filter(el=>!el.textContent?.startsWith('Temps de pause')).map(el=>el.textContent||'').join(' ').toLowerCase();
 for(const [label,pattern] of [['Durée',/durée|temps/],['Délai',/délai|âge de piste/]]){
  if(!pattern.test(present)){const item=document.createElement('span');item.textContent=label+' : non renseigné';stats.append(item);}
 }
 const corridor=document.createElement('span');corridor.textContent=geometry.corridor?.polygons?.length?'Couloir olfactif estimé · données explicitement partagées':'Couloir olfactif : indisponible dans les données partagées';stats.append(corridor);
 if(geometry.plannedSegments?.length){const legend=document.createElement('span');legend.textContent='🟢 Parcours prévu'+(geometry.poseSegments?.length?' · 🔴 Pose GPS':'')+(geometry.segments?.length?' · 🔵 Conducteur GPS':'');stats.append(legend);}
 panel.append(mapElement,toolbar,stats);document.body.append(panel);
 overlay={element:panel,source:element,trigger,row:paint(mapElement,L,geometry,{fullscreen:true})};
 close.focus({preventScroll:true});
 requestAnimationFrame(()=>overlay?.row.map.invalidateSize());
 escapeHandler=e=>{if(e.key==='Escape')closeOverlay();};document.addEventListener('keydown',escapeHandler);
}
export function mountCommunityMaps(root=globalThis.document,{L=globalThis.L,fullMap,IntersectionObserver=globalThis.IntersectionObserver}={}){
 if(overlay&&!overlay.source.isConnected)closeOverlay();
 for(const [element,row] of mounted)if(!element.isConnected){row.observer?.disconnect();row.map?.remove();mounted.delete(element);}
 for(const element of root.querySelectorAll('[data-community-map]')){
  const button=element.parentElement?.querySelector('[data-community-map-expand]');
  if(button&&!boundExpand.has(button)){
   boundExpand.add(button);
   button.addEventListener('click',async()=>{
    if(!L||button.disabled)return;
    const ids=element.closest('[data-full-ids]')?.dataset.fullIds;
    if(!fullMap||!ids)return openOverlay(element,L,button);
    const label=button.textContent;
    button.disabled=true;button.textContent='Chargement du tracé…';
    try{
     const geometry=await fullMap(JSON.parse(ids));
     if(!geometry)throw Error();
     if(element.isConnected&&button.isConnected)openOverlay(element,L,button,geometry);
     button.textContent=label;
    }catch{button.textContent='Carte indisponible · Réessayer';}
    finally{button.disabled=false;}
   });
  }
  if(mounted.has(element))continue;const row={};mounted.set(element,row);
  const mount=()=>{if(mounted.get(element)!==row||!element.isConnected||row.map)return;let geometry;try{geometry=JSON.parse(element.dataset.communityMap);}catch{return;}if(!L){element.textContent='Carte indisponible. Réessayez après actualisation.';return;}
   row.map=paint(element,L,geometry).map;row.map.invalidateSize();};
  if(IntersectionObserver){row.observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){row.observer.disconnect();mount();}},{rootMargin:'200px'});row.observer.observe(element);}else mount();
 }
}
export function disposeCommunityMaps(){closeOverlay();for(const row of mounted.values()){row.observer?.disconnect();row.map?.remove();}mounted.clear();}
