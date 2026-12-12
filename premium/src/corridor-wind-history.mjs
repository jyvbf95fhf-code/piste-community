// Local modelling policy, not a physical lifetime of scent. Hold each
// modelled wind until the next sample, for at most 30 minutes.
const MAX_HOLD=30*60000;
const inRange=(v,max)=>Number.isFinite(v)&&v>=0&&v<=max;
export function windSamples(history,until){
 const unique=new Map();
 for(const w of Array.isArray(history)?history:[]){
  if(!w||w.stale||w.manual||w.source!=='Open-Meteo'||w.provenance!=='estimated')continue;
  const {observedAt,wind_direction_deg,wind_speed_kmh}=w;
  if(!Number.isFinite(observedAt)||observedAt>until||!inRange(wind_direction_deg,360)||!inRange(wind_speed_kmh,150))continue;
  // Do not carry actor IDs, positions or unrelated weather into a review.
  unique.set(observedAt,{observedAt,wind_direction_deg,wind_speed_kmh,source:'Open-Meteo',provenance:'estimated'});
 }
 return [...unique.values()].sort((a,b)=>a.observedAt-b.observedAt).slice(-120);
}

export function windForPeriod(samples,start,end){
 if(!Number.isFinite(start)||end<=start||samples.length<2)return null;
 let east=0,north=0,scalar=0,count=0,covered=start;
 for(let i=0;i<samples.length;i++){
  const w=samples[i],from=Math.max(w.observedAt,start);
  const to=Math.min(samples[i+1]?.observedAt??end,end);
  if(to<=from)continue;
  if(from!==covered||to-w.observedAt>MAX_HOLD)return null;
  const weight=(to-from)/(end-start), angle=w.wind_direction_deg*Math.PI/180;
  const speed=weight*w.wind_speed_kmh;
  east+=speed*Math.sin(angle);
  north+=speed*Math.cos(angle);
  scalar+=speed;
  covered=to;
  count++;
 }
 if(count<2||covered!==end)return null;
 const net=Math.hypot(east,north);
 return {samples:count,meanSpeedKmh:scalar,netSpeedKmh:net<1e-9?0:net,
  directionDeg:net<1e-9?null:(Math.atan2(east,north)*180/Math.PI+360)%360};
}
