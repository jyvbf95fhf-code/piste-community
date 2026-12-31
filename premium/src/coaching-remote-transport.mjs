import {gpsCursor,restoreGps} from './coaching-gps-delta.mjs';
import {assertSessionOwner,accountChanged} from './session-owner.mjs';
import {COACHING_REMOTE as config} from './coaching-remote-config.mjs';
export function createCoachingRemoteTransport({client,queue=null,sessionId=null,request=fetch,online=()=>true,onProjection=()=>{},onStatus=()=>{}}={}){
 let catalogue=null,checked=null;
 let snapshot=null,channel=null,flushing=null,reading=null,readAgain=false,closed=false;const accept=p=>{if(p&&(!snapshot||p.id!==snapshot.id||p.version>snapshot.version)){snapshot=p;onProjection(structuredClone(p));}return snapshot;};
 async function call(body){return exchange(body,false);}
 async function exchange(body,full,expectedOwner){if(closed)throw Error('Connexion partagée fermée.');const {data,error}=await client.auth.getSession();if(closed)throw Error('Connexion partagée fermée.');const owner=data?.session?.user?.id;if(expectedOwner&&owner!==expectedOwner)throw Error('Le compte a changé.');if(error||!owner||queue?.ownerId&&owner!==queue.ownerId){readAgain=false;snapshot=null;onProjection(null);throw Object.assign(Error('Connexion requise.'),{status:401});}
  // Pin the exact base of this request even if a concurrent write finishes first.
  const base=!full&&sessionId&&body.sessionId===sessionId&&snapshot?.id===sessionId&&
   (body.operation==='read'||body.type==='gps-batch')?snapshot:null;
  // Keep the exact owner and response base across concurrent requests.
  const list=body.operation==='list'&&!full;
  const probe=body.operation==='read'&&body.sessionId===sessionId&&!full;
  const cached=list&&catalogue?.owner===owner?catalogue.rows:new Map();
  const prior=probe&&base&&checked?.owner===owner&&checked.snapshot===base?checked:null;
  if(list||probe)body={...body,revisions:{format:1,known:list?
   Object.fromEntries([...cached].map(([id,r])=>[id,r.tag])):prior?{[sessionId]:prior.tag}:{}}};
  if(base){
   const cursor=await gpsCursor(base);
   if(closed)throw Error('Connexion partagée fermée.');
   if(cursor)body={...body,gpsCursor:cursor};
  }
  let response;try{response=await request((body.window||body.ackOnly)&&['community-feed-snapshot','community-feed-command'].includes(body.operation)?'/api/community-window':config.endpoint,{method:'POST',headers:{apikey:config.publishableKey,Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});}catch{onStatus('Hors connexion · points conservés sur ce téléphone.');throw Object.assign(Error('Serveur injoignable · réessayez.'),{unavailable:true});}let value;
  try{value=await response.json();}
  catch(e){if(response.ok)throw e;value={};}
  if(!response.ok&&!value)value={};
  let invalidDelta=false;
  if(response.ok&&value?.gpsDelta!==undefined){
   try{value=await restoreGps(value,base);}
   catch{invalidDelta=true;}
  }
  if(closed)throw Error('Connexion partagée fermée.');
  try{await assertSessionOwner(client,owner);}
  catch(e){if(!closed){readAgain=false;snapshot=null;onProjection(null);}throw e;}
  if(closed)throw Error('Connexion partagée fermée.');if(!response.ok){if([401,403].includes(response.status)){catalogue=checked=null;readAgain=false;snapshot=null;onProjection(null);}throw Object.assign(Error(response.status===402?'Service restreint · prévenez l’administrateur.':value.error||'Synchronisation impossible.'),{status:response.status});}
  if(list&&Array.isArray(value.revisions)){
   const changed=new Map(value.sessions.map(p=>[p.id,p])),rows=new Map(),sessions=[];
   for(const {id,tag} of value.revisions){
    const item=changed.get(id)??(cached.get(id)?.tag===tag?cached.get(id)?.item:null);
    if(!item||!tag||rows.has(id))throw Error('Liste incomplète. Actualisez les séances.');
    sessions.push(item);
    // Active sessions have time-dependent fields. Only retain finished projections.
    if(['ARCHIVED','DEBRIEF','CANCELLED','INTERRUPTED','LEFT'].includes(item.phase))
     rows.set(id,changed.has(id)?{tag,item:structuredClone(item)}:cached.get(id));
   }
   catalogue={owner,rows};
   value={sessions:sessions.map(p=>changed.has(p.id)?p:structuredClone(p))};
  }
  if(probe&&value.unchanged===true){
   const rev=value.revisions?.[0];
   if(!prior||rev?.id!==sessionId||rev.tag!==prior.tag)throw Error('Lecture non confirmée.');
   value={projection:structuredClone(base),revisions:value.revisions};
  }
  if(invalidDelta){
   // Retry once without compression. A GPS command keeps its idempotency key.
   if(!full&&body.gpsCursor&&(body.operation==='read'||(body.type==='gps-batch'&&body.commandId))){
    const {gpsCursor:ignored,...original}=body;
    return exchange(original,true,owner);
   }
   throw Error('Tracé non confirmé. Points conservés sur cet appareil.');
  }
  if(queue&&body.sessionId===sessionId&&(body.operation==='read'||body.type==='gps-batch')){
   const p=value?.projection;
   if(p?.id!==sessionId||!Number.isSafeInteger(p.version)||p.version<0||typeof p.phase!=='string'||!p.phase)
    throw Error('Séance non confirmée. Points conservés sur cet appareil.');
   // A previous request may already have succeeded before the connection dropped.
   // Its accepted version can be older than the current projection.
   if(body.type==='gps-batch'&&(!Number.isSafeInteger(value.acknowledgedVersion)||
      value.acknowledgedVersion<1||value.acknowledgedVersion>p.version))
    throw Error('Enregistrement GPS non confirmé. Points conservés sur cet appareil.');
  }
  if(body.type==='send-message'&&(
    value?.projection?.id!==sessionId||!Number.isSafeInteger(value.projection.version)||
    !Number.isSafeInteger(value.acknowledgedVersion)||value.acknowledgedVersion<1||
    value.acknowledgedVersion>value.projection.version))
   throw Error('Envoi non confirmé. Réessayez le même message.');
  if(value.projection)accept(value.projection);
  const rev=value.revisions?.[0];
  if(probe&&rev?.id===sessionId&&rev.tag&&snapshot===value.projection)checked={owner,snapshot,tag:rev.tag};
  return value;}
 // Poll against the start of the last successful read, never its completion.
 // Explicit reads (resume, reconnect, conflict handling) always bypass this budget.
 let retryReadAt=0,readFailures=0;
 let lastRead=null,slowUntil=0,signalTimer=null,wanted=0;
 const spectator=()=>['coach','observer'].includes(snapshot?.role)||snapshot?.role==='traceur'&&snapshot.phase==='SEARCH_RUNNING';
 function scheduleViewer(version){
  wanted=Math.max(wanted,version);
  if(signalTimer!==null||closed)return;
  // Collapse a burst of version events. Unversioned access changes still read immediately.
  const pause=congested()?10000:5000;
  const left=pause-(Date.now()-(lastRead??0));
  if(left<=0){refreshSignal({sessionId,version:wanted});return;}
  signalTimer=setTimeout(()=>{
   signalTimer=null;
   if(!closed&&snapshot&&snapshot.version<wanted)refreshSignal({sessionId,version:wanted});
  },left);
 }
 const congested=()=>Date.now()<slowUntil;
 function pollDelay(){
  if(Date.now()<retryReadAt)return retryReadAt-Date.now();
  if(lastRead===null)return 0;
  const age=Date.now()-lastRead;
  return age<0?0:Math.max(0,(spectator()&&congested()?10000:5000)-age);
 }
 function read(){
  if(reading)return reading;
  const started=Date.now();
  reading=call({operation:'read',sessionId}).then(value=>{
   const p=value.projection;
   if(p?.id===sessionId&&Number.isSafeInteger(p.version)){
    retryReadAt=readFailures=0;lastRead=started;
    if(Date.now()-started>=4000){
     slowUntil=Date.now()+10000;
     // A slow observer response must not trigger the next scheduled read immediately.
     if(spectator())lastRead=Date.now();
    }
    if(typeof readAgain==='number'&&p.version>=readAgain)readAgain=false;
   }
   return value;
   }).catch(error=>{
   lastRead=null;
   if(error.status===402){retryReadAt=Date.now()+60000;readAgain=false;}
   if(error.unavailable||error.status===429||error.status>=500){
    const delay=Math.min(30000,5000*2**Math.min(readFailures++,3));
    retryReadAt=Date.now()+delay+Math.floor(Math.random()*1000);
    // Polling will fetch the latest version. Access changes still pass immediately.
    if(typeof readAgain==='number')readAgain=false;
   }
   throw error;
  }).finally(()=>{
   reading=null;
   if(readAgain!==false&&!closed){
    readAgain=false;
    void read().catch(e=>onStatus(e.message));
   }
  });
  return reading;
 }
 // A private version notification often beats the HTTP response that
 // contains the same projection. Keep a short fallback for lost responses.
 let uploadingVersion=null,echoTimer=null;
 function clearEcho(){
  if(echoTimer!==null)clearTimeout(echoTimer);
  echoTimer=null;
 }
 function refreshSignal(signal){
  if(closed)return;
  if(Date.now()<retryReadAt&&signal?.sessionId===sessionId&&Number.isSafeInteger(signal.version)&&signal.version>0)return;
  if(reading){
   // An unversioned broadcast must still force a fresh read.
   if(signal?.sessionId!==sessionId||!Number.isSafeInteger(signal.version)||signal.version<0)readAgain=true;
   else if(readAgain!==true)readAgain=Math.max(readAgain||0,signal.version);
   return;
  }
  void read().catch(e=>onStatus(e.message));
 }
 async function sendGps(command){
  uploadingVersion=command.expectedVersion+1;
  const started=Date.now();
  try{return await call(command);}
  finally{
   if(Date.now()-started>=4000)slowUntil=Date.now()+10000;
   if(!snapshot||snapshot.version>=uploadingVersion||closed)clearEcho();
   uploadingVersion=null;
  }
 }
 // A closing command must wait for every batch, including points appended while
 // an earlier upload was in flight. Closed-phase leftovers from older clients
 // remain durable locally; never delete or append them to a frozen server track.
 const closedFor=batch=>batch.kind==='pose'
  ? ['TRACK_FINISHED','LAYING_WAIT','SEARCH_READY','SEARCH_RUNNING','DEBRIEF','ARCHIVED','CANCELLED','INTERRUPTED','LEFT'].includes(snapshot?.phase)
  : batch.kind==='search'&&['DEBRIEF','ARCHIVED','CANCELLED','INTERRUPTED','LEFT'].includes(snapshot?.phase);
 // Background work takes one snapshot. Explicit commands drain all remaining
 // batches, including points captured while a background request was in flight.
 let periodicUpload=false;
 async function flush(periodic=false){
  if(flushing){
   if(periodic||!periodicUpload)return flushing;
   await flushing;
   return flush();
  }
  if(!queue)return;
  if(!online()){
   await queue.retryLocal?.();
   throw Error('Connexion requise pour confirmer cette action. Réessayez au retour du réseau.');
  }
  if(!sessionId||queue.sessionId&&sessionId!==queue.sessionId)throw Error('La file GPS appartient à une autre séance.');
  periodicUpload=periodic;
  flushing=(async()=>{
   let refreshed=false;const retained=new Set();
   for(;;){
    const batches=(await (queue.sealPending?queue.sealPending():queue.listPending())).filter(b=>!retained.has(b.batchId));
    if(!batches.length)break;
    for(const batch of batches){
     let retried=false;
     for(;;){
      // An active snapshot is sufficient for an optimistic write. The server
      // enforces expectedVersion and returns the new projection with the ack.
      const activePhase=batch.kind==='pose'?'LAYING':'SEARCH_RUNNING';
      if(retried||snapshot?.id!==sessionId||snapshot.phase!==activePhase){
       await read();refreshed=true;
      }
      if(closedFor(batch)){retained.add(batch.batchId);break;}
      try{
       await sendGps({operation:'command',sessionId,commandId:batch.batchId,expectedVersion:snapshot.version,type:'gps-batch',payload:{kind:batch.kind,points:batch.points}});
       refreshed=true;if(congested())lastRead=Date.now();await queue.acknowledge(batch.batchId);break;
      }catch(e){if(e.status===409&&!retried){retried=true;continue;}throw e;}
     }
    }
    if(periodic)break;
   }
   if(periodic&&!retained.size&&(await queue.listPending()).length){
    onStatus('Points sauvegardés sur cet appareil · envoi en attente');return true;
   }
   onStatus(retained.size?'Points tardifs conservés sur cet iPhone · tracé serveur déjà terminé.':'Synchronisé');
   return refreshed;
  })().finally(()=>{flushing=null;periodicUpload=false;});return flushing;
 }
 // A response started before the app was hidden cannot authorize a restart.
 async function checkAfterReturn(){
  if(reading)await reading;
  return read();
 }
 // The server identifies commands by session, author and UUID. Retain the
 // same ID for a manual retry only while that draft is unconfirmed.
 let draft=null;
 function sendCommand(type,payload={},options={}){
  if(type!=='send-message')return perform(type,payload,options,crypto.randomUUID());
  if(draft?.pending){
   if(draft.text===payload.text)return draft.pending;
   return Promise.reject(Error('Un message est déjà en cours d’envoi.'));
  }
  if(!draft||draft.text!==payload.text)draft={text:payload.text,id:crypto.randomUUID()};
  const entry=draft;
  entry.pending=perform(type,payload,options,entry.id).then(result=>{
   if(draft===entry)draft=null;
   return result;
  }).finally(()=>{entry.pending=null;});
  return entry.pending;
 }
 async function perform(type,payload,{beforeSend},commandId){await flush();for(let attempt=0;;attempt++){await read();if(beforeSend?.(snapshot)===false)return {projection:structuredClone(snapshot)};try{return await call({operation:'command',sessionId,commandId,expectedVersion:snapshot.version,type,payload});}catch(error){if(error.status!==409||attempt>=1)throw error;}}}
 return {call,congested,callForOwner:(id,body)=>exchange(body,false,id),pollDelay,getProjection:read,checkAfterReturn,sendCommand,async enqueueGps(batch){if(!queue)throw Error('File GPS absente.');await queue.enqueue(batch);},flush,
 async subscribe(){const user=await client.auth.getUser();if(closed)throw Error('Connexion partagée fermée.');if(user.error||!user.data?.user?.id||queue?.ownerId&&user.data.user.id!==queue.ownerId){
   readAgain=false;snapshot=null;onProjection(null);throw accountChanged();
  }
  // Keep the initial read as the fallback clock when subscribing.
  channel=client.channel(`coaching:${sessionId}:${user.data.user.id}`,{config:{private:true}}).on('broadcast',{event:'version'},event=>{
  const signal=event?.payload;
  if(signal?.sessionId===sessionId&&snapshot?.id===sessionId&&Number.isSafeInteger(signal.version)&&signal.version<=snapshot.version)return;
  if(uploadingVersion!==null&&signal?.sessionId===sessionId&&signal.version===uploadingVersion){
   if(echoTimer===null)echoTimer=setTimeout(()=>{
    echoTimer=null;
    if(!closed&&snapshot?.version<signal.version)refreshSignal(signal);
   },congested()?2500:250);
   return;
  }
  if(!reading&&spectator()&&signal?.sessionId===sessionId&&Number.isSafeInteger(signal.version)&&signal.version>0){
   scheduleViewer(signal.version);return;
  }
  clearEcho();refreshSignal(signal);});channel.subscribe(status=>{if(['CHANNEL_ERROR','TIMED_OUT','CLOSED'].includes(status))onStatus('Suivi direct interrompu · reconnexion nécessaire.');if(status==='SUBSCRIBED')void read().catch(e=>onStatus(e.message));});return ()=>{if(channel)void client.removeChannel(channel);channel=null;};},disconnect(){catalogue=checked=null;clearTimeout(signalTimer);wanted=0;draft=null;clearEcho();closed=true;readAgain=false;if(channel)void client.removeChannel(channel);channel=null;snapshot=null;onProjection(null);}};
}

