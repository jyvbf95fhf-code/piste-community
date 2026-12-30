import * as gps from './coaching-gps-delta.mjs';
// Account-bound observer reads only; never joins a Coaching session or starts GPS.
export function createFriendLiveClient({ownerId,call,storage,onChange=()=>{},clock=Date.now}={}){
 let disposed=false,inflight=null,last=0,sessions=[],projection=null,selected=null,error='',loading=false,revision=0;
 const storageKey='piste-v2-hidden-coaching-lives:'+ownerId;
 const hidden=new Set(),traceChecks=new Map();
 try{const saved=JSON.parse(storage?.getItem(storageKey)||'[]');if(Array.isArray(saved))for(const id of saved.slice(-100))if(typeof id==='string')hidden.add(id);}catch{}
 const persistHidden=()=>{try{storage?.setItem(storageKey,JSON.stringify([...hidden].slice(-100)));}catch{}};
 const view=()=>({ownerId,selected,sessions:structuredClone(sessions.filter(s=>!hidden.has(s.id)||s.activity?.state!=='disconnected')),projection:projection?structuredClone(projection):null,error,loading});
 const disconnected={state:'disconnected',label:'Déconnecté · dernière réception conservée'};
 const failed=e=>{if([401,403].includes(e.status)){sessions=[];projection=null;}else{sessions=sessions.map(s=>({...s,activity:disconnected}));if(projection&&!projection.ended)projection={...projection,activity:disconnected};}error=e.message||'Live indisponible.';};
 const changed=()=>{if(!disposed)onChange(view());};
 let reading=null,nextRead=0,failures=0,sample=null,lastSample=null;
 function loadProjection(id,ticket){
  if(reading?.ticket===ticket)return reading.task;
  const started=clock();
  const task=(async()=>{
   try{
    const base=projection,body={operation:'community-live-read',sessionId:id};
    if(sample?.ticket===ticket&&clock()-sample.seen<90000){
     const {stamp,seen,kind}=sample;
     body.liveSample={stamp,seen,kind};
    }
    let cursor;
    if(base?.role==='observer'&&gps.restoreLive){
     try{cursor=await gps.gpsCursor(base);}catch{}
     if(disposed||ticket!==revision||selected!==id)return;
    }
    let result=await call(gps.restoreLive?{...body,liveTracks:{format:1,cursor}}:body);
    if(disposed||ticket!==revision||selected!==id)return;
    if(result?.liveTracks!==undefined){
     try{result=await gps.restoreLive(result,base);}
     catch{
      if(disposed||ticket!==revision||selected!==id)return;
      result=await call(body);
      if(result?.liveTracks!==undefined)throw Error('Carte Live incompatible.');
     }
    }
    if(disposed||ticket!==revision||selected!==id)return;
    const value=result?.projection;
    if(!value||(value.id??value.sessionId)!==id)throw Error('Live indisponible.');
    projection=value;error='';failures=0;
    sample=null;
    // Acknowledge a new point on the next authorized read without a separate network call.
    const kind=value.phase==='SEARCH_RUNNING'?'search':value.phase==='LAYING'?'pose':null;
    const stamp=Math.floor(value[kind]?.segments?.at(-1)?.at(-1)?.timestamp);
    const seen=clock();
    if(kind&&value.role==='observer'&&!value.isOwner&&Number.isSafeInteger(stamp)&&
       (lastSample?.ticket!==ticket||lastSample.kind!==kind||stamp>lastSample.stamp&&seen-lastSample.seen>=30000)){
     sample=lastSample={ticket,kind,stamp,seen};
    }
    nextRead=started+(clock()-started>=4000?10000:5000);
   }catch(e){
    if(disposed||ticket!==revision||selected!==id)return;
    failed(e);
    nextRead=[401,403].includes(e.status)?Infinity:clock()+Math.min(30000,10000*2**Math.min(failures++,2));
   }
  })();
  reading={ticket,task};
  task.finally(()=>{if(reading?.task===task)reading=null;});
  return task;
 }
 // Only the selected, authorized projection is needed to move the map.
 async function tick(){
  if(disposed||!selected||inflight||reading?.ticket===revision||clock()<nextRead||
     projection?.ended||projection?.status==='ended')return;
  const ticket=revision;
  await loadProjection(selected,ticket);
  if(!disposed&&ticket===revision)changed();
 }
 async function checkInactiveTraces(rows,ticket){
  const activeIds=new Set(rows.map(s=>s.id));
  for(const id of traceChecks.keys())if(!activeIds.has(id))traceChecks.delete(id);
  const candidates=selected?[]:rows.filter(s=>s.activity?.state==='disconnected'&&s.mode==='normal');
  const version=s=>s.version??s.updatedAt;
  const cached=s=>{const check=traceChecks.get(s.id);return check?.version===version(s)&&check?.until>clock()?check:null;};
  // Only inspect a few new inactive rows per refresh and retain no coordinates.
  await Promise.all(candidates.filter(s=>version(s)!=null&&!cached(s)).slice(0,3).map(async s=>{
   let empty=null,ended=false;
   try{
    const {projection:p}=await call({operation:'community-live-read',sessionId:s.id});
    if(p?.id===s.id){
     ended=p.ended===true;
     if(!ended&&p.version===s.version&&p.mode==='normal'&&p.activity?.state==='disconnected'&&p.map){
      empty=![p.map.gpsPose,p.map.gpsSearch].some(track=>track?.segments?.some(segment=>segment.length>0));
     }
    }
   }catch{}
   if(!disposed&&ticket===revision)traceChecks.set(s.id,{version:version(s),empty,ended,until:empty===null&&!ended?clock()+60000:Infinity});
  }));
  if(disposed||ticket!==revision)return;
  let changedHidden=false;
  sessions=rows.filter(s=>!cached(s)?.ended).map(s=>{
   const check=cached(s);
   if((s.activity?.state!=='disconnected'||check?.empty===false)&&hidden.delete(s.id))changedHidden=true;
   return {...s,canHide:s.activity?.state==='disconnected'&&check?.empty===true};
  });
  if(changedHidden)persistHidden();
 }
 function unchangedWaitingSession(rows){
  const row=rows.find(s=>s.id===selected);
  if(!row||!projection||projection.id!==selected||projection.ended||!projection.map||
     row.mode!=='normal'||projection.mode!==row.mode||!row.ownerId||row.ownerId!==projection.ownerId||
     !Number.isSafeInteger(row.version)||row.version!==projection.version||row.phase!==projection.phase||
     !['TRACK_FINISHED','LAYING_WAIT','SEARCH_READY'].includes(row.phase))return false;
  // The list was freshly authorized. Only reuse static geometry while waiting.
  projection={...projection,activity:row.activity};
  return true;
 }
 async function refresh(force=false){if(disposed)return;if(inflight)return inflight;if(!force&&clock()-last<15000)return;last=clock();loading=true;
  const ticket=revision;inflight=(async()=>{try{const result=await call({operation:'community-live-list'});if(disposed||ticket!==revision)return;if(result.version!==1||!Array.isArray(result.sessions))throw Error('Liste Live indisponible.');sessions=result.sessions;error='';await checkInactiveTraces(result.sessions,ticket);if(selected&&ticket===revision&&(force||!unchangedWaitingSession(result.sessions)))await loadProjection(selected,ticket);}catch(e){if(!disposed&&ticket===revision){failed(e);}}finally{inflight=null;loading=false;changed();}})();changed();return inflight;
 }
 // A reconnect may arrive while the previous network request is still failing.
 let lastResume=-Infinity;
 async function resume(){
  const ticket=revision;
  if(reading?.ticket===ticket)await reading.task;
  if(disposed||ticket!==revision||!selected||nextRead===Infinity||
     projection?.ended||projection?.status==='ended'||clock()-lastResume<2000)return;
  if(!failures&&clock()<nextRead)return;
  lastResume=clock();
  await loadProjection(selected,ticket);
  if(!disposed&&ticket===revision)changed();
 }
 return {view,refresh,tick,resume,hide(id){
  if(disposed||!sessions.some(s=>s.id===id&&s.activity?.state==='disconnected'&&s.canHide))return false;
  hidden.add(id);persistHidden();changed();return true;
 },async open(id){if(disposed)return;if(selected===id&&projection)return;selected=id;projection=null;error='';failures=0;lastResume=-Infinity;nextRead=0;const ticket=++revision;await loadProjection(id,ticket);changed();},close(){sample=lastSample=null;selected=null;projection=null;revision++;},dispose(){sample=lastSample=null;disposed=true;revision++;sessions=[];projection=null;traceChecks.clear();}};
}
