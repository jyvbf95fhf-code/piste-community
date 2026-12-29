import {normalizeGpsFix,isGpsJump,gpsDistance,GPS_LIMITS} from './coaching-gps-model.mjs';

// Never merge local geometry into a server projection, export or observer feed.
export function recordingKind(p){
 if(p?.phase==='LAYING'&&p.role===(p.poseRecorder??'traceur')&&['traceur','driver'].includes(p.role))return 'pose';
 if(p?.phase==='SEARCH_RUNNING'&&p.role==='driver')return 'search';
 return null;
}
export function localProgress(){
 let base=null,kind=null,tail=[],lastSegment,errors=0,unsafe=false,revision=0;
 function accept(p){
  const next=recordingKind(p);
  if(!next||next!==kind||base?.id!==p.id){
   tail=[];lastSegment=null;errors=0;unsafe=false;
  }
  base=p;kind=next;revision++;
  if(!next)return;
  const cut=p.recorderSequence||0;
  while(tail.length&&tail[0].point.sequence<=cut)lastSegment=tail.shift().point.segmentId;
  if(!tail.length)unsafe=false;
 }
 function capture(key,point,fromDisk=false){
  if(!kind||key!==kind||point.sequence<=(base.recorderSequence||0)||point.sequence<=(tail.at(-1)?.point.sequence||0))return;
  if(!fromDisk){
   point.pendingBefore=tail.length;
   point.syncErrors=errors;
  }
  tail.push({point,paused:base.trackingState==='paused'});revision++;
 }
 function frame(){
  if(!kind)return null;
  const track=base[kind],origin=track?.segments?.at(-1)?.at(-1);
  let prev=origin,segment=lastSegment,distance=track?.distanceM||0;
  const lines=[];
  for(const {point,paused} of tail){
   const f=normalizeGpsFix(point,point.capturedAt);
   if(!f||prev&&f.timestamp<=prev.timestamp)continue;
   const gap=!prev||segment!==null&&segment!==point.segmentId||f.timestamp-prev.timestamp>GPS_LIMITS.gapMs;
   if(!gap&&isGpsJump(prev,f))continue;
   if(!gap)distance+=gpsDistance(prev,f);
   if(gap||!lines.length||lines.at(-1).paused!==paused)lines.push({paused,points:gap?[]:[prev]});
   lines.at(-1).points.push(f);prev=f;segment=point.segmentId;
  }
  return {id:base.id,kind,revision,origin,confirmed:track?.segments,latest:prev,distance,lines,count:tail.length,unsafe,errors};
 }
 return {accept,capture,frame,started:id=>{lastSegment=id},resume:()=>{if(!tail.length)lastSegment='';revision++},fail:()=>{errors++;revision++},storageError:()=>{unsafe=true;revision++}};
}

export function syncLabel(f,running,now=Date.now()){
 if(f.unsafe)return ['bad','Sauvegarde locale en échec'];
 const queue=f.count+' point'+(f.count===1?'':'s')+' en attente';
 if(!running||!f.latest||now-f.latest.timestamp>15000)return ['bad','GPS en attente'+(f.count?' · '+queue:'')];
 return f.count?['wait','Local · '+queue]:['ok','Synchronisé'];
}
export function paintProgress(row,frame,running){
 if(!row)return;
 if(!frame||row.root?.dataset.gpsSessionId!==frame.id||row.root.dataset.gpsKind!==frame.kind){
  row.localLayer?.clearLayers();row.localRevision=null;
  row.root?.querySelector('[data-local-progress]')?.remove();return;
 }
 const {L,map,root}=row;
 const hud=root.querySelector('.gps-hud');
 if(hud){
  let badge=hud.querySelector('[data-local-progress]');
  if(!badge){badge=hud.ownerDocument.createElement('span');hud.append(badge)}
  const [level,label]=syncLabel(frame,running);
  badge.dataset.localProgress=level;
  if(badge.textContent!==label)badge.textContent=label;
  const distance=hud.querySelector('[data-gps-distance]');
  if(distance)distance.textContent=(frame.distance/1000).toFixed(2).replace('.',',')+' km';
 }
 if(row.localRevision===frame.revision&&row.localBase===row.pose)return;
 row.localRevision=frame.revision;row.localBase=row.pose;
 const group=row.localLayer??=L.layerGroup().addTo(map);
 group.clearLayers();
 const line=(points,paused)=>{if(points.length>1)L.polyline(points.map(f=>[f.latitude,f.longitude]),{
  interactive:false,color:paused?'#a5adb5':frame.kind==='pose'?'#ff405d':'#62c6e5',weight:4,dashArray:paused?'5 7':undefined
 }).addTo(group)};
 // During touch lock the map can predate the most recent acknowledgement.
 const since=row.pose?.segments?.at(-1)?.at(-1)?.timestamp??0;
 if(frame.origin?.timestamp>since)for(const seg of frame.confirmed||[]){
  const start=seg.findIndex(x=>x.timestamp>since);
  if(start>=0)line(seg.slice(Math.max(0,start-1)),seg[start].trackingState==='paused');
 }
 for(const item of frame.lines)line(item.points,item.paused);
 const f=frame.latest;
 if(f){
  row.position=f;
  for(const marker of [row.liveDot,row.liveAccuracy,row.liveBadge])marker?.setLatLng([f.latitude,f.longitude]);
  row.liveAccuracy?.setRadius(f.accuracy);
 }
}
