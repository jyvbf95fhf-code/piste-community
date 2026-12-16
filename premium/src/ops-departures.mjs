// A GPS segment is a continuous recording. Only explicit restarts change attempts.
const palette=['#38bdf8','#ff922b','#c084fc','#4ade80','#fb7185','#fde047','#2dd4bf','#f472b6'];
export const departureColor=i=>palette[i]||'hsl('+Math.round((i*137.508)%360)+',85%,65%)';
export function breaks(track){
 const list=track?.departures;
 if(!Array.isArray(list)||!list.length||!list.every((v,i)=>Number.isSafeInteger(v?.index)&&v.index>(i?list[i-1].index:0)&&v.index<=track.segments.length))return [];
 return list;
}
export function splitAttempt(track,time,elapsed,pausedAt){
 const list=breaks(track),index=track.segments.length;
 if(index<=(list.at(-1)?.index||0))throw Error('Enregistrez une position GPS avant un nouveau départ.');
 track.departures=[...list,{index,time,elapsed,end:pausedAt,distance:track.distanceM}];
}
export function currentAttempt(track){
 const list=breaks(track),last=list.at(-1);
 return last?'D'+(list.length+1)+' · '+Math.round(Math.max(0,track.distanceM-last.distance))+' m · total ci-dessus':'';
}
export function attemptHud(track,paused){
 const list=breaks(track),canStart=track.segments.length>(list.at(-1)?.index||0);
 return (list.length?'<span style="display:block;width:fit-content;padding:4px 9px;border-radius:10px;background:#081929ed;font-size:13px;color:white;border-left:5px solid '+departureColor(list.length)+'" data-ops-attempt>'+currentAttempt(track)+'</span>':'')+
 (paused?'<button type="button" data-operational-action="restart-track" style="pointer-events:auto;display:block;margin-top:8px;min-height:44px;background:#ffda90;color:#122030;border:0;border-radius:14px;padding:8px 14px;font-weight:700" '+(canStart?'':'disabled')+'>'+(canStart?'Nouveau départ · D'+(list.length+2):'Position GPS nécessaire')+'</button>':'');
}
export function ranges(track){
 const list=breaks(track);
 if(!list.length)return [];
 return [{index:0,distance:0,elapsed:0,time:track.startedAt},...list].map((start,i)=>({
  first:start.index,limit:list[i]?.index??track.segments.length,color:departureColor(i),
  distance:Math.max(0,(list[i]?.distance??track.distanceM)-start.distance),
  elapsed:Math.max(0,(list[i]?.elapsed??track.activeMs)-start.elapsed),
  time:start.time,end:list[i]?.end??track.workEndedAt??track.endedAt
 }));
}
const clock=t=>Number.isFinite(t)?new Date(t).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit',second:'2-digit'}):'—';
export function attemptSummary(track){
 const parts=ranges(track);
 if(!parts.length)return '';
 return '<section class="card" data-attempt-summary style="padding:14px;margin:12px 0"><strong>Départs · '+Math.round(track.distanceM)+' m au total</strong><p>Cochez les tracés à comparer. Le total inclut tous les départs, hors pauses.</p>'+
 parts.map((p,i)=>{
  const t=Math.round(p.elapsed/1000);
  const duration=Number.isFinite(t)?Math.floor(t/60)+' min '+String(t%60).padStart(2,'0')+' s':'—';
  const speed=p.elapsed>0?(p.distance*3600/p.elapsed).toFixed(1).replace('.',',')+' km/h':'—';
  return '<label style="display:flex;align-items:center;gap:12px;padding:10px;border-left:5px solid '+p.color+';margin-top:8px"><input type="checkbox" checked data-attempt-toggle="'+i+'" style="width:22px;height:22px;accent-color:'+p.color+'"><span><strong>D'+(i+1)+' · '+Math.round(p.distance)+' m</strong> · '+duration+' · '+speed+'<br><small>'+clock(p.time)+' – '+clock(p.end)+'</small></span></label>';
 }).join('')+'</section>';
}
// Preserve segment boundaries in the existing Live string field. No coordinates or extra metadata.
export function liveSegmentId(index,starts){
 const attempt=starts.filter(item=>item.index<=index).length;
 return attempt?'d'+(attempt+1)+'s'+index:String(index);
}
export function decodeAttempt(id){
 const match=/^d([1-9]\d*)s\d+$/.exec(String(id));
 return match?Number(match[1]):1;
}
export function drawAttempts(row,pose,layer,parts,hidden){
 const L=row.L;
 const pins=[];
 for(const [i,part] of parts.entries()){
  if(hidden.has(i))continue;
  const segments=pose.segments.slice(part.first,part.limit);
  for(const segment of segments)if(segment.length>1){
   L.polyline(segment.map(p=>[p.latitude,p.longitude]),{color:part.color,weight:5}).addTo(layer);
  }
  const p=segments[0]?.[0];
  if(!p||pose.showStart===false||!L.marker||!L.divIcon)continue;
  const offset=pins.filter(x=>Math.hypot(x.latitude-p.latitude,x.longitude-p.longitude)<.00015).length;
  pins.push(p);
  const label='D'+(i+1);
  L.marker([p.latitude,p.longitude],{title:'Départ '+(i+1),zIndexOffset:950,
   icon:L.divIcon({className:'ops-attempt-pin',iconSize:[32,24],iconAnchor:[16-33*(offset%3),30+25*Math.floor(offset/3)],
    html:'<span style="display:block;border-radius:9px;border:2px solid white;color:#081522;background:'+part.color+';font:bold 13px/21px system-ui;text-align:center">'+label+'</span>'})}).addTo(layer);
 }
}
