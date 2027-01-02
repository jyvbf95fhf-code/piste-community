// Wire format only. Always project permissions first. No cursor grants access.
const tracks=['pose','search'];
const matches=(p,c)=>c?.format===1&&p.id===c.id&&p.role===c.role&&p.mode===c.mode;
async function digest(segments){
 const bytes=new TextEncoder().encode(JSON.stringify(segments));
 const hash=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
}
export async function gpsCursor(p){
 if(!p||!globalThis.crypto?.subtle)return;
 const cursor={format:1,id:p.id,role:p.role,mode:p.mode};
 let useful=false;
 for(const key of tracks){
  const s=p[key]?.segments;
  if(!Array.isArray(s)||!s.length||!s.every(Array.isArray)||s.reduce((n,a)=>n+a.length,0)<32)continue;
  cursor[key]={count:s.length,last:s.at(-1).length,hash:await digest(s)};
  useful=true;
 }
 if(p.role==='observer'&&p.readOnly&&p.mode==='normal'&&p.map?.geographicRoute?.length){
  cursor.plan=await digest(p.map.geographicRoute);useful=true;
 }
 if(useful)return cursor;
}

export async function packGps(value,cursor){
 const p=value.projection;
 if(!p||!matches(p,cursor)||!globalThis.crypto?.subtle)return value;
 const projection={...p},gpsDelta={format:1};
 let changed=false;
 for(const key of tracks){
  const c=cursor[key],s=p[key]?.segments;
  if(!c||!Array.isArray(s)||!s.length||s.length!==c.count||!Array.isArray(s.at(-1))||
     !Number.isSafeInteger(c.last)||c.last<0||c.last>s.at(-1).length)continue;
  const prefix=[...s.slice(0,-1),s.at(-1).slice(0,c.last)];
  if(await digest(prefix)!==c.hash)continue;
  const tail=s.at(-1).slice(c.last);
  gpsDelta[key]=tail.length?await digest(s):c.hash;
  projection[key]={...p[key],segments:[tail]};
  changed=true;
 }
 return changed?{...value,projection,gpsDelta}:value;
}

export async function restoreGps(value,base){
 if(!Object.hasOwn(value,'gpsDelta'))return value;
 const {gpsDelta,...result}=value,p={...value.projection};
 if(!base||gpsDelta?.format!==1||p.id!==base.id||p.role!==base.role||p.mode!==base.mode||
    !tracks.some(k=>Object.hasOwn(gpsDelta,k)))throw Error('Base GPS incompatible.');
 for(const key of tracks){
  if(!Object.hasOwn(gpsDelta,key))continue;
  const s=base[key]?.segments,tail=p[key]?.segments;
  if(!Array.isArray(s)||!s.length||!Array.isArray(tail)||tail.length!==1||!Array.isArray(tail[0]))
   throw Error('Format GPS incomplet.');
  const segments=[...s.slice(0,-1),s.at(-1).concat(tail[0])];
  if(await digest(segments)!==gpsDelta[key])throw Error('Tracé GPS incomplet.');
  p[key]={...p[key],segments};
 }
 return {...result,projection:p};
}

// Observer protocol. Only compact a freshly authorized projection whose map
// explicitly shares its tracks. Old clients still receive the original shape.
export async function packLive(value,request){
 const p=value?.projection;
 if(request?.format!==1||p?.role!=='observer'||!p.readOnly||!p.map||
    p.map.gpsPose!==p.pose||p.map.gpsSearch!==p.search)return value;
 const {gpsPose,gpsSearch,...map}=p.map;
 let reuse;
 if(p.mode==='normal'&&map.geographicRoute?.length&&matches(p,request.cursor)&&request.cursor.plan&&
    globalThis.crypto?.subtle&&await digest(map.geographicRoute)===request.cursor.plan){
  reuse={id:p.id,hash:request.cursor.plan};delete map.geographicRoute;
 }
 const {gpsDelta,...packed}=await packGps({...value,projection:{...p,map}},request.cursor);
 return {...packed,liveTracks:{format:1,delta:gpsDelta??null,...(reuse?{reuse}:{})}};
}
export async function restoreLive(value,base){
 if(!value||!Object.hasOwn(value,'liveTracks'))return value;
 const {liveTracks,...body}=value;
 if(liveTracks?.format!==1||body.projection?.role!=='observer'||!body.projection.readOnly||
    !body.projection.map)throw Error('Carte Live incompatible.');
 const result=liveTracks.delta===null?body:await restoreGps({...body,gpsDelta:liveTracks.delta},base);
 const p=result.projection;
 let plan;
 if(liveTracks.reuse){
  if(p.mode!=='normal'||p.id!==liveTracks.reuse.id||base?.id!==p.id||base.mode!==p.mode||base.role!=='observer'||!base.readOnly||
     !base.map?.geographicRoute?.length||await digest(base.map.geographicRoute)!==liveTracks.reuse.hash)throw Error('Parcours préparé indisponible.');
  plan=base.map.geographicRoute;
 }
 return {...result,projection:{...p,map:{...p.map,...(plan?{geographicRoute:plan}:{}),gpsPose:p.pose,gpsSearch:p.search}}};
}
