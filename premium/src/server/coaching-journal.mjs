// Called only after reduceRemoteCommand has authorized and normalized the fixes.
// Persist normalized points as well as the existing raw, idempotent audit trail.
const tracks=[['tracer','gpsPose'],['search','gpsSearch']];
export function gpsWrite(previous,state,batch){
 const full={p_state:state,p_delta:null};
 if(!batch||!previous||state.version!==previous.version+1)return full;
 const compact={...state,_gpsChunks:{tracer:0,search:0}},delta=[];
 for(const [role,key] of tracks){
  const gps=state[role]?.[key],next=gps?.segments;
  if(!next?.length)continue;
  const old=previous[role]?.[key]?.segments||[];
  if(next.length<old.length)return full;
  for(let i=0;i<next.length;i++){
   const before=old[i]||[],after=next[i];
   compact._gpsChunks[role]+=after.length;
   if(!after.length||after.length<before.length)return full;
   // A correction to an existing point needs a new full checkpoint.
   for(let j=0;j<before.length;j++){
    const a=before[j],b=after[j];
    if(Object.keys(a).length!==Object.keys(b).length||Object.keys(a).some(k=>a[k]!==b[k]))return full;
   }
   if(after.length>before.length)delta.push({role,idx:i,points:after.slice(before.length)});
  }
  compact[role]={...state[role],[key]:{...gps,segments:[]}};
 }
 return {p_state:compact,p_delta:delta};
}

// One atomic snapshot. Server use only, before projecting permissions.
// Keep the large arrays out of PostgreSQL's per-fix JSON aggregation path.
export function unpackGps(row){
 if(!row)return row;
 const {chunks,...base}=row;
 if(!row.state?._gpsChunks)return base;
 const {_gpsChunks,...state}=row.state;
 const counts={tracer:0,search:0};
 for(const {role,idx,points} of chunks||[]){
  const key=role==='tracer'?'gpsPose':role==='search'?'gpsSearch':null;
  const segments=state[role]?.[key]?.segments;
  if(!key||!segments||idx<0||idx>segments.length||!Array.isArray(points))throw Error('Journal GPS incomplet');
  if(idx===segments.length)segments.push([]);
  counts[role]+=points.length;
  for(const p of points)segments[idx].push(p);
 }
 if(counts.tracer!==_gpsChunks.tracer||counts.search!==_gpsChunks.search)throw Error('Journal GPS incomplet');
 return {...base,state};
}
