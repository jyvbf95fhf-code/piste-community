import {localProgress} from './coaching-local-progress.mjs';
import {unreadTeamMessages} from './coaching-team-messages.mjs';
import {RETURN_LATER_MESSAGE} from './coaching-pose-handoff.mjs';
import {loadCoachingTeamCatalogue} from './coaching-team.mjs';
import {createCoachingRemoteQueue} from './coaching-remote-queue.mjs';
import {createCoachingRemoteTransport} from './coaching-remote-transport.mjs';
import {createGpsSensor} from './coaching-gps-sensor.mjs';
import {normalizeGpsFix} from './coaching-gps-model.mjs';
export function createCoachingRemoteController({client,onLocal=()=>{},onChange=()=>{},onWalkingFix=()=>{},navigator=globalThis.navigator,document=globalThis.document,storage,weatherService=null}={}){
 const progress=localProgress();
 const redraw=()=>{try{onLocal()}catch{/* A drawing error must not interrupt storage. */}};
 let lastMediaFix=null,latestFix=null;
 const lastGpsAt=()=>latestFix?.phase===projection?.phase?latestFix?.at:null;
 let transport=null,queue=null,projection=null,status='',pending=false,gpsAttention=false,user=null,kind=null,sequence=0,segment=crypto.randomUUID(),starting=false,pendingStart=null,startAssist,saving=Promise.resolve(),disposed=false,poller=null,connectionEpoch=0;
 const finalPhase=p=>['DEBRIEF','ARCHIVED','CANCELLED','INTERRUPTED','LEFT'].includes(p?.phase);
 let deferred=null;
 const cancelDeferred=()=>{if(deferred!==null)clearTimeout(deferred);deferred=null;};
 const stopPolling=()=>{cancelDeferred();if(poller!==null)clearInterval(poller);poller=null;};
 const changed=()=>{if(!disposed)onChange(view());};const note=message=>{if(status===message)return;status=message;changed();};
 const canResume=()=>!disposed&&!pending&&!starting&&!!transport&&!!projection&&(
  kind==='pose'&&projection.phase==='LAYING'&&projection.role===(projection.poseRecorder??'traceur')||
  kind==='search'&&projection.phase==='SEARCH_RUNNING'&&projection.role==='driver'&&projection.trackingState!=='paused');
 const sensor=createGpsSensor({navigator,document,canResume,async verifyResume(){
  const target=transport,id=projection.id;
  const result=await target.checkAfterReturn();
  return target===transport&&result.projection?.id===id&&result.projection.version===projection?.version;
 },onStatus:s=>{const before=status;if(['acquiring','denied','unsupported','unavailable','hidden','stale'].includes(s))gpsAttention=true;if(['denied','unsupported','unavailable','hidden','stale'].includes(s)){pendingStart=null;starting=false;pending=false;}note(({denied:'Localisation refusée : autorisez Safari puis réessayez.',unsupported:'GPS indisponible dans ce navigateur.',acquiring:'Acquisition GPS en cours…',hidden:'GPS suspendu · vérifiez la séance puis reprenez le GPS si nécessaire.',stale:'Délai GPS dépassé : réessayez à ciel ouvert.',unavailable:'GPS indisponible : réessayez.'})[s]||status);if(before===status&&(s==='hidden'||s==='acquiring'))changed();},onGap:()=>{lastMediaFix=null;segment=crypto.randomUUID();},onFix(position){if(disposed)return;const fix=normalizeGpsFix(position,Date.now());if(!fix){gpsAttention=true;if(pendingStart||kind)note('Position GPS non retenue : précision requise ≤ 30 m et position récente. Attendez à ciel ouvert.');return;}if(gpsAttention&&sensor.alert()){status='GPS repris';changed();}gpsAttention=false;if(kind==='pose'&&projection?.phase==='LAYING'||kind==='search'&&projection?.phase==='SEARCH_RUNNING'){
   latestFix={phase:projection.phase,at:fix.timestamp};
   try{onWalkingFix(projection.id,fix,position.coords.heading,position.coords.speed);}catch{/* A map failure must not interrupt GPS recording. */}
  }if(kind==='search'&&projection?.role==='driver'||kind==='pose'&&projection?.role==='traceur')lastMediaFix=fix;position={timestamp:position.timestamp,coords:{latitude:position.coords.latitude,longitude:position.coords.longitude,accuracy:position.coords.accuracy}};
  if(pendingStart&&!starting){const command=pendingStart,config=startAssist,epoch=connectionEpoch,target=transport;pendingStart=null;starting=true;saving=saving.then(async()=>{if(disposed||epoch!==connectionEpoch)return;try{await target.sendCommand(command,{fix:position,segmentId:segment,...(command==='start-search'&&config?{assistance:config}:{})});if(disposed||epoch!==connectionEpoch)return;progress.started(segment);starting=false;pending=false;note(sensor.running()?'GPS réel · synchronisé':'GPS suspendu : reprise explicite nécessaire.');if(weatherService){const weatherKind=command==='start-pose'?'pose':'search';void weatherService.get(position.coords).then(weather=>{if(weather&&!disposed&&epoch===connectionEpoch)return target.sendCommand('capture-weather',{kind:weatherKind,weather});}).catch(()=>{});}}catch(e){if(disposed||epoch!==connectionEpoch)return;sensor.stop();starting=false;pending=false;note(e.message);}});return;}
  if(starting&&projection?.trackingState==='paused')return;
  if(kind&&transport&&(['LAYING','SEARCH_RUNNING'].includes(projection?.phase)||starting)){const point={timestamp:position.timestamp,coords:{latitude:position.coords.latitude,longitude:position.coords.longitude,accuracy:position.coords.accuracy},capturedAt:Date.now(),segmentId:segment,sequence:++sequence};
   // Bind a fix at capture time. Navigation clears projection before the
   // promise chain runs, and the next session has its own queue.
   const destination=queue,recording=kind,epoch=connectionEpoch,confirmed=['LAYING','SEARCH_RUNNING'].includes(projection?.phase);
   if(confirmed){progress.capture(recording,point);redraw()}
   saving=saving.then(()=>{
    if(confirmed||epoch===connectionEpoch&&['LAYING','SEARCH_RUNNING'].includes(projection?.phase))
    {
     if(!confirmed&&epoch===connectionEpoch){progress.capture(recording,point);redraw()}
     return destination.appendPoint(recording,point);
    }
   }).catch(e=>{
    if(epoch!==connectionEpoch||disposed)return;
    progress.storageError();redraw();sensor.stop();gpsAttention=true;note('Écriture GPS en attente. Gardez cette page ouverte. '+e.message);
   });}
 }});
 const view=()=>({projection:projection?structuredClone(projection):null,status,pending,gpsRunning:sensor.running(),gpsAlert:sensor.alert(),lastGpsAt:lastGpsAt()});
 async function connect(sessionId){if(disposed)throw Error('Connexion partagée fermée.');const epoch=++connectionEpoch;const active=()=>{if(disposed||epoch!==connectionEpoch)throw Error('Connexion fermée ou remplacée.');};sensor.stop();progress.accept(null);projection=null;sequence=0;segment=crypto.randomUUID();lastMediaFix=null;latestFix=null;pendingStart=null;starting=false;pending=false;gpsAttention=false;kind=null;status='';stopPolling();transport?.disconnect();
  if(queue){
   const previous=queue;
   await saving;active();
   await previous.retryLocal();active();
  }
  const result=await client.auth.getUser();active();if(result.error||!result.data.user)throw Error('Connexion requise.');user=result.data.user;queue=createCoachingRemoteQueue({storage,userId:user.id,sessionId});transport=createCoachingRemoteTransport({client,queue,sessionId,online:()=>navigator?.onLine!==false,onProjection:p=>{if(epoch!==connectionEpoch||disposed)return;progress.accept(p);projection=p;if(p){sequence=Math.max(sequence,p.recorderSequence||0);if(finalPhase(p)){sensor.stop();stopPolling();}
    else if(kind&&!starting&&!pendingStart&&
     (kind==='pose'&&(p.phase!=='LAYING'||p.role!==(p.poseRecorder??'traceur'))||
      kind==='search'&&(p.phase!=='SEARCH_RUNNING'||p.role!=='driver')))sensor.stop();}else{sensor.stop();stopPolling();}changed();},onStatus:message=>{if(message==='Synchronisé'&&(pending||gpsAttention))return;note(message);}});await transport.getProjection();active();const pendingBatches=await queue.listPending();active();for(const batch of pendingBatches)for(const point of batch.points){sequence=Math.max(sequence,point.sequence);progress.capture(batch.kind,point,true)}redraw();await transport.subscribe();active();if(!finalPhase(projection)){
  // Local capture is independent from network cadence.
  let busy=false,retryAt=0,failures=0;
  poller=setInterval(()=>{
   if(busy||pending||Date.now()<retryAt||navigator?.onLine===false||document?.visibilityState==='hidden')return;
   busy=true;
   void flush(true).then(()=>{
    failures=0;
    // An acknowledged slow write should not cost an extra assisted alert cycle.
    // busy still serializes requests, and idle reads keep their own backoff.
    const assisting=sensor.running()&&projection?.role==='driver'&&projection.phase==='SEARCH_RUNNING'&&projection.assistance&&projection.trackingState==='active';
    retryAt=!assisting&&transport?.congested?.()?Date.now()+5000:0;
   },error=>{
    retryAt=Date.now()+(error?.status===402?60000:Math.min(30000,5000*2**Math.min(++failures,3)));
   }).finally(()=>{busy=false;});
  },5000);
 }return projection;}
 // Only postpone empty periodic reads. Never defer the GPS queue itself.
 async function poll(target){
  if(disposed||target!==transport||!projection||finalPhase(projection))return;
  cancelDeferred();
  if(navigator?.onLine===false||document?.visibilityState==='hidden')return;
  const wait=target.pollDelay();
  if(!wait)return target.getProjection();
  deferred=setTimeout(()=>{
   deferred=null;
   void poll(target).catch(e=>{if(!disposed&&target===transport)note(e.message);});
  },wait);
 }
 async function flush(periodic=false){const target=transport;await saving;if(!target||target!==transport||disposed)return;
  try{
   if(navigator?.onLine===false){await queue.retryLocal();return;}
   const refreshed=await target.flush(periodic);if(!refreshed&&target===transport&&!disposed)await (periodic?poll(target):target.getProjection());}
  catch(e){if(target===transport&&!disposed){progress.fail();note(e.message)}throw e;}}
 const api=createCoachingRemoteTransport({client});
 return {view,connect,localFrame:progress.frame,gpsAlert:sensor.alert,lastGpsAt,localMediaFix:sessionId=>projection?.id===sessionId&&(projection.role==='driver'&&projection.phase==='SEARCH_RUNNING'||projection.role==='traceur'&&projection.phase==='LAYING')?lastMediaFix:null,async createSession(input,{onCreated=()=>{}}={}){const id=crypto.randomUUID();const result=await api.call({operation:'create',sessionId:id,commandId:crypto.randomUUID(),payload:input});await onCreated(result.projection);await connect(id);if(result.invitationsPending)note('Session créée, invitations en attente : demandez aux invités d’actualiser leur accueil.');return {...result.projection,invitationsPending:result.invitationsPending===true};},async joinSession(sessionId,token){await api.call({operation:'join',sessionId,token,commandId:crypto.randomUUID()});return connect(sessionId);},async listSessions(){return (await api.call({operation:'list'})).sessions;},async profile(){return api.call({operation:'profile'});},async teamContacts(){return loadCoachingTeamCatalogue(body=>api.call(body));},async exportData(body){return api.call({...body,operation:'export-data',domain:'coaching'});},
 async invite(role,recipientId){if(!projection)throw Error('Session requise.');return transport.call({operation:'invite',sessionId:projection.id,role,...(recipientId?{recipientId}:{})});},
 start(kindValue,assistance){if(!transport||pending) return;if(kindValue==='pose'?(projection?.role!==(projection?.poseRecorder??'traceur')||projection.phase!=='PREPARATION'):(projection?.role!=='driver'||projection.phase!=='SEARCH_READY'))throw Error('Démarrage non autorisé.');if(kindValue==='pose'&&['gpx','prepared'].includes(projection.traceType)&&(projection.referenceStatus!=='available'||projection.approachPhase!=='ready'))throw Error('Importez le GPX puis rejoignez le départ avant de tracer.');startAssist=kindValue==='search'?assistance:undefined;kind=kindValue;pending=true;pendingStart=kind==='pose'?'start-pose':'start-search';sensor.start();changed();},
 restartSearch(){
  if(pending||!transport||projection?.role!=='driver'||projection.phase!=='SEARCH_RUNNING'||projection.trackingState!=='paused'||projection.search?.departures?.length)throw Error('Nouveau départ indisponible.');
  sensor.stop();segment=crypto.randomUUID();kind='search';pending=true;pendingStart='restart-search';sensor.start();changed();
 },
 resumeGps(){if(!projection||!(projection.role===(projection.poseRecorder??'traceur')&&projection.phase==='LAYING'||projection.role==='driver'&&projection.phase==='SEARCH_RUNNING'))throw Error('Reprise non autorisée.');kind=projection.phase==='LAYING'?'pose':'search';progress.resume();segment=crypto.randomUUID();sensor.start();},
 async markVisibleMessages(sessionId,seen){
  if(projection?.id!==sessionId||!transport||finalPhase(projection))return;
  await transport.sendCommand('read-messages',{}, {beforeSend:latest=>{
   const unread=unreadTeamMessages(latest);
   return latest?.id===sessionId&&!finalPhase(latest)&&unread.length>0&&unread.every(message=>seen.has(String(message.id)));
  }});
 },
 async command(type,payload={}){const target=transport;if(!transport)throw Error('Session requise.');pending=true;changed();try{if(['finish-pose','finish-search','cancel','interrupt','leave'].includes(type))sensor.stop();await saving;
   if(disposed||target!==transport)throw Error('Séance remplacée.');
   if(type==='return-later'){
    await transport.sendCommand('send-message',{text:RETURN_LATER_MESSAGE},{beforeSend:p=>{
     if(p?.phase!=='TRACK_FINISHED'||p.role!==(p.poseRecorder??'traceur'))throw Error('La session n’est plus en attente de mise en place. Actualisez avant de continuer.');
     return !(p.messages||[]).some(m=>m.outgoing&&m.text===RETURN_LATER_MESSAGE);
    }});
   }else if(type==='confirm-departure'){
    // One explicit confirmation, existing server-authorized steps only. A retry
    // resumes from the last acknowledged step; it never requests location.
    if(projection?.role!==(projection?.poseRecorder??'traceur')||projection.phase!=='PREPARATION'||!['gpx','prepared'].includes(projection.traceType)||projection.referenceStatus!=='available')throw Error('Confirmation du départ non autorisée.');
    await transport.getProjection();
    for(const [from,command] of [['needed','approach-start'],['approaching','arrive-start'],['arrived','ready-pose']]){
     if(projection?.approachPhase===from)await transport.sendCommand(command);
    }
    if(projection?.approachPhase!=='ready')throw Error('Départ non confirmé : actualisez la session puis réessayez.');
   }else if(type==='finish-pose'||type==='finish-search'){
    // The server may have committed the finish before the response was lost.
    // Only the fresh projection from this session can confirm that transition.
    const completed=type==='finish-pose'
     ? ['TRACK_FINISHED','LAYING_WAIT','SEARCH_READY','SEARCH_RUNNING','DEBRIEF','ARCHIVED']
     : ['DEBRIEF','ARCHIVED'];
    const targetId=projection?.id;
    const sameSession=()=>!!targetId&&!disposed&&target===transport&&projection?.id===targetId;
    const finished=()=>sameSession()&&completed.includes(projection.phase);
    try{
     await target.sendCommand(type,payload,{beforeSend:p=>!completed.includes(p?.phase)});
    }catch(error){
     if(!sameSession()||[401,403].includes(error.status))throw error;
     if(!finished()&&(error.unavailable||error.status>=500||error.status===409)){
      try{await target.checkAfterReturn();}catch{throw error;}
     }
     if(!finished())throw error;
    }
    if(!finished()&&sameSession())await target.checkAfterReturn();
    if(!finished())throw Error('Fin non confirmée. Gardez cette séance ouverte puis réessayez.');
   }else await target.sendCommand(type,payload);
   note('Synchronisé');}catch(e){note(e.message);throw e;}finally{pending=false;changed();}},flush:()=>flush(),
 destroy(){disposed=true;connectionEpoch++;sensor.destroy();stopPolling();transport?.disconnect();api.disconnect();}
 };
}
