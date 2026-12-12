import {gpsDistance} from './coaching-gps-model.mjs';
import {terrainProfile} from './corridor-terrain.mjs';

// A single coarse envelope for all layers. No sequence of GPS requests.
const layers=['BDTOPO_V3:zone_de_vegetation','BDTOPO_V3:batiment','RPG.LATEST:parcelles_graphiques'];
const crs='urn:ogc:def:crs:OGC::CRS84';
const limit=2000;
function snapshot(pose){
 let west=180,east=-180,south=90,north=-90,length=0;
 const runs=[];
 for(const segment of pose?.segments||[]){
  if(segment.length<2)continue;
  const run=[];
  for(const p of segment){
   const {longitude:x,latitude:y}=p;
   if(!Number.isFinite(x)||!Number.isFinite(y)||Math.abs(x)>180||Math.abs(y)>85)throw Error('Coordonnées GPS invalides.');
   west=Math.min(west,x);east=Math.max(east,x);south=Math.min(south,y);north=Math.max(north,y);
   if(run.length)length+=gpsDistance(run.at(-1),p);
   run.push({longitude:x,latitude:y,length});
  }
  runs.push(run);
 }
 if(!(length>=1))throw Error('Tracé trop court.');
 const box=[Math.floor(west*100-.1),Math.floor(south*100-.1),Math.ceil(east*100+.1),Math.ceil(north*100+.1)];
 const width=box[2]-box[0],height=box[3]-box[1];
 // At most two coarse tiles. Never issue one request per point.
 if(Math.max(width,height)>12||Math.min(width,height)>6||length>20000)throw Error('Zone trop étendue pour une détection locale. Utilise la saisie manuelle.');
 const boxes=[box];
 if(Math.max(width,height)>6){
  const axis=width>height?0:1,second=box.slice();
  second[axis]=box[axis+2]=Math.floor((box[axis]+box[axis+2])/2);
  boxes.push(second);
 }
 return {runs,length,boxes:boxes.map(b=>b.map(v=>(v/100).toFixed(2)).join(',')+','+crs)};
}
async function request(layer,bbox,fetcher,signal){
 const params=new URLSearchParams({SERVICE:'WFS',VERSION:'2.0.0',REQUEST:'GetFeature',
  TYPENAMES:layer,SRSNAME:crs,OUTPUTFORMAT:'application/json',COUNT:String(limit),BBOX:bbox});
 if(layer.startsWith('BDTOPO'))params.set('PROPERTYNAME',layer.endsWith('batiment')?'geometrie':'geometrie,nature');
 const response=await fetcher('https://data.geopf.fr/wfs/ows?'+params,
  {credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',redirect:'error',signal});
 if(!response.ok||Number(response.headers.get('content-length'))>6000000)throw Error('Volume ou service indisponible.');
 const body=await response.text();
 if(body.length>6000000)throw Error('Réponse trop grande.');
 const data=JSON.parse(body);
 if(data.type!=='FeatureCollection'||!Array.isArray(data.features)||data.features.length>=limit||
  Number(data.numberMatched??data.totalFeatures)>data.features.length)throw Error('Résultat incomplet.');
 return data.features;
}
function category(layer,properties){
 if(layer===1)return 'urban';
 if(layer===2){
  // Selected cereal, oilseed, pasture and grassland groups only.
  const group=Number(properties?.code_group??properties?.CODE_GROUP);
  return [1,2,3,4,5,6,7,18,19].includes(group)?'open':null;
 }
 const name=String(properties?.nature??properties?.NATURE??'').toLowerCase();
 if(/^(bois|forêt|foret|peupleraie)/.test(name))return 'forest';
 return /^(lande|haie|verger|vigne|broussaille)/.test(name)?'mixed':null;
}
function prepare(features,layer){
 const polygons=[];
 let vertices=0;
 for(const f of features){
  const cover=category(layer,f.properties),g=f.geometry;
  if(!cover||!g)continue;
  const parts=g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[];
  for(const rings of parts){
   if(!rings?.length)continue;
   let left=180,right=-180,top=-90,bottom=90;
   for(const ring of rings){
    if(ring.length<4||ring[0][0]!==ring.at(-1)[0]||ring[0][1]!==ring.at(-1)[1])throw Error('Anneau incomplet.');
    for(const [x,y] of ring){
     if(++vertices>180000||!Number.isFinite(x)||!Number.isFinite(y)||Math.abs(x)>180||Math.abs(y)>90)throw Error('Géométrie inutilisable.');
     left=Math.min(left,x);right=Math.max(right,x);top=Math.max(top,y);bottom=Math.min(bottom,y);
    }
   }
   polygons.push({rings,cover,left,right,top,bottom,feature:f});
  }
 }
 return polygons;
}
function inside(ring,x,y){
 let hit=false;
 for(let i=1;i<ring.length;i++){
  const [a,b]=ring[i-1],[c,d]=ring[i];
  if((b>y)!==(d>y)&&x<a+(c-a)*(y-b)/(d-b))hit=!hit;
 }
 return hit;
}
// A cluster is a simulation heuristic, not a land-use classification.
function nearby(ring,x,y,scale){
 for(let i=1;i<ring.length;i++){
  const a=(ring[i-1][0]-x)*scale,b=(ring[i-1][1]-y)*111195;
  const dx=(ring[i][0]-x)*scale-a,dy=(ring[i][1]-y)*111195-b;
  const t=Math.max(0,Math.min(1,-(a*dx+b*dy)/(dx*dx+dy*dy||1)));
  if((a+t*dx)**2+(b+t*dy)**2<=40**2)return true;
 }
 return false;
}
function classify(x,y,polygons){
 const scale=111195*Math.cos(y*Math.PI/180),buildings=new Set(),matches=new Set();
 for(const p of polygons){
  const radius=p.cover==='urban'?40:0;
  if(x<p.left-radius/scale||x>p.right+radius/scale||y<p.bottom-radius/111195||y>p.top+radius/111195)continue;
  if(radius){
   if(nearby(p.rings[0],x,y,scale))buildings.add(p.feature);
  }else if(inside(p.rings[0],x,y)&&!p.rings.slice(1).some(r=>inside(r,x,y)))matches.add(p.cover);
 }
 if(buildings.size>=3)matches.add('urban');
 return matches.size===1?[...matches][0]:'unknown';
}
async function profile({runs,length},polygons,signal){
 const rows=[];
 let lastYield=Date.now();
 for(const run of runs){
  let j=1;
  const distance=run.at(-1).length-run[0].length;
  const count=Math.ceil(distance/10);
  for(let i=0;i<count;i++){
   if(Date.now()-lastYield>16){
    await new Promise(resolve=>setTimeout(resolve,0));
    signal?.throwIfAborted();
    lastYield=Date.now();
   }
   const at=run[0].length+distance*(i+.5)/count;
   while(j<run.length-1&&run[j].length<at)j++;
   const a=run[j-1],b=run[j],t=(at-a.length)/(b.length-a.length);
   const cover=classify(a.longitude+t*(b.longitude-a.longitude),a.latitude+t*(b.latitude-a.latitude),polygons);
   const end=Math.round(run[0].length+distance*(i+1)/count);
   if(end<=(rows.at(-1)?.end??0))continue;
   if(rows.at(-1)?.cover===cover)rows.at(-1).end=end;
   else rows.push({end,cover});
   if(rows.length>256)throw Error('Terrain trop fragmenté. Utilise la saisie manuelle.');
  }
 }
 return rows.some(r=>r.cover!=='unknown')?terrainProfile(rows,length):[];
}
export async function detectTerrain(pose,{fetcher=globalThis.fetch,signal}={}){
 signal?.throwIfAborted();
 const track=snapshot(pose);
 // Layer deadlines are independent of cancellation by the user. A slow
 // service must not discard the other layers that have already arrived.
 const results=await Promise.allSettled(layers.map(async(layer,i)=>{
  const controller=new AbortController();
  const abort=()=>controller.abort();
  const timer=setTimeout(abort,8500);
  signal?.addEventListener('abort',abort,{once:true});
  try{
   const features=new Map();
   for(const box of track.boxes){
    controller.signal.throwIfAborted();
    const batch=await request(layer,box,fetcher,controller.signal);
    for(const f of batch)features.set(f.id??f,f);
   }
   return prepare([...features.values()],i);
  }finally{
   clearTimeout(timer);
   signal?.removeEventListener('abort',abort);
  }
 }));
 signal?.throwIfAborted();
 const valid=results.filter(r=>r.status==='fulfilled');
 if(!valid.length)throw Error('Cartographie IGN indisponible. Le calcul initial reste accessible.');
 const rows=await profile(track,valid.flatMap(r=>r.value),signal);
 return {rows,partial:valid.length!==layers.length};
}
