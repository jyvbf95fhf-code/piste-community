const service='https://data.geopf.fr/wfs/ows';
const minZoom=16;
const limit=1200;
const cache=new Map();
const datasets=[
 {type:'troncon_de_route',filter:"nature IN ('Chemin','Sentier','Route empierrée','Escalier')"},
 {type:'troncon_hydrographique',filter:"nature IN ('Ecoulement naturel','Canal')"}
];

function boundsKey(map){
 if(map.getZoom()<minZoom)return null;
 const bounds=map.getBounds();
 const west=Math.floor(bounds.getWest()*100)/100,south=Math.floor(bounds.getSouth()*100)/100;
 const east=Math.ceil(bounds.getEast()*100)/100,north=Math.ceil(bounds.getNorth()*100)/100;
 if(east-west>0.14||north-south>0.1)return null;
 return [west,south,east,north].map(value=>value.toFixed(2)).join(',');
}
async function loadDetails(dataset,bounds,signal){
 const params=new URLSearchParams({
  SERVICE:'WFS',VERSION:'2.0.0',REQUEST:'GetFeature',TYPENAMES:'BDTOPO_V3:'+dataset.type,
  OUTPUTFORMAT:'application/json',SRSNAME:'urn:ogc:def:crs:OGC::CRS84',
  PROPERTYNAME:'geometrie,nature',COUNT:String(limit),
  CQL_FILTER:`BBOX(geometrie,${bounds},'CRS:84') AND ${dataset.filter}`
 });
 const response=await fetch(service+'?'+params,{signal});
 if(!response.ok)throw Error('BD TOPO indisponible');
 const data=await response.json();
 if(data.type!=='FeatureCollection'||!Array.isArray(data.features))throw Error('Données BD TOPO indisponibles');
 return data;
}

export function mountTrackTerrainDetails({map,L,legend,outlined=false}){
 const pane='pisteTerrainDetails';
 const overlay=map.getPane(pane)||map.createPane(pane,map.getPane('overlayPane')?.parentElement);
 overlay.style.zIndex='350';
 overlay.style.pointerEvents='none';
 const details=L.layerGroup().addTo(map);
 let active=true,timer,request,key;
 const status=legend?.querySelector('[data-terrain-detail-status]');
 if(legend)legend.hidden=false;

 function draw(results){
  details.clearLayers();
  for(const [index,result] of results.entries()){
   if(result.status!=='fulfilled')continue;
   const water=index===1;
   const weight=water?2.7:3.2;
   const options={
    pane,interactive:false,
    filter:feature=>['LineString','MultiLineString'].includes(feature.geometry?.type)
   };
   const dashArray=feature=>!water&&['Sentier','Escalier'].includes(feature.properties?.nature)?'3 5':null;
   if(outlined){
    L.geoJSON(result.value,{...options,style:feature=>({
     color:'#fff8e9',weight:weight+2,opacity:.95,lineCap:'butt',dashArray:dashArray(feature)
    })}).addTo(details);
   }
   L.geoJSON(result.value,{...options,style:feature=>({
    color:water?'#0877bb':'#6d411e',weight,opacity:.94,
    dashArray:dashArray(feature),...(outlined?{lineCap:'butt'}:{})
   })}).addTo(details);
  }
  if(status){
   const missing=results.filter(item=>item.status==='rejected').length;
   const capped=results.some(item=>item.status==='fulfilled'&&Number(item.value.numberMatched)>limit);
   status.textContent=missing===results.length?'Détails IGN indisponibles':missing||capped?'Détails IGN partiels':'';
  }
 }
 function update(){
  const next=boundsKey(map);
  if(next&&next===key)return;
  key=next;
  clearTimeout(timer);
  request?.abort();
  if(!next){
   details.clearLayers();
   if(status)status.textContent='Zoomez pour afficher les détails';
   return;
  }
  if(cache.has(next)){draw(cache.get(next));return;}
  if(status)status.textContent='Chargement des détails IGN…';
  timer=setTimeout(async()=>{
   const controller=new AbortController();
   request=controller;
   const results=await Promise.allSettled(datasets.map(dataset=>loadDetails(dataset,next,controller.signal)));
   if(!active||controller.signal.aborted||key!==next)return;
   if(results.every(item=>item.status==='fulfilled')){
    cache.set(next,results);
    if(cache.size>12)cache.delete(cache.keys().next().value);
   }
   draw(results);
  },200);
 }
 map.on('moveend',update);
 update();
 return ()=>{
  active=false;
  clearTimeout(timer);
  request?.abort();
  map.off('moveend',update);
  details.remove();
  if(legend)legend.hidden=true;
 };
}
