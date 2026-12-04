const status=document.querySelector('[data-demo-status]');
const panel=document.querySelector('[data-demo-map-panel]');
const element=document.querySelector('[data-demo-map]');
const mapStatus=document.querySelector('[data-demo-map-status]');
const recenter=document.querySelector('[data-demo-recenter]');
const token=location.hash.slice(1);
const planIgn='https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&FORMAT=image%2Fpng&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}';
const phases={
 PREPARATION:'Préparation de la séance',
 LAYING:'Pose de la piste en cours',
 TRACK_FINISHED:'Piste posée · le conducteur se prépare',
 LAYING_WAIT:'En attente du départ du conducteur',
 SEARCH_READY:'Le conducteur est prêt à partir',
 SEARCH_RUNNING:'Piste relevée par le conducteur'
};
const style={
 reference:{color:'#ddb956',weight:4,dashArray:'6 7'},
 pose:{color:'#149ed1',weight:5},
 search:{color:'#d6432a',weight:5}
};
let map,layers={},markers={},previous={},viewPoints=[],timer,lastSuccess=0,finished=false,inflight=false;

function announce(value){
 if(status.textContent!==value)status.textContent=value;
}
function clearMap(){
 panel.hidden=true;
 mapStatus.hidden=true;
 if(map)map.remove();
 map=null;layers={};markers={};previous={};viewPoints=[];
}
function fitCourse(){
 if(map&&viewPoints.length)map.fitBounds(viewPoints,{maxZoom:17,padding:[25,25],animate:false});
}
recenter.addEventListener('click',fitCourse);

function paintMap(data){
 const reference=data.reference||[];
 const course=reference.flat();
 viewPoints=course.length?course:[data.pose,data.search].map(segments=>segments?.flat()||[]).find(points=>points.length)||[];
 if(!viewPoints.length){clearMap();return;}
 panel.hidden=false;
 if(!map){
  map=window.L.map(element,{scrollWheelZoom:false});
  const tiles=window.L.tileLayer(planIgn,{
   maxZoom:19,attribution:'© <a href="https://geoservices.ign.fr/planign">IGN · Plan IGN</a>'
  });
  let visibleTiles=false;
  tiles.on('loading',()=>{visibleTiles=false;});
  tiles.on('tileload',()=>{visibleTiles=true;mapStatus.hidden=true;});
  tiles.on('tileerror',({tile})=>{tile.hidden=true;});
  tiles.on('load',()=>{mapStatus.hidden=visibleTiles;});
  tiles.addTo(map);
  fitCourse();
 }else if(course.length&&previous.reference!==JSON.stringify(reference)){
  fitCourse();
 }
 for(const [key,options] of Object.entries(style)){
  const segments=data[key]||[];
  const serialized=JSON.stringify(segments);
  if(previous[key]===serialized)continue;
  previous[key]=serialized;
  if(!layers[key])layers[key]=window.L.polyline([],options).addTo(map);
  layers[key].setLatLngs(segments);
  const position=key==='reference'?null:segments.at(-1)?.at(-1);
  if(position){
   if(!markers[key])markers[key]=window.L.circleMarker(position,{color:'#fff',fillColor:options.color,fillOpacity:1,radius:7}).addTo(map);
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
