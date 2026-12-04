const status=document.querySelector('[data-demo-status]');
const panel=document.querySelector('[data-demo-map-panel]');
const element=document.querySelector('[data-demo-map]');
const mapStatus=document.querySelector('[data-demo-map-status]');
const heading=document.querySelector('.guest-coach-heading');
const footer=document.querySelector('.guest-coach-footer');
const referenceStatus=document.querySelector('[data-demo-reference]');
const commands=[...document.querySelectorAll('[data-demo-command]')];
const searchActions=[...document.querySelectorAll('[data-demo-search-action]')];
const token=location.hash.slice(1);
const ignTiles=(layer,format)=>`https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=${layer}&STYLE=normal&FORMAT=image%2F${format}&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}`;
const phases={
 PREPARATION:'Préparation de la séance',
 LAYING:'Pose de la piste en cours',
 TRACK_FINISHED:'Piste posée · le conducteur se prépare',
 LAYING_WAIT:'En attente du départ du conducteur',
 SEARCH_READY:'Le conducteur est prêt à partir',
 SEARCH_RUNNING:'Piste relevée par le conducteur'
};
const style={
 reference:{color:'#7eea5f',weight:4},
 pose:{color:'#149ed1',weight:5},
 search:{color:'#d6432a',weight:5}
};
let map,tiles,observer,layers={},markers={},previous={},viewPoints=[],timer,lastSuccess=0,finished=false,inflight=false;

function announce(value){
 if(status.textContent!==value)status.textContent=value;
}
function clearMap(){
 panel.hidden=true;
 mapStatus.hidden=true;
 referenceStatus.hidden=true;
 for(const command of commands)command.hidden=true;
 observer?.disconnect();
 if(map)map.remove();
 map=null;tiles=null;observer=null;layers={};markers={};previous={};viewPoints=[];
}
function fitCourse(){
 if(!map||!viewPoints.length)return;
 const height=element.clientHeight;
 const top=Math.min(heading.offsetHeight+12,height*.31);
 const bottom=Math.min(footer.offsetHeight+37,height*.30);
 map.fitBounds(viewPoints,{maxZoom:17,paddingTopLeft:[25,top],paddingBottomRight:[65,bottom],animate:false});
}

function showBasemap(aerial=true){
 const viewport=map;
 if(tiles)viewport.removeLayer(tiles);
 const layer=window.L.tileLayer(aerial?ignTiles('ORTHOIMAGERY.ORTHOPHOTOS','jpeg'):ignTiles('GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2','png'),{
  maxZoom:19,attribution:aerial?'© <a href="https://geoservices.ign.fr/bdortho">IGN · BD ORTHO</a>':'© <a href="https://geoservices.ign.fr/planign">IGN · Plan IGN</a>'
 });
 tiles=layer;
 let visibleTiles=false;
 layer.on('loading',()=>{visibleTiles=false;});
 layer.on('tileload',()=>{if(tiles===layer){visibleTiles=true;mapStatus.hidden=true;}});
 layer.on('tileerror',({tile})=>{tile.hidden=true;});
 layer.on('load',()=>{
  if(tiles!==layer||map!==viewport)return;
  if(!visibleTiles&&aerial)showBasemap(false);
  else mapStatus.hidden=visibleTiles;
 });
 layer.addTo(viewport);
}

function markEndpoint(key,position,label){
 if(!position){markers[key]?.remove();delete markers[key];return;}
 if(markers[key]){markers[key].setLatLng(position);return;}
 const color=label==='D'?'start':'end';
 const icon=window.L.divIcon({className:'',iconSize:[23,23],iconAnchor:[11,11],
  html:'<span class="guest-point-label guest-point-'+color+'">'+label+'</span>'});
 markers[key]=window.L.marker(position,{icon,interactive:false,keyboard:false,zIndexOffset:100}).addTo(map);
}

function paintMap(data){
 const reference=data.reference||[];
 const course=reference.flat();
 viewPoints=course.length?course:[data.pose,data.search].map(segments=>segments?.flat()||[]).find(points=>points.length)||[];
 if(!viewPoints.length){clearMap();return;}
 panel.hidden=false;
 for(const command of commands)command.hidden=false;
 for(const action of searchActions)action.hidden=data.phase!=='SEARCH_RUNNING';
 referenceStatus.hidden=!course.length;
 if(course.length)referenceStatus.textContent=data.referenceProposed?'Tracé proposé':'Tracé intégré';
 if(!map){
  map=window.L.map(element,{zoomControl:false,scrollWheelZoom:false,dragging:false,
   doubleClickZoom:false,boxZoom:false,keyboard:false,touchZoom:false});
  showBasemap();
  fitCourse();
  if(globalThis.ResizeObserver){
   observer=new ResizeObserver(()=>{map?.invalidateSize({pan:false});fitCourse();});
   observer.observe(element);
  }
 }else if(course.length&&previous.reference!==JSON.stringify(reference)){
  fitCourse();
 }
 markEndpoint('start',course[0],'D');
 markEndpoint('end',course.length>1?course.at(-1):null,'A');
 for(const [key,options] of Object.entries(style)){
  const segments=data[key]||[];
  const serialized=JSON.stringify(segments);
  if(previous[key]===serialized)continue;
  previous[key]=serialized;
  if(!layers[key])layers[key]=window.L.polyline([],{...options,interactive:false}).addTo(map);
  layers[key].setLatLngs(segments);
  const position=key==='reference'?null:segments.at(-1)?.at(-1);
  if(position){
   if(!markers[key])markers[key]=window.L.circleMarker(position,{color:'#fff',fillColor:options.color,fillOpacity:1,radius:7,interactive:false}).addTo(map);
   else markers[key].setLatLng(position);
  }else if(markers[key]){
   markers[key].remove();delete markers[key];
  }
 }
}
async function refresh(){
 if(finished||inflight||document.hidden)return;
 inflight=true;
 try{
  const response=await fetch('/api/coaching-guest-demo',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({action:'watch',token}),cache:'no-store',signal:AbortSignal.timeout(7000)});
  if(!response.ok)throw Error('Live indisponible');
  const data=await response.json();
  lastSuccess=Date.now();
  if(data.status==='waiting'){
   clearMap();announce('En attente du début de la séance. Garde cette page ouverte.');
  }else if(data.status==='live'){
   announce(data.referenceProposed?'Parcours proposé':phases[data.phase]||'Séance en cours');
   paintMap(data);
  }else{
   finished=true;clearMap();announce('La démonstration est terminée ou ce lien est fermé.');
  }
 }catch{
  announce('Connexion interrompue · nouvelle tentative automatique.');
  if(Date.now()-lastSuccess>15000)clearMap();
 }finally{
  inflight=false;
  if(!finished&&!document.hidden)timer=setTimeout(refresh,5000);
 }
}
if(!/^[A-Za-z0-9_-]{43}$/.test(token)){
 announce('Ouvre le lien de démonstration envoyé par le coach.');
}else{
 void refresh();
 document.addEventListener('visibilitychange',()=>{
  clearTimeout(timer);
  if(!document.hidden){if(Date.now()-lastSuccess>15000)clearMap();void refresh();}
 });
}
