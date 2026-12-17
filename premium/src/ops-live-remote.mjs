import {breaks,decodeAttempt,liveSegmentId} from './ops-departures.mjs';
import {liveActivity} from './live-activity.mjs';
import {projectOpsGpsLive,opsLiveFreshness} from './ops-live-contract.mjs';
import {createOpsLiveQueue} from './ops-live-sync.mjs';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(x);
export function opsLiveProjection(r,previous=null,priorTrack=null){
 const points=r.points||[],n=previous?.points?.length||0;
 // readTrack retains the exact prefix objects only for a valid cursor. A full
 // reread after a conflict or change of generation must rebuild the geometry.
 const extend=priorTrack&&n>0&&previous.id===r.id&&previous.generation===r.generation&&
  points[n-1]===previous.points[n-1]&&priorTrack.segments.length>0;
 const segments=extend?priorTrack.segments.slice():[];
 const departures=extend?(priorTrack.departures||[]).slice():[];
 let segment=extend?points[n-1].segmentId:null,attempt=decodeAttempt(segment);
 if(extend&&points[n]?.segmentId===segment)segments[segments.length-1]=segments.at(-1).slice();
 for(let i=extend?n:0;i<points.length;i++){
  const p=points[i];
  if(segment!==p.segmentId){
  const next=decodeAttempt(p.segmentId);
  if(segments.length&&next!==attempt)departures.push({index:segments.length});
  attempt=next;segments.push([]);segment=p.segmentId;}const timestamp=Date.parse(p.capturedAt);segments.at(-1).push({latitude:p.latitude,longitude:p.longitude,accuracy:p.accuracy,timestamp,receivedAt:timestamp});}
 const m=r.metadata||{};return {sessionId:r.id,sessionType:'ops',role:'ops_trace_observer',roleLabel:'Observateur de trace OPS',readOnly:true,canAct:false,ended:r.closed===true||m.state==='Fin de piste',status:r.closed===true||m.state==='Fin de piste'?'ended':'active',state:m.state,missionFinished:r.missionFinished===true,outcome:r.outcome??null,dogName:m.dogName??null,handlerName:m.handlerName??null,events:m.events||[],trackAge:m.trackAge??null,trackingSeconds:m.trackingSeconds??null,distance:r.distanceM,corridor:null,lastPositionAt:Date.parse(r.lastPositionAt),gpsTrack:{...(departures.length?{departures}:{}),provenance:'device-geolocation',phase:r.closed?'finished':'recording',segments,distanceM:r.distanceM},trace:[]};
}
export function createOpsLiveRemote({ownerId,storage,call,locks=globalThis.navigator?.locks,online=()=>globalThis.navigator?.onLine!==false,clock=Date.now,onChange=()=>{}}={}){
 if(!uuid(ownerId)||!storage||typeof call!=='function')throw Error('Identité et stockage OPS requis.');
 const key='piste-v2-ops-live-remote:'+ownerId;let saved={ownerId,missions:{}};
 const raw=storage.getItem(key);if(raw!==null){saved=JSON.parse(raw);if(saved.ownerId!==ownerId||!saved.missions||typeof saved.missions!=='object')throw Error('Stockage OPS illisible : original conservé.');}
 let disposed=false,epoch=0,connection='idle',sessions=[],notices=[],invitations=[],directory=[],directoryLoading=null,projections=new Map(),rawRows=new Map(),refreshing=null,lastAuxiliary=-Infinity,auxiliaryRequested=false,retryPaused=false;const busy=new Map(),failures=new Map();
 const save=()=>storage.setItem(key,JSON.stringify(saved));
 const active=()=>{if(disposed)throw Error('Suivi OPS fermé.');};
 const pausedError=()=>Object.assign(Error('Synchronisation Live en pause après plusieurs échecs. Réessayez manuellement.'),{retryPaused:true});
 const send=async body=>{active();if(retryPaused)throw pausedError();
  if(!online())throw Error('Réseau indisponible.');
  const requestKey=JSON.stringify([body.operation,body.id||'',body.type||'']);try{const result=await call(body);active();failures.delete(requestKey);return result;}catch(error){if(disposed)throw error;if(online()&&![400,401,403,404].includes(error.status)){const count=(failures.get(requestKey)||0)+1;failures.set(requestKey,count);if(count>=3){retryPaused=true;connection='paused';for(const [id,p] of projections)if(!p.ended)projections.set(id,{...p,activity:{state:'disconnected',label:'Synchronisation en pause · dernière réception conservée'}});onChange();}}throw error;}};
 const view=()=>({connection,retryPaused,sessions:structuredClone(sessions.map(s=>({...s,ended:projections.get(s.id)?.ended===true}))),notifications:structuredClone(notices),invitations:structuredClone(invitations),directory:structuredClone(directory)});
 async function read(id){const result=await send({operation:'head',id});if(!result)throw Object.assign(Error('Accès refusé.'),{status:403});return result;}
 async function readTrack(item,previous=null){
  let retained=previous&&previous.generation===item.generation?previous:null;
  for(let attempt=0;attempt<3;attempt++){
   try{
    const result=await send({operation:'read',id:item.id,after:retained?.lastSequence||0,version:attempt===0?item.version:undefined});
    const points=[...(retained?.points||[]),...result.points];let after=points.at(-1)?.sequence||0;
    const target=result.lastSequence;
    while(after<target){
     const page=await send({operation:'read',id:item.id,after,version:result.version});
     if(page.version!==result.version||page.generation!==result.generation)throw Object.assign(Error('Version GPS modifiée.'),{status:409});
     if(!page.points?.length||page.points[0].sequence<=after||page.points.at(-1).sequence<=after)throw Error('Page GPS incomplète.');
     points.push(...page.points);after=points.at(-1).sequence;
    }
    return {...result,points};
   }catch(error){if(error.status!==409||attempt>=2||retryPaused)throw error;retained=null;}
  }
 }
 async function refresh({auxiliaryInterval=0}={}){if(retryPaused)return;if(refreshing){if(auxiliaryInterval===0)auxiliaryRequested=true;return refreshing;}auxiliaryRequested=auxiliaryInterval===0;const ticket=++epoch;
  refreshing=(async()=>{try{const list=await send({operation:'list'}),next=new Map(),nextRaw=new Map();for(const item of list){try{const previous=rawRows.get(item.id),row=previous&&previous.generation===item.generation&&previous.version===item.version?previous:await readTrack(item,previous);nextRaw.set(item.id,row);
    // Reuse geometry only after this observer's authorized list confirms the same version.
    const cached=row===previous&&projections.get(item.id);
    const p=cached?{...cached}:opsLiveProjection(row,previous,projections.get(item.id)?.gpsTrack);
    p.activity=liveActivity({ended:p.ended,lastPositionAt:p.lastPositionAt,updatedAt:item.updatedAt||row.updatedAt,now:clock()});p.isOwner=item.isOwner===true||item.ownerId===ownerId||Object.values(saved.missions).some(m=>m.id===item.id);p.ownerId=p.isOwner?ownerId:item.ownerId||null;next.set(item.id,p);}catch(e){if(![401,403].includes(e.status))throw e;}}
   let notifications=notices,pending=invitations;const auxiliaryDue=auxiliaryRequested||clock()-lastAuxiliary>=auxiliaryInterval;if(auxiliaryDue){
    // Wait for both requests before releasing the refresh lock. Prioritize access loss.
    const results=await Promise.allSettled([send({operation:'notifications'}),send({operation:'invitations'})]);
    const failure=results.find(r=>r.status==='rejected'&&[401,403].includes(r.reason?.status))||results.find(r=>r.status==='rejected');
    if(failure)throw failure.reason;
    [notifications,pending]=results.map(r=>r.value);
   }if(!disposed&&ticket===epoch){const allowed=list.filter(x=>next.has(x.id));
    // Keep the 30 s heartbeat, but avoid rebuilding an unchanged map between updates.
    const changed=auxiliaryDue||connection!=='connected'||JSON.stringify(allowed)!==JSON.stringify(sessions)||
     allowed.some(({id})=>{
      const before=projections.get(id),after=next.get(id);
      return !before||before.gpsTrack!==after.gpsTrack||before.activity?.state!==after.activity.state||
       before.activity?.label!==after.activity.label||before.ownerId!==after.ownerId||before.isOwner!==after.isOwner;
     });
    sessions=allowed;projections=next;rawRows=nextRaw;notices=notifications;invitations=pending;if(auxiliaryDue)lastAuxiliary=clock();connection='connected';if(changed)onChange();}
  }catch(e){if(!disposed&&ticket===epoch){connection=retryPaused?'paused':[401,403].includes(e.status)?'forbidden':'offline';if(connection==='forbidden'){projections.clear();rawRows.clear();sessions=[];notices=[];invitations=[];}else for(const [id,p] of projections)if(!p.ended)projections.set(id,{...p,activity:{state:'disconnected',label:'Déconnecté · dernière réception conservée'}});onChange();}}finally{refreshing=null;}})();return refreshing;
 }
 async function command(state,type,payload,expected=state.version,recheckCursor=false){
  if(!state.pending){state.pending={operation:'command',id:state.id,commandId:crypto.randomUUID(),expectedVersion:expected,type,payload};save();}
  for(let attempt=0;;attempt++)try{const result=await send(state.pending);state.version=result.version;state.generation=result.generation;state.pending=null;save();return result;}catch(error){if(error.status!==409||attempt>=2)throw error;const latest=await read(state.id);
   if(recheckCursor){
    // The optimistic write was rejected. Keep the durable frame queued and
    // rebuild the batch from the authoritative sequence, never a stale offset.
    rawRows.delete(state.id);
    state.pending=null;
    if(latest.generation!==state.generation){save();throw error;}
    state.version=latest.version;save();return {retryFrom:latest};
   }
   state.version=latest.version;state.pending.expectedVersion=latest.version;save();}
 }
 async function flushObserverFinish(state,{explicit=false}={}){
  if(!state.observerFinishPending||!state.closed||state.stopped)return;
  if(state.observerFinishPending.refused&&!explicit)return;
  try{await send({operation:'finish-observer',id:state.id,seconds:state.observerFinishPending.seconds});}
  catch(error){
   // A rejected duration is not an acknowledgement. Avoid automatic replay storms.
   if(error.status===400){state.observerFinishPending.refused=true;save();throw error;}
   if(![403,404].includes(error.status))throw error;
  }
  state.observerFinishPending=null;save();
 }
 async function finishBroadcast(missionId,{cleanupOnly=false,completedMission=null}={}){
  const state=saved.missions[missionId];
  if(!state?.id)return;
  if(completedMission&&state.policy?.share_live===true&&!state.stopped){
   const elapsed=completedMission.trackingElapsedMs;
   state.observerFinishPending={seconds:Number.isFinite(elapsed)&&elapsed>=0?Math.floor(elapsed/1000):null};
   save();
  }
  if(!state.closed){
   if(cleanupOnly&&state.pending&&!['close','stop-sharing','revoke'].includes(state.pending.type)){
    state.retainedPending=state.pending;state.pending=null;
   }
   state.ending=true;save();
   if(state.pending)await command(state);
   const latest=await read(state.id);state.version=latest.version;
   if(!latest.closed)await command(state,'close',{});
   state.closed=true;state.ending=false;save();
  }
  if(!cleanupOnly)await flushObserverFinish(state,{explicit:true});
 }

 async function sync(mission,policy){
  active();
  // OPS stores the whole track locally. Avoid queuing repeated copies
  // during a known outage. Explicit stop and revocation still persist.
  if(!online()&&policy.share_live&&mission.status==='En cours')return;
  let state=saved.missions[mission.id];if(state?.ending)return finishBroadcast(mission.id);
  if(state){state.policy={share_live:policy.share_live===true,notify_observers:policy.notify_observers!==false,projectionOptions:structuredClone(policy.projectionOptions||{})};save();}
  if(!policy.share_live){if(state&&!state.stopped){if(state.pending?.type!=='stop-sharing'){if(state.pending){state.retainedPending=state.pending;state.pending=null;save();}try{state.version=(await read(state.id)).version;}catch(e){if(e.status!==403)throw e;state.stopped=true;if(state.version===-1)state.id=null;save();return;}}await command(state,'stop-sharing',{});state.stopped=true;save();}return;}
  if(mission.status!=='En cours'&&!state)return;
  if(mission.ownerUserId!==ownerId)throw Error('Mission appartenant à un autre compte.');
  const frame=projectOpsGpsLive(mission,policy);if(!frame)return;
  if(state?.closed){await flushObserverFinish(state);return;}
  if(!state){state=saved.missions[mission.id]={id:null,version:-1,generation:1,stopped:false,policy:{share_live:true,notify_observers:policy.notify_observers!==false,projectionOptions:structuredClone(policy.projectionOptions||{})}};save();}
  if(state.pending)await command(state);
  if(!state.id||state.stopped){
   const ticket=await send({operation:'prepare-publication',localMissionId:state.wireMissionId||mission.id,...(state.id?{id:state.id}:{})});state.id=ticket.id;save();
   await command(state,'publish',{...ticket,id:undefined,localMissionId:state.wireMissionId||mission.id,options:policy.projectionOptions,notifyObservers:policy.notify_observers,metadata:{state:frame.state==='Fin de piste'?'En cours':frame.state,...(frame.handlerName?{handlerName:frame.handlerName}:{})},captureStartedAt:new Date(frame.gpsTrack?.startedAt||Date.now()).toISOString()},ticket.creationExpectedVersion);
   state.stopped=false;state.latest=null;save();
  }
  const queue=createOpsLiveQueue({storage,ownerId,missionId:state.wireMissionId||mission.id});const encoded=JSON.stringify([frame,policy.projectionOptions,policy.notify_observers]);
  if(state.latest!==encoded){queue.append({generation:state.generation,sequence:(state.localSequence||0)+1,frame:{...frame,sessionId:state.wireMissionId||mission.id}});state.localSequence=(state.localSequence||0)+1;state.latest=encoded;save();}
  for(const item of queue.list()){
   if(item.generation!==state.generation)continue;
   const segments=item.frame.gpsTrack?.segments||[],starts=breaks(item.frame.gpsTrack);
   const total=segments.reduce((n,segment)=>n+segment.length,0);
   const cached=rawRows.get(state.id);
   let optimistic=connection==='connected'&&cached?.id===state.id&&cached.closed===false&&
    cached.generation===state.generation&&cached.version===state.version&&projections.get(state.id)?.isOwner===true&&
    Number.isSafeInteger(cached.lastSequence)&&cached.lastSequence>=0&&cached.lastSequence<total;
   let current=optimistic?cached:await read(state.id);
   for(;;){
    if(current.closed){state.closed=true;save();return;}
    if(current.generation!=null&&current.generation!==state.generation)throw Error('Diffusion OPS remplacée.');
    state.version=current.version;
    const points=[];let sequence=0;
    for(const [i,segment] of segments.entries())for(const point of segment){sequence++;if(sequence>current.lastSequence)points.push({sequence,segmentId:liveSegmentId(i,starts),latitude:point.latitude,longitude:point.longitude,accuracy:point.accuracy,capturedAt:new Date(point.timestamp).toISOString()});}
    let retry=null;
    for(let i=0;i<points.length;i+=60){
     const result=await command(state,'gps-batch',{generation:state.generation,points:points.slice(i,i+60)},state.version,optimistic);
     if(optimistic&&result.retryFrom){retry=result.retryFrom;break;}
    }
    if(!retry)break;
    optimistic=false;current=retry;
   }
   const f=item.frame,metadata={state:f.state,trackingSeconds:f.trackingSeconds,...(f.dogName?{dogName:f.dogName}:{}),...(f.handlerName?{handlerName:f.handlerName}:{}),...(f.trackAge?{trackAge:f.trackAge}:{}),events:f.events};
   await command(state,'update',{metadata,options:policy.projectionOptions,notifyObservers:policy.notify_observers});queue.acknowledge(item.id);
   if(f.state==='Fin de piste'){state.closed=true;state.observerFinishPending={seconds:f.trackingSeconds};save();await flushObserverFinish(state);break;}
  }
 }
 return {async retry(){active();if(refreshing)await refreshing;failures.clear();retryPaused=false;return refresh();},async cleanupAfterAccessLoss(){active();sessions=[];projections.clear();rawRows.clear();notices=[];invitations=[];connection='forbidden';onChange();for(const [id,state] of Object.entries(saved.missions))if(state.id&&!state.closed){try{await this.endBroadcast(id,{cleanupOnly:true});}catch(e){if(e.status!==403)throw e;const current=saved.missions[id];if(current){current.closed=true;current.ending=false;save();}}}},view,refresh,
  hasOpenSessions:()=>sessions.some(s=>!s.closed&&!projections.get(s.id)?.ended),
  hasActiveBroadcast(missions,policyFor,includeObservers=true){return missions.some(m=>m.ownerUserId===ownerId&&m.status==='En cours'&&policyFor(m.id,m).share_live===true&&!saved.missions[m.id]?.closed&&!saved.missions[m.id]?.ending)||includeObservers&&sessions.some(s=>!s.closed&&!projections.get(s.id)?.ended);},
  broadcastEnded:id=>saved.missions[id]?.closed===true||saved.missions[id]?.ending===true,
  async resumeBroadcast(mission,policy){active();if(mission.ownerUserId!==ownerId||mission.status!=='En cours'||!policy.share_live)throw Error('Reprise Live non autorisée.');const prior=busy.get(mission.id);const resume=async()=>{const raw=storage.getItem(key);if(raw){const latest=JSON.parse(raw);if(latest.ownerId!==ownerId)throw Error('Compte différent.');saved=latest;}const old=saved.missions[mission.id];if(!old?.closed)throw Error('Clôturez la diffusion avant de la reprendre.');saved.missions[mission.id]={id:null,version:-1,generation:1,stopped:true,wireMissionId:mission.id+':live:'+crypto.randomUUID(),policy:structuredClone(policy)};save();return sync(mission,policy);};const task=(async()=>{if(prior)await prior;if(locks)return locks.request('piste-ops-live:'+ownerId,resume);return resume();})();busy.set(mission.id,task);try{return await task;}finally{if(busy.get(mission.id)===task)busy.delete(mission.id);}},isOwn:id=>sessions.some(s=>s.id===id&&s.isOwner===true)||Object.values(saved.missions).some(m=>m.id===id)||projections.get(id)?.isOwner===true,
  async endBroadcast(missionId,options={}){active();const prior=busy.get(missionId);const task=(async()=>{if(prior)await prior.catch(()=>{});if(locks)return locks.request('piste-ops-live:'+ownerId,async()=>{const raw=storage.getItem(key);if(raw){const latest=JSON.parse(raw);if(latest.ownerId!==ownerId)throw Error('Compte différent.');saved=latest;}return finishBroadcast(missionId,options);});return finishBroadcast(missionId,options);})();busy.set(missionId,task);try{return await task;}finally{if(busy.get(missionId)===task)busy.delete(missionId);}},storedPolicy:id=>structuredClone(saved.missions[id]?.policy||null),publicationId:id=>saved.missions[id]?.id||id,projection:id=>{const remote=saved.missions[id]?.id||id;return projections.get(remote)||null;},freshness:id=>opsLiveFreshness(projections.get(saved.missions[id]?.id||id)),
  async loadDirectory(){if(directoryLoading)return directoryLoading;directoryLoading=send({operation:'directory'}).then(rows=>{directory=rows;onChange();return rows;}).catch(e=>{directoryLoading=null;throw e;});return directoryLoading;},
  async acceptInvite(id){return send({operation:'accept-invite',id,commandId:crypto.randomUUID()});},
  async revoke(id,userId){const r=await read(id);return send({operation:'command',id,commandId:crypto.randomUUID(),expectedVersion:r.version,type:'revoke',payload:{userId}});},
  async syncMission(mission,policy){if(busy.has(mission.id))return busy.get(mission.id);const task=(async()=>{try{if(locks)return await locks.request('piste-ops-live:'+ownerId,()=>{const latest=storage.getItem(key);if(latest!==null){const parsed=JSON.parse(latest);if(parsed.ownerId!==ownerId||!parsed.missions)throw Error('Stockage OPS invalide.');saved=parsed;}return sync(mission,policy);});if(typeof window!=='undefined')throw Error('Verrouillage multi-onglets OPS indisponible.');return await sync(mission,policy);}catch(e){connection=retryPaused?'paused':[401,403].includes(e.status)?'forbidden':'offline';throw e;}})().finally(()=>busy.delete(mission.id));busy.set(mission.id,task);return task;},
  canPublishOutcome(missionId){const state=saved.missions[missionId];return !!state?.id&&!state.stopped&&state.policy?.share_live===true;},
  async publishOutcome(missionId,outcome){
   const state=saved.missions[missionId];
   if(!this.canPublishOutcome(missionId))throw Error('Diffusion OPS indisponible.');
   if(!state.closed)await this.endBroadcast(missionId);
   return send({operation:'finish-observer',id:state.id,outcome});
  },
  async setHabitual(userId,enabled){if(!uuid(userId))throw Error('Compte réel requis : aucun alias de démonstration accepté.');return send({operation:'habitual',userId,enabled:enabled===true});},
  async invite(id,userId){if(!uuid(userId))throw Error('Compte réel requis.');const r=await read(id);return send({operation:'command',id,commandId:crypto.randomUUID(),expectedVersion:r.version,type:'invite',payload:{recipientId:userId,expiresAt:new Date(Date.now()+3600000).toISOString()}});},
  async join(id,token,expectedVersion){return send({operation:'command',id,commandId:crypto.randomUUID(),expectedVersion,type:'join',payload:{token}});},
  async markRead(id){const r=await read(id);return send({operation:'command',id,commandId:crypto.randomUUID(),expectedVersion:r.version,type:'mark-notification-read',payload:{}});},
  dispose(){disposed=true;epoch++;connection='disconnected';projections.clear();rawRows.clear();sessions=[];notices=[];invitations=[];directory=[];}
 };
}

