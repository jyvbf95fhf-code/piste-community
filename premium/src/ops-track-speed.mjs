import {GPS_LIMITS,gpsDistance} from './coaching-gps-model.mjs';

export const OPS_SPEED_BANDS=[
 {label:'Marche · jusqu’à 5 km/h',color:'#e7464d',limit:5},
 {label:'Intermédiaire · entre 5 et 8 km/h',color:'#ff9d38',limit:8},
 {label:'Rapide · dès 8 km/h',color:'#39ce76'}
];
const windowMs=5000;
const minimumMs=3000;
const maximumKmh=30;
const coordinates=point=>[point.latitude,point.longitude];

export function opsSpeedSections(segments){
 const sections=[];
 for(const segment of segments){
  let group=[],distance=0;
  function flush(){
   if(group.length<2)return;
   const elapsed=group.at(-1).timestamp-group[0].timestamp;
   sections.push({points:group.map(coordinates),speed:elapsed>=minimumMs?distance*3600/elapsed:null});
  }
  for(let i=1;i<segment.length;i++){
   const a=segment[i-1],b=segment[i],elapsed=b.timestamp-a.timestamp;
   const meters=gpsDistance(a,b);
   if(!Number.isFinite(elapsed)||elapsed<=0||elapsed>GPS_LIMITS.gapMs||
      !Number.isFinite(meters)||meters*3600/elapsed>maximumKmh||
      a.trackingState==='paused'||b.trackingState==='paused'){
    flush();
    group=[];
    distance=0;
    continue;
   }
   if(!group.length)group=[a];
   group.push(b);
   distance+=meters;
   if(b.timestamp-group[0].timestamp>=windowMs){
    flush();
    group=[b];
    distance=0;
   }
  }
  flush();
 }
 return sections;
}

export function opsSpeedPauses(segments,observations){
 const fixes=segments.flat().filter(point=>Number.isFinite(point.timestamp));
 const markers=[];
 let index=0;
 for(const pause of observations){
  while(index+1<fixes.length&&fixes[index+1].timestamp<=pause.at)index++;
  const point=fixes[index];
  if(point&&point.timestamp<=pause.at&&pause.at-point.timestamp<=GPS_LIMITS.gapMs){
   markers.push({point:coordinates(point),duration:pause.duration});
  }
 }
 return markers;
}

const speedText=new Intl.NumberFormat('fr-FR',{maximumFractionDigits:1});

export function drawOpsSpeed(L,layer,track,observations){
 for(const {points,speed} of opsSpeedSections(track.segments)){
  const band=speed===null?null:OPS_SPEED_BANDS[speed<=OPS_SPEED_BANDS[0].limit?0:speed<OPS_SPEED_BANDS[1].limit?1:2];
  L.polyline(points,{color:'#152432',weight:8,interactive:false}).addTo(layer);
  L.polyline(points,{
   color:band?.color||'#b7c3ce',weight:5,className:'gps-speed-section'
  }).bindPopup(speed===null?'Vitesse non estimée':speedText.format(speed)+' km/h · vitesse estimée').addTo(layer);
 }
 for(const {point,duration} of opsSpeedPauses(track.segments,observations)){
  const seconds=Math.round(duration/1000);
  const label=Number.isFinite(duration)?'Pause · '+(seconds<60?seconds+' s':Math.floor(seconds/60)+' min '+seconds%60+' s'):'Pause enregistrée';
  L.circleMarker(point,{radius:6,color:'#fff',weight:2,fillColor:'#53687b',fillOpacity:1})
   .bindPopup(label).addTo(layer);
 }
}
