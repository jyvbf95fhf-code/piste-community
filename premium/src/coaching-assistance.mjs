export const defaults = Object.freeze({radius:20, delay:10, sound:'beep', repeat:true, interval:30, returnSignal:false});
export function settings(input) {
  const valid = (key,min,max) => Number.isInteger(input?.[key]) && input[key]>=min && input[key]<=max;
  if (!valid('radius',5,100) || !valid('delay',0,60) || !valid('interval',5,120) ||
      !['beep','voice'].includes(input.sound) || typeof input.repeat!=='boolean' ||
      typeof input.returnSignal!=='boolean') throw Error('Réglages du double aveugle assisté invalides.');
  return Object.fromEntries(Object.keys(defaults).map(key=>[key,input[key]]));
}

// Project each recorded segment into local metric coordinates around the fix.
// Never bridge separate GPS recordings or a loss of signal.
function nearest(segments,p) {
  const scale=111195, east=scale*Math.cos(p.latitude*Math.PI/180);
  let min=Infinity, accuracy=Infinity;
  for (const segment of segments || []) {
    let last=null;
    for (const fix of segment) {
      const x=((fix.longitude-p.longitude+540)%360-180)*east, y=(fix.latitude-p.latitude)*scale;
      const dx=(last?.x??x)-x, dy=(last?.y??y)-y;
      const t=Math.max(0,Math.min(1,-(x*dx+y*dy)/(dx*dx+dy*dy||1)));
      const d=(x+t*dx)**2+(y+t*dy)**2;
      if(d<min){
        min=d;
        accuracy=Math.max(fix.accuracy??Infinity,t?last.accuracy??Infinity:0);
      }
      last={x,y,accuracy:fix.accuracy};
    }
  }
  return {distance:Math.sqrt(min),accuracy};
}
export function resetAssist(a){
  if(!a)return;
  a.last=null; a.since=null; a.out=false; a.signal=null; a.uncertain=false;
}
export function sampleAssist(a,segments,point){
  if(!a||!point||point.timestamp<= (a.last??-Infinity))return;
  const time=point.timestamp, c=a.config;
  if(point.trackingState==='paused'){resetAssist(a);return;}
  if(a.last!=null&&time-a.last>15000)resetAssist(a);
  const {distance,accuracy}=nearest(segments,point);
  const uncertainty=Math.hypot(accuracy,point.accuracy);
  a.last=time;
  if(!Number.isFinite(distance+uncertainty)||uncertainty>=c.radius){
    if(!a.uncertain)a.periods=(a.periods||0)+1;
    a.uncertain=true; a.since=null; a.signal=null;
    return;
  }
  a.uncertain=false;
  if(distance<=c.radius){
    a.since=null;
    if(a.out)a.signal=c.returnSignal?{type:'back',time}:null;
    a.out=false;
    return;
  }
  if(a.signal?.type==='back')a.signal=null;
  a.since??=time;
  if(time-a.since<c.delay*1000)return;
  if(!a.out || c.repeat && (!a.signal||time-a.signal.time>=c.interval*1000)){
    a.out=true;
    a.signal={type:'out',time};
  }
}
export function assistProjection(a,role,closed,phase){
  if(!a)return {};
  if(closed)return {assistPeriods:a.periods||0};
  if(role!=='driver')return {};
  return {assistance:a.config,...(phase==='SEARCH_RUNNING'?{assistSignal:a.signal??null,assistUncertain:!!a.uncertain}:{})};
}
