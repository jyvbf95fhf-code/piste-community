import {GPS_LIMITS} from './coaching-gps-model.mjs';

// Unit sphere, same radius as gpsDistance. Cartesian coordinates also work
// across the antimeridian. Only interpolate along a continuous reference.
const R=6371000, rad=Math.PI/180;
function unit(p){
 if(p?.space!=='wgs84'||!Number.isFinite(p.x)||Math.abs(p.x)>180||
    !Number.isFinite(p.y)||Math.abs(p.y)>90)return null;
 const lat=p.y*rad, lon=p.x*rad;
 return [Math.cos(lat)*Math.cos(lon),Math.cos(lat)*Math.sin(lon),Math.sin(lat)];
}
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const squared=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;
function continuous(a,b){
 if(b.breakBefore)return false;
 if(a.timestamp==null&&b.timestamp==null)return true; // prepared geometry
 const time=p=>Number.isFinite(p.timestamp)?p.timestamp:Date.parse(p.timestamp);
 const dt=time(b)-time(a);
 return dt>0&&dt<=GPS_LIMITS.gapMs;
}
function segment(a,b){
 const delta=b.map((v,i)=>v-a[i]);
 const length2=dot(delta,delta);
 if(length2<1e-24||length2>=4-1e-12)return null;
 const middle=a.map((v,i)=>(v+b[i])/2);
 const radius2=dot(middle,middle);
 // Maximum distance between the circular arc and its chord.
 const margin=1-Math.sqrt(radius2)+1e-14;
 return {a,b,delta,length2,middle,radius2,
  low:a.map((v,i)=>Math.min(v,b[i])-margin),
  high:a.map((v,i)=>Math.max(v,b[i])+margin)};
}
function distance2(p,s){
 // Project into the great-circle plane in the orthogonal (middle, delta)
 // basis. Clamp to the nearer endpoint outside the minor arc.
 const m=dot(p,s.middle)/s.radius2;
 const d=((p[0]-s.middle[0])*s.delta[0]+(p[1]-s.middle[1])*s.delta[1]+(p[2]-s.middle[2])*s.delta[2])/s.length2;
 if(m<=0||Math.abs(d)>=m/2)return Math.min(squared(p,s.a),squared(p,s.b));
 const norm=Math.sqrt(m*m*s.radius2+d*d*s.length2);
 let total=0;
 for(let i=0;i<3;i++)total+=(p[i]-(m*s.middle[i]+d*s.delta[i])/norm)**2;
 return total;
}
// Balanced bounding boxes over contiguous runs. Build once per reference.
function index(parts,start=0,end=parts.length){
 const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity];
 const leaf=end-start<=8;
 const mid=(start+end)>>1;
 const children=leaf?parts.slice(start,end):[index(parts,start,mid),index(parts,mid,end)];
 for(const child of children)for(let i=0;i<3;i++){
  low[i]=Math.min(low[i],child.low[i]);
  high[i]=Math.max(high[i],child.high[i]);
 }
 return {low,high,children,leaf};
}
function lowerBound(p,node){
 let sum=0;
 for(let i=0;i<3;i++)sum+=Math.max(0,node.low[i]-p[i],p[i]-node.high[i])**2;
 return sum;
}
function nearest(p,node,best=Infinity){
 if(node.leaf){
  for(const s of node.children)best=Math.min(best,distance2(p,s));
  return best;
 }
 let [a,b]=node.children;
 let da=lowerBound(p,a),db=lowerBound(p,b);
 if(db<da){[a,b]=[b,a];[da,db]=[db,da];}
 if(da<best)best=nearest(p,a,best);
 return db<best?nearest(p,b,best):best;
}
export function offsets(source){
 const raw=source.referenceTrace||[];
 const trace=(source.trace||[]).map(unit), reference=raw.map(unit);
 if(!trace.length||!reference.length||trace.includes(null)||reference.includes(null))
  return {status:'Coordonnées géographiques insuffisantes.',values:null};
 const parts=[];
 let breaks=0;
 for(let i=1;i<raw.length;i++){
  if(!continuous(raw[i-1],raw[i])){breaks++;continue;}
  const part=segment(reference[i-1],reference[i]);
  if(part)parts.push(part);
 }
 if(!parts.length)return {status:'Aucun segment de référence continu exploitable.',values:null};
 const tree=index(parts);
 const values=trace.map(p=>2*R*Math.asin(Math.min(1,Math.sqrt(nearest(p,tree))/2)));
 return {values,searchPoints:trace.length,referencePoints:reference.length,segments:parts.length,
  status:'Distance de chaque relevé au segment de référence le plus proche. Moyenne par relevé, sans tenir compte du sens.'+
   (breaks?' Référence interrompue. Les écarts près des coupures peuvent être surestimés.':'')};
}
