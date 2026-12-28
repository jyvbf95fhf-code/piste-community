import {settings, sampleAssist, resetAssist, assistProjection} from '../coaching-assistance.mjs';
import {coachHasBlindTerrain} from '../coaching-terrain-access.mjs';
import {canJoinCoaching} from '../coaching-invitation-policy.mjs';
import {normalizeCoachingBriefing} from '../coaching-briefing.mjs';
import {appendHistoricalWeather} from '../session-weather-history.mjs';
import {normalizeCoachingTeam} from '../coaching-team.mjs';
import {applySessionControl,sessionControlView,isCollectivelyClosed} from '../coaching-session-control.mjs';
import {normalizeRemoteGpx,normalizeRemotePrepared,remoteReferenceView} from '../coaching-remote-reference.mjs';
import {createPreparation} from '../coaching-preparation.mjs';
import {createTracer,advanceTracer,replyMock,replyCoachMock,replySearchMock,readMessages,sessionMessages} from '../coaching-tracer.mjs';
import {createSearch} from '../coaching-search.mjs';
import {syncSession,advanceSessionSearch,returnSelfTraceToStart,saveDriverDebriefNote,saveCoachDebriefNote,archivePermissionView,setArchivePermission,archiveSession} from '../coaching-session-flow.mjs';
import {gpsDistance,createGpsPose,appendGpsFix,gapGpsPose,normalizeGpsFix} from '../coaching-gps-model.mjs';
import {appendSearchGpsFix,searchGpsActiveMs} from '../coaching-driver-gps-model.mjs';
const scenarios=['connected_traceur','external_traceur','external_driver_recorded','self_trace'];
const poseRole=s=>s.session.scenario==='external_traceur'?null:['external_driver_recorded','self_trace'].includes(s.session.scenario)?'driver':'traceur';
const roles=['traceur','driver','coach','observer'],modes=['normal','simple_blind','full_blind'];
const fail=message=>{throw Object.assign(Error(message),{status:400});};
function prep(s,viewerId){const p=createPreparation(s.session);if(s.session.scenario==='self_trace')for(const person of p.team)if(person.id===s.session.roles.driver)person.activeFunction=['SEARCH_READY','SEARCH_RUNNING','DEBRIEF','ARCHIVED'].includes(s.search.phase)?'driver':'traceur';return {...p,points:{},positionsPresent:false,missingActors:[],gps:'unavailable',phase:s.session.scenario==='external_driver_recorded'?'created':['gpx','prepared'].includes(s.session.traceType)?({approaching:'approaching',arrived:'arrived',ready:'ready'}[s.approachPhase]||'created'):'ready',viewerId};}
function identity(person){if(typeof person?.id!=='string'||!person.id||typeof person?.name!=='string'||!person.name.trim()||person.name.length>80)fail('Participant invalide.');return {id:person.id,name:person.name.trim()};}
export function createRemoteSession({id,owner,role,mode,assistance,dogName,scenario='connected_traceur',traceType='direct',reference,now,teamAssignments,teamContacts}){owner=identity(owner);if(!id||!['driver','traceur','coach'].includes(role)||!modes.includes(mode)||(role!=='traceur'&&!(scenario==='external_traceur'&&role==='coach')||dogName!=null)&& (typeof dogName!=='string'||!dogName.trim()||dogName.length>80))fail('Création de session invalide.');if(!['direct','gpx','prepared'].includes(traceType)||traceType!=='direct'&&!['connected_traceur','self_trace'].includes(scenario)&&!(scenario==='external_traceur'&&traceType==='prepared'&&(mode==='normal'||mode==='simple_blind'&&role==='coach')))fail('Type de tracé incompatible.');if(!scenarios.includes(scenario)||scenario!=='connected_traceur'&&role!=='driver'&&!(scenario==='external_traceur'&&role==='coach')||['external_driver_recorded','self_trace'].includes(scenario)&&mode!=='normal')fail('Scénario ou fonction incompatible.');const session={id,code:id.slice(0,8).toUpperCase(),prototype:true,mode,traceType,scenario,scentActor:scenario==='self_trace'?'self':scenario==='connected_traceur'?'internal':'external',layingRecorder:scenario==='self_trace'?'self':scenario==='external_traceur'?null:scenario==='external_driver_recorded'?'driver':'traceur',searchActor:'driver',creatorRole:role,creatorParticipantId:owner.id,preparation:scenario==='external_traceur'&&traceType==='prepared'?normalizeRemotePrepared(reference,id+'-reference',owner.id):null,dog:dogName?{id:'remote-dog',name:dogName.trim()}:{id:null,name:'Chien non renseigné',status:'pending-driver'},roles:{traceur:scenario==='self_trace'||role==='traceur'?owner.id:scenario==='connected_traceur'?'pending-traceur':null,driver:role==='driver'?owner.id:'pending-driver',coach:role==='coach'?owner.id:null,observers:[]},participants:[owner]};const s={session,ownerId:owner.id,createdAt:now,version:0,provenance:'remote-coaching',members:[{...owner,role}],tracer:createTracer(),search:createSearch(),recorders:{}};if(assistance!=null){
 if(mode!=='full_blind'||scenario!=='connected_traceur')fail('Un traceur connecté est nécessaire en double aveugle assisté.');
 s.assist={config:settings(assistance),driverChoice:assistance.driverChoice===true};
}if(teamAssignments!==undefined)s.pendingTeam=normalizeCoachingTeam({assignments:teamAssignments,contacts:teamContacts,ownerId:owner.id,creatorRole:role,scenario}).map(a=>({...a,status:'pending'}));s.preparation=prep(s,owner.id);return s;}
export function joinRemoteSession(s,person,role){person=identity(person);if(s.pendingTeam?.some(a=>a.status==='pending'&&(a.recipientId===person.id&&a.role!==role||a.role===role&&role!=='observer'&&a.recipientId!==person.id)))fail('Invitation réservée à un autre participant ou rôle.');if(role==='traceur'&&s.session.scenario!=='connected_traceur'||!roles.includes(role)||!canJoinCoaching(s.search.phase)||s.members.some(m=>m.id===person.id)||role!=='observer'&&s.members.some(m=>m.role===role&&!departed(s,m.id)))fail('Invitation ou rôle indisponible.');s.members.push({...person,role});s.session.participants.push(person);if(role==='observer')s.session.roles.observers.push(person.id);else s.session.roles[role]=person.id;if(s.pendingTeam)s.pendingTeam=s.pendingTeam.map(a=>a.recipientId===person.id&&a.role===role?{...a,status:'accepted'}:a);s.preparation=prep(s,s.ownerId);return s;}
const departed=(s,id)=>s.session.control?.departures?.some(d=>d.participantId===id);
const snapshot=(s,p)=>({session:s.session,preparationState:p,tracerState:s.tracer,searchState:s.search});
function actor(s,id){const a=s.members.find(m=>m.id===id);if(!a)throw Object.assign(Error('Session inaccessible.'),{status:403});return a;}
const dayMs=24*60*60*1000;
function pointAt(position,now,session,kind,userId){
 const capturedAt=position?.capturedAt??now;
 if(!Number.isFinite(capturedAt)||capturedAt>now+5000||!normalizeGpsFix(position,capturedAt))
  fail('Point GPS inexploitable.');
 if(capturedAt<now-dayMs){
  // Only an authorized batch may extend an already active recording. A
  // delayed upload never changes device timestamps or starts a new track.
  const gps=kind==='pose'?session?.tracer.gpsPose:session?.search.gpsSearch;
  if(!gps||gps.phase!=='active'||gps.sessionId!==session.session.id||gps.actorId!==userId||
     !Number.isFinite(gps.startedAt)||position.timestamp<gps.startedAt)fail('Point GPS inexploitable.');
 }
 return capturedAt;
}
function startSegment(payload){if(payload.segmentId===undefined)return 'start';if(typeof payload.segmentId!=='string'||!payload.segmentId||payload.segmentId.length>100)fail('Segment GPS invalide.');return payload.segmentId;}
function append(s,kind,position,now,userId){
 const at=pointAt(position,now,s,kind,userId),key=kind==='pose'?'tracer':'driver',r=s.recorders[key];
 if(!Number.isSafeInteger(position.sequence)||position.sequence<=r.sequence||
    typeof position.segmentId!=='string'||!position.segmentId||position.segmentId.length>100)
  fail('Séquence GPS invalide.');
 const gps=kind==='pose'?s.tracer.gpsPose:s.search.gpsSearch;
 const last=gps?.segments?.at(-1)?.at(-1);
 if(last&&position.timestamp===last.timestamp){
  // A fresh watch may repeat the last fix with a new capture time and sequence.
  // Leave the previous segment in place so the next fix starts the resumed one.
  if(gps.phase!=='active'||gps.actorId!==userId||gps.sessionId!==s.session.id||
     !['latitude','longitude','accuracy'].every(k=>last[k]===position.coords[k]))
   fail('Point GPS incohérent au même horodatage.');
  r.sequence=position.sequence;
  return false;
 }
 if(at<now-dayMs&&last&&position.timestamp<last.timestamp)fail('Point GPS inexploitable.');
 if(position.segmentId!==r.segmentId){if(kind==='search')resetAssist(s.assist);if(kind==='pose')s.tracer.gpsPose=gapGpsPose(s.tracer.gpsPose);else s.search.gpsSearch=gapGpsPose(s.search.gpsSearch);}if(kind==='pose')s.tracer.gpsPose=appendGpsFix(s.tracer.gpsPose,position,at);else {s.search=appendSearchGpsFix(s.search,position,at);const point=s.search.gpsSearch.segments.at(-1)?.at(-1),interval=s.search.searchPauseIntervals.findIndex(i=>at>=Date.parse(i.pausedAt)&&(i.resumedAt===null||at<Date.parse(i.resumedAt)));if(point?.timestamp===position.timestamp){point.trackingState=interval<0?'active':'paused';point.pauseIntervalIndex=interval<0?null:interval;
 if(s.search.searchTrackingState==='active')sampleAssist(s.assist,s.tracer.gpsPose?.segments,point);}}r.sequence=position.sequence;r.segmentId=position.segmentId;
 return true;
}
function reduceBoundRemoteSession(state,{userId,type,payload={},now},acceptedPoints){const a=actor(state,userId),s=structuredClone(state);
 if(type==='start-live'){
  if(userId!==s.ownerId)throw Object.assign(Error('Commande non autorisée.'),{status:403});
  if(payload?.assistance!==undefined&&(type!=='start-search'||!s.assist?.driverChoice||a.role!=='driver'||s.search.phase!=='SEARCH_READY'))fail('Réglages verrouillés.');
 if(!Number.isFinite(now)||departed(s,userId)||!['LAYING','TRACK_FINISHED','LAYING_WAIT','SEARCH_READY','SEARCH_RUNNING'].includes(s.search.phase))fail('Diffusion non disponible.');
  delete s.liveEndedAt;s.liveResumedAt=now;s.version++;return s;
 }
 if(type==='end-live'){
  if(userId!==s.ownerId)throw Object.assign(Error('Commande non autorisée.'),{status:403});
  if(!Number.isFinite(now))fail('Date invalide.');
  if(s.liveEndedAt===undefined){if(departed(s,userId)||!['PREPARATION','LAYING','TRACK_FINISHED','LAYING_WAIT','SEARCH_READY','SEARCH_RUNNING'].includes(s.search.phase))fail('Live non actif.');s.liveEndedAt=now;}
  s.version++;return s;
 }
 if(!Number.isFinite(now)||departed(s,userId)||isCollectivelyClosed(s.search.phase)&&!(s.search.phase==='DEBRIEF'&&['save-note','grant-archive','revoke-archive','archive'].includes(type)))fail('Session figée ou date invalide.');const p=prep(s,userId),requireRole=role=>{if(a.role!==role)throw Object.assign(Error('Commande non autorisée.'),{status:403});};
 if(['cancel','interrupt','leave'].includes(type)){const result=applySessionControl(snapshot(s,p),{participantId:userId},{type,sessionId:s.session.id,expectedRevision:s.session.control?.revision||0,expectedPhase:s.search.phase,actionId:crypto.randomUUID(),occurredAt:new Date(now).toISOString(),...(payload.reason!==undefined?{reason:payload.reason}:{})});s.session=result.session;s.tracer=result.tracerState;s.search=result.searchState;}
 else if(type==='save-briefing'){if(userId!==s.ownerId||s.search.phase!=='PREPARATION')fail('Seul l’organisateur peut modifier le briefing avant la pose.');s.briefing={...normalizeCoachingBriefing(payload),authorId:userId,updatedAt:now};}
 else if(type==='capture-weather'){const kind=payload.kind;requireRole(kind==='pose'?poseRole(s):'driver');if(!['pose','search'].includes(kind)||!['LAYING','TRACK_FINISHED','LAYING_WAIT','SEARCH_READY','SEARCH_RUNNING'].includes(s.search.phase))fail('Capture météo indisponible.');s.weatherHistory=appendHistoricalWeather(s.weatherHistory,payload.weather,{kind,actorId:userId,now});}
 else if(type==='save-note'){const key=a.role==='coach'?'coachDebriefNote':'driverDebriefNote';s.search=(a.role==='coach'?saveCoachDebriefNote:saveDriverDebriefNote)(s.search,p,{sessionId:s.session.id,expectedRevision:payload.expectedRevision??s.search[key]?.revision??0,text:payload.text},{now:()=>now});}
 else if(type==='grant-archive'||type==='revoke-archive'){s.search=setArchivePermission(s.search,p,{type:type==='grant-archive'?'grant':'revoke',sessionId:s.session.id,expectedRevision:s.search.archiveAuthorization?.revision||0,beneficiaryParticipantId:s.session.roles.coach,actionId:crypto.randomUUID(),occurredAt:new Date(now).toISOString()});}
 else if(type==='archive')s.search=archiveSession(s.search,p);
 else if(type==='read-messages')s.tracer=readMessages(s.tracer,p);
 else if(type==='mark-traceur-photo'){
  requireRole('traceur');
  if(s.session.mode!=='normal'||s.search.phase!=='LAYING'||poseRole(s)!=='traceur')fail('Partage du repère photo indisponible.');
  const {id,createdAt,point}=payload;
  if(typeof id!=='string'||!/^[a-f0-9-]{36}$/i.test(id)||!Number.isFinite(createdAt)||Math.abs(now-createdAt)>60_000)fail('Repère photo invalide.');
  const fix=normalizeGpsFix({coords:point,timestamp:point?.timestamp},createdAt);
  if(!fix)fail('Position de la photo invalide.');
  const markers=s.traceurPhotoMarkers??=[];
  if(!markers.some(marker=>marker.id===id)){
   if(markers.length>=500)fail('La session contient déjà 500 repères photo.');
   markers.push({id,type:'traceur-photo',createdAt,point:{space:'wgs84',latitude:fix.latitude,longitude:fix.longitude,accuracy:fix.accuracy}});
  }
 }
 else if(type==='set-rendezvous'){
  if(a.role!=='coach'||s.search.phase!=='PREPARATION'||s.session.traceType!=='direct')fail('Rendez-vous indisponible.');
  const {latitude,longitude}=payload;
  if(!Number.isFinite(latitude)||Math.abs(latitude)>90||!Number.isFinite(longitude)||Math.abs(longitude)>180)fail('Coordonnées invalides.');
  s.rendezvous={latitude,longitude};
 }
 else if(type==='send-message'){if((s.tracer.messages||[]).length>=500)fail('La session contient déjà 500 messages.');if(typeof payload.text!=='string')fail('Message invalide.');s.tracer=a.role==='coach'?replyCoachMock(s.tracer,p,s.search,payload.text):a.role==='driver'&&p.team.find(m=>m.id===userId)?.activeFunction==='driver'?replySearchMock(s.tracer,p,s.search,payload.text):replyMock(s.tracer,payload.text,p);s.tracer.messages.at(-1).time=new Date(now).toISOString();}
 else if(['grant-reference','revoke-reference'].includes(type)){if(userId!==s.ownerId||s.search.phase!=='PREPARATION'||!s.session.roles.coach)fail('Autorisation de référence indisponible.');s.referenceCoachAuthorized=type==='grant-reference';if(!s.referenceCoachAuthorized&&s.referenceProposal?.authorId===s.session.roles.coach)s.referenceProposal=null;}
 else if(type==='propose-reference'){if(s.search.phase!=='PREPARATION'||!['gpx','prepared'].includes(s.session.traceType)||a.role!==poseRole(s)&&!(userId===s.ownerId||a.role==='coach'&&s.referenceCoachAuthorized)||s.session.mode==='full_blind'&&a.role!==poseRole(s)||s.session.mode==='simple_blind'&&a.role==='driver')fail('Proposition de référence non autorisée.');s.referenceProposal={authorId:userId,reference:(s.session.traceType==='gpx'?normalizeRemoteGpx:normalizeRemotePrepared)(payload.reference,s.session.id+'-reference',userId)};}
 else if(type==='accept-reference'||type==='decline-reference'){requireRole(poseRole(s));if(s.search.phase!=='PREPARATION'||!s.referenceProposal)fail('Proposition indisponible.');if(type==='accept-reference'){s.session.preparation=s.referenceProposal.reference;s.approachPhase='needed';}s.referenceProposal=null;}
 else if(type==='choose-direct-trace'){requireRole('traceur');if(s.session.scenario!=='connected_traceur'||s.search.phase!=='PREPARATION')fail('Choix du tracé indisponible après le début de la pose.');s.session.traceType='direct';s.session.preparation=null;s.referenceProposal=null;s.approachPhase=null;}
 else if(type==='set-gpx-reference'||type==='set-prepared-reference'){requireRole(poseRole(s));const targetType=type==='set-gpx-reference'?'gpx':'prepared';if(s.search.phase!=='PREPARATION'||s.session.traceType!==targetType&&!(s.session.scenario==='connected_traceur'&&a.role==='traceur'))fail('Import du tracé indisponible pendant cette phase.');const reference=(type==='set-gpx-reference'?normalizeRemoteGpx:normalizeRemotePrepared)(payload.reference,s.session.id+'-reference',userId);s.session.traceType=targetType;s.session.preparation=reference;s.referenceProposal=null;s.approachPhase='needed';}
 else if(['approach-start','arrive-start','ready-pose'].includes(type)){requireRole(poseRole(s));if(!['gpx','prepared'].includes(s.session.traceType)||!s.session.preparation||s.search.phase!=='PREPARATION')fail('Départ GPX indisponible.');const transitions={'approach-start':['needed','approaching'],'arrive-start':['approaching','arrived'],'ready-pose':['arrived','ready']},[from,to]=transitions[type];if(s.approachPhase!==from)fail('Étape de départ invalide.');s.approachPhase=to;}
 else if(type==='start-pose'){requireRole(poseRole(s));if(['gpx','prepared'].includes(s.session.traceType)&&s.approachPhase!=='ready')fail('Importez le GPX puis rejoignez le départ avant de tracer.');if(s.search.phase!=='PREPARATION')fail('Pose déjà commencée.');pointAt(payload.fix,now);s.tracer.gpsPose=createGpsPose(s.session.id,userId);s.tracer=advanceTracer(s.tracer,p,'start',{now:()=>now});s.tracer.gpsPose.startedAt=payload.fix.timestamp;s.recorders.tracer={sequence:0,segmentId:startSegment(payload)};s.tracer.gpsPose=appendGpsFix(s.tracer.gpsPose,payload.fix,now);s.search=syncSession(s.search,p,s.tracer,{now:()=>now});}
 else if(type==='external-ready'){if(a.role!=='coach'||userId!==s.ownerId)requireRole('driver');if(s.session.scenario!=='external_traceur'||s.search.phase!=='PREPARATION')fail('Déclaration externe indisponible.');s.search=syncSession(s.search,{...p,phase:'external_ready'},s.tracer,{now:()=>now});}
 else if(type==='finish-pose'||type==='in-place'){requireRole(poseRole(s));s.tracer=advanceTracer(s.tracer,p,type==='finish-pose'?'finish':'in-place',{now:()=>now});s.search=syncSession(s.search,s.session.scenario==='external_driver_recorded'&&type==='in-place'?{...p,phase:'external_ready'}:p,s.tracer,{now:()=>now});}
 else if(type==='return-start'){requireRole('driver');if(s.search.phase!=='LAYING_WAIT')fail('Retour au départ indisponible.');s.tracer=returnSelfTraceToStart(s.tracer,p);s.search=syncSession(s.search,p,s.tracer,{now:()=>now});}
 else if(type==='start-search'){requireRole('driver');if(s.search.phase!=='SEARCH_READY')fail('Recherche non prête.');
 if(s.assist?.driverChoice){
  if(!payload.assistance)fail('Validez Mon assistance avant le départ.');
  s.assist.config=settings(payload.assistance);
 }
 pointAt(payload.fix,now);s.search.gpsSearch=createGpsPose(s.session.id,userId);s.search=advanceSessionSearch(s.search,p,'start',{now:()=>now});s.search.gpsSearch.startedAt=payload.fix.timestamp;s.recorders.driver={sequence:0,segmentId:startSegment(payload)};s.search=appendSearchGpsFix(s.search,payload.fix,now);sampleAssist(s.assist,s.tracer.gpsPose?.segments,s.search.gpsSearch.segments.at(-1)?.at(-1));}
 else if(type==='restart-search'){
  requireRole('driver');
  const search=s.search,g=search.gpsSearch,paused=Date.parse(search.searchPausedAt);
  if(search.phase!=='SEARCH_RUNNING'||search.searchTrackingState!=='paused'||!Number.isFinite(paused)||!g?.segments?.length||g.departures?.length)fail('Deuxième départ indisponible.');
  const fix=payload.fix;
  if(!normalizeGpsFix(fix,now)||fix.timestamp<paused||fix.timestamp<g.startedAt)fail('Position GPS récente nécessaire.');
  // Remove only the repositioning interval. Retain all earlier pauses and GPS gaps.
  const interval=search.searchPauseIntervals.length-1;
  g.segments=g.segments.map(run=>run.filter(pt=>pt.pauseIntervalIndex!==interval&&pt.timestamp<paused)).filter(run=>run.length);
  if(!g.segments.length)fail('Premier départ sans position.');
  g.distanceM=g.segments.reduce((sum,run)=>sum+run.slice(1).reduce((d,pt,i)=>d+gpsDistance(run[i],pt),0),0);
  g.departures=[{index:g.segments.length,time:fix.timestamp,end:paused,elapsed:searchGpsActiveMs(search,now),distance:g.distanceM}];
  search.gpsSearch=gapGpsPose(g);
  s.search=advanceSessionSearch(search,p,'resume',{now:()=>now});
  s.search=appendSearchGpsFix(s.search,fix,now);
  if(s.search.gpsSearch.segments.length!==g.segments.length+1)fail('Départ GPS non enregistré.');
  s.recorders.driver.segmentId=startSegment(payload);
  resetAssist(s.assist);
 }
 else if(['pause-search','resume-search','finish-search'].includes(type)){if(type==='finish-search'||a.role!=='coach')requireRole('driver');if(s.search.phase!=='SEARCH_RUNNING')fail('Recherche non active.');s.search=advanceSessionSearch(s.search,p,{'pause-search':'pause','resume-search':'resume','finish-search':'finish'}[type],{now:()=>now});resetAssist(s.assist);if(type==='finish-search')s.searchCompletedAt=now;}
 else if(type==='gps-batch'){const kind=payload.kind;requireRole(kind==='pose'?poseRole(s):'driver');if(!['pose','search'].includes(kind)||payload.actorId!==undefined||!Array.isArray(payload.points)||!payload.points.length||payload.points.length>60||kind==='pose'&&s.search.phase!=='LAYING'||kind==='search'&&s.search.phase!=='SEARCH_RUNNING')fail('Lot GPS non autorisé.');for(const point of payload.points)if(append(s,kind,point,now,userId))acceptedPoints.push(point);}
 else fail('Commande inconnue.');
 s.version++;return s;
}
function projectDeparture(s){
 const first=(s.session.preparation||s.referenceProposal?.reference)?.geometry?.points?.[0];
 const gps=s.tracer.gpsPose?.segments?.[0]?.[0];
 const latitude=first?.y??gps?.latitude,longitude=first?.x??gps?.longitude;
 if(Number.isFinite(latitude)&&Number.isFinite(longitude))return {latitude,longitude,kind:'departure'};
 return s.rendezvous?{...s.rendezvous,kind:'rendezvous'}:null;
}

function projectPreparationProposal(s,a,userId){
 const proposal=s.referenceProposal;
 if(!proposal)return {referenceProposal:null};
 const mode=s.session.mode;
 if(userId===proposal.authorId||a.role===poseRole(s)||s.search.phase==='PREPARATION'&&(mode==='normal'&&['coach','driver'].includes(a.role)||mode==='simple_blind'&&a.role==='coach'))return {referenceProposal:structuredClone(proposal)};
 if(mode==='simple_blind'&&a.role==='driver'&&s.search.phase==='PREPARATION'){
  const point=proposal.reference?.geometry?.points?.[0];
  if(point)return {referenceProposal:null,referenceStart:{latitude:point.y,longitude:point.x}};
 }
 return {referenceProposal:null};
}

export function projectRemoteSession(s,userId,now=Date.now()){const a=actor(s,userId),p=prep(s,userId);if(departed(s,userId))return {id:s.session.id,version:s.version,ownerId:s.ownerId,role:a.role,dog:s.session.dog.name,mode:s.session.mode,phase:'LEFT',team:[],pose:null,search:null,poseStatus:'unavailable',searchActiveMs:null,events:[],messages:[],unread:0,notes:[]};const closed=['DEBRIEF','ARCHIVED'].includes(s.search.phase),canSee=other=>closed||other===a.role||a.role==='traceur'||s.session.mode==='normal'||s.session.mode==='simple_blind'&&(a.role!=='driver'||other!=='traceur');const supervise=coachHasBlindTerrain(s,userId),pose=supervise||canSee('traceur')?structuredClone(s.tracer.gpsPose||null):null,search=supervise||canSee('driver')?structuredClone(s.search.gpsSearch||null):null;return {...(s.assist?{assistedMode:true,...(closed&&['driver','coach','traceur'].includes(a.role)&&s.search.gpsSearch?{assistSummary:settings(s.assist.config),driverChoice:!!s.assist.driverChoice}:{}),...(!closed&&a.role==='driver'&&s.assist.driverChoice&&['PREPARATION','LAYING','TRACK_FINISHED','LAYING_WAIT','SEARCH_READY'].includes(s.search.phase)?{driverChoice:true}:{})}:{}),...(a.role==='observer'&&canSee('traceur')&&canSee('driver')?{searchStartedAt:s.search.search_started_at||null,trackAgeAtSearchStart:s.search.trackAgeAtSearchStart??null}:{}),...assistProjection(s.assist,a.role,closed,s.search.phase),restartAvailable:a.role==='driver'&&!search?.departures?.length,departure:projectDeparture(s),traceurPhotoMarkers:s.session.mode==='normal'&&a.role==='driver'?structuredClone(s.traceurPhotoMarkers||[]):[],searchCompletedAt:closed?s.searchCompletedAt??null:null,liveEnded:s.liveEndedAt!=null,briefing:s.briefing&&(canSee('traceur')||s.briefing.authorId===userId)?structuredClone(s.briefing):null,weatherHistory:(s.weatherHistory||[]).filter(row=>canSee(row.kind==='pose'?'traceur':'driver')).map(row=>structuredClone(row)),...(userId===s.ownerId&&s.pendingTeam?{pendingTeam:structuredClone(s.pendingTeam)}:{}),referenceCoachAuthorized:s.referenceCoachAuthorized===true,canProposeReference:s.session.scenario!=='external_traceur'&&s.search.phase==='PREPARATION'&&['gpx','prepared'].includes(s.session.traceType)&&(a.role===poseRole(s)||s.session.mode!=='full_blind'&&(userId===s.ownerId||a.role==='coach'&&s.referenceCoachAuthorized)&&!(s.session.mode==='simple_blind'&&a.role==='driver')),control:sessionControlView(snapshot(s,p),{participantId:userId}),archivePermission:archivePermissionView(s.search,p),notes:closed?[s.search.driverDebriefNote,s.search.coachDebriefNote].filter(Boolean).map(n=>structuredClone(n)):[],...sessionMessages(s.tracer,p),...remoteReferenceView(s.session,{canRead:supervise||canSee('traceur'),driver:a.role==='driver'}),...projectPreparationProposal(s,a,userId),approachPhase:a.role===poseRole(s)?s.approachPhase||null:null,id:s.session.id,version:s.version,ownerId:s.ownerId,role:a.role,scenario:s.session.scenario||'connected_traceur',poseRecorder:poseRole(s),poseStatus:!poseRole(s)?'unavailable':!supervise&&!canSee('traceur')?'hidden':pose?'available':'pending',mode:s.session.mode,dog:s.session.dog.name,phase:s.search.phase,tracerPhase:s.tracer.phase,trackingState:s.search.searchTrackingState,team:s.members.map(m=>({id:m.id,name:s.session.mode==='full_blind'&&a.role!=='traceur'&&m.role==='traceur'&&!closed&&!supervise?'Traceur — masqué':m.name,role:m.role,left:!!departed(s,m.id)})),pose,search,searchActiveMs:supervise||canSee('driver')?searchGpsActiveMs(s.search,now):null,trackFinishedAt:supervise||canSee('traceur')?s.search.track_finished_at||null:null,events:(s.search.events||[]).map(({id,type,phase,text})=>({id,type,phase,text})),recorderSequence:a.role===poseRole(s)&&['PREPARATION','LAYING','TRACK_FINISHED'].includes(s.search.phase)?s.recorders.tracer?.sequence??0:a.role==='driver'?s.recorders.driver?.sequence??0:0,qa:s.qa===true};}

// Keep the input immutable: retries are identified by the original command fingerprint.
export function reduceRemoteCommand(state,command){
 try{
  const points=[];
  const next=reduceBoundRemoteSession(state,command,points);
  const batch=command.type==='gps-batch'?{...command.payload,points}:null;
  return {state:next,batch};
 }catch(error){if(!error.status)error.status=400;throw error;}
}
export function reduceRemoteSession(state,command){return reduceRemoteCommand(state,command).state;}
