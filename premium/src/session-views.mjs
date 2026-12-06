import {sharedSessionRows,sharedTrackRows} from './consolidated-session-index.mjs';
import {isExitClosure,isCollectivelyClosed,canParticipate} from './coaching-session-control.mjs';
import {coachingClosureView} from './coaching-closure-view.mjs';
import {mock} from './data.mjs';
import {modes} from './coaching.mjs';
import {sessionView,debriefView} from './coaching-session-flow.mjs';
import {preparationView} from './coaching-preparation.mjs';
import {operationalSessionRows} from './operational-views.mjs';
import {formatElapsed,formatTimestamp,formatTrackAge} from './coaching-time.mjs';

const unavailable='Aucune donnée disponible';
const roleLabels={coach:'Coach',traceur:'Traceur',driver:'Conducteur',observer:'Observateur'};
const statusFor=phase=>['DEBRIEF'].includes(phase)?'Terminée':phase==='ARCHIVED'?'Archivée':phase==='CANCELLED'?'Annulée':phase==='INTERRUPTED'?'Interrompue':'En cours';
const isFinished=status=>['Terminée','Archivée'].includes(status);
const modeLabel=id=>modes.find(mode=>mode.id===id)?.title||unavailable;
const encode=id=>encodeURIComponent(id);

export const isSessionDraft=row=>row.status==='Brouillon';

export function sessionResumePriority(row){
 if(isSessionDraft(row)||!row.href)return 0;
 if(row.kind==='operational'){
  if(row.readOnly)return 0;
  if(row.status==='À compléter')return 1;
  if(row.cloudReadOnly)return 0;
  if(['active','paused'].includes(row.trackingState))return 3;
  return row.status==='En cours'?2:0;
 }
 if(!row.canResume)return 0;
 return ['LAYING','SEARCH_RUNNING','LAYING_WAIT'].includes(row.phase)?3:2;
}

export function sessionsToResume(rows){
 const time=row=>{
  const value=typeof row.sortAt==='number'?row.sortAt:Date.parse(row.sortAt||'');
  return Number.isFinite(value)?value:0;
 };
 return rows.filter(row=>sessionResumePriority(row)>0)
  .sort((a,b)=>sessionResumePriority(b)-sessionResumePriority(a)||time(b)-time(a));
}

function liveRow(record,currentSessionId){
 const {session,searchState,preparationState,tracerState}=record;
 const phase=searchState?.phase||preparationState?.phase||'PREPARATION';
 const mode=preparationState?.session?.mode||session.mode;
 const viewer=preparationState?preparationView(preparationState):null;
 const accessible=!!viewer?.team?.some(person=>person.id===viewer.viewerId);
 const current=Boolean(currentSessionId&&currentSessionId===session.id);
 const canResume=current&&accessible&&canParticipate(preparationState,viewer.viewerId)&&!isCollectivelyClosed(phase);
 const dog=session.dog||preparationState?.session?.dog||{};
 return {
  id:session.id,
  href:canResume?'/coaching/session':`/sessions/${encode(session.id)}`,
  title:session.title||`Session ${session.code||session.id}`,
  status:statusFor(phase),phase,
  trackingState:searchState?.searchTrackingState,
  team:viewer?.team,viewerId:viewer?.viewerId,
  dogId:dog.id||null,dogName:dog.name||unavailable,
  modeLabel:modeLabel(mode),roleLabel:viewer?.team?.find(person=>person.id===viewer.viewerId)?.roleLabel||unavailable,
  sortAt:session.createdAt??searchState?.search_started_at??null,
  date:session.date||(isFinished(statusFor(phase))&&Number.isFinite(Date.parse(searchState?.search_started_at||''))?formatTimestamp(searchState.search_started_at):unavailable),
  distance:phase==='DEBRIEF'||phase==='ARCHIVED'?debriefView(searchState,preparationState,tracerState||{}).summary.searchDistance:unavailable,
  duration:phase==='DEBRIEF'||phase==='ARCHIVED'?debriefView(searchState,preparationState,tracerState||{}).summary.searchSeconds+' s · mock':unavailable,
  trackAgeAtSearchStart:phase==='DEBRIEF'||phase==='ARCHIVED'?searchState.trackAgeAtSearchStart??null:null,
  trackAgeLabel:phase==='DEBRIEF'||phase==='ARCHIVED'?searchState.trackAgeAtSearchStart==null?unavailable:formatTrackAge(searchState.trackAgeAtSearchStart):null,
  canResume,kind:'coaching'
 };
}

function demoRows(){
 const statusLabel=value=>value==='EN PAUSE'?'En pause':value==='EN PRÉPARATION'?'En préparation':value==='EN COURS'?'En cours':value;
 const active=(mock.activeSessions||[]).map((source,index)=>({id:index===0?'demo:active':index===1?'demo:paused':`demo:active-${index}`,source,status:statusLabel(source.status)}));
 return [...active,{id:'demo:recent',source:mock.recent,status:'Terminée'}].map(({id,source,status})=>({
  id,href:`/sessions/${encode(id)}`,title:source.title,status,
  phase:status==='Terminée'?'DEBRIEF':'PREPARATION',dogId:'nox',dogName:mock.dog.name,
  modeLabel:unavailable,roleLabel:unavailable,date:source.date||unavailable,
  distance:source.distance||unavailable,duration:source.duration||unavailable,
  canResume:false,kind:'summary-demo'
 }));
}

export function sessionListView(catalog,{filter='Toutes',query='',dogId='',currentSessionId='',demoRows:includeDemoRows=true,operationalMissions=[],sharedSessions=[],dogIds={},viewerId}={}){
 const records=catalog.list().map(record=>liveRow(record,currentSessionId));
 const combined=[...records,...sharedSessionRows(sharedSessions,dogIds,viewerId),...operationalSessionRows(operationalMissions),...(includeDemoRows?demoRows():[])];
 const rows=[...new Map(combined.map(row=>[row.kind+':'+row.id,row])).values()];
 const normalized=String(query).trim().toLocaleLowerCase('fr');
 return rows.filter(row=>{
  const active=['Brouillon','En cours','En préparation','En pause','À reprendre','À compléter'].includes(row.status);
  const done=isFinished(row.status);
  const matchesFilter=filter==='Toutes'||filter==='En cours'&&active||filter==='Terminées'&&done||filter==='Archivées'&&row.status==='Archivée';
  const matchesQuery=!normalized||[row.title,row.dogName,row.modeLabel,row.roleLabel].join(' ').toLocaleLowerCase('fr').includes(normalized);
  return matchesFilter&&matchesQuery&&(!dogId||row.dogId===dogId);
 });
}

export function homeActiveSessionView(catalog,fallbackRows=[] ,{currentSessionId='',sharedSessions,operationalMissions=[],dogIds={},includeDemoRows=true,viewerId}={}){
 if(sharedSessions!==undefined)return sessionListView(catalog,{demoRows:includeDemoRows,currentSessionId,sharedSessions,operationalMissions,dogIds,viewerId}).filter(row=>['En cours','En pause','En préparation','Brouillon','À reprendre','À compléter'].includes(row.status));
 const records=catalog.list();
 if(!records.length)return [...fallbackRows];
 return records.map(record=>liveRow(record,currentSessionId))
  .filter(row=>!isCollectivelyClosed(row.phase))
  .map(row=>({
   ...row,
   status:row.phase==='PREPARATION'?'EN PRÉPARATION':row.phase==='LAYING_WAIT'||row.phase==='SEARCH_READY'?'EN PAUSE':'EN COURS',
   terrain:'Forêt',trace:'red'
  }));
}

export function completedSessionHistoryView(catalog,{currentSessionId='',includeDemoRows=true,sharedSessions=[],operationalMissions=[],dogIds={}}={}){
 return sessionListView(catalog,{currentSessionId,demoRows:includeDemoRows,sharedSessions,operationalMissions,dogIds})
  .filter(row=>isFinished(row.status))
  .map(row=>({...row,replayHref:row.source==='shared'?row.href+'&tab=map':row.kind==='coaching'?`/sessions/${encode(row.id)}/replay`:null}));
}

export function resolveConsultationRoute(pathname){
 const path=String(pathname||'').replace(/\/+$/,'')||'/';
 if(path==='/sessions')return {type:'session-list'};
 if(path==='/tracks')return {type:'track-list'};
 const match=path.match(/^\/(sessions|tracks)\/([^/]+)(?:\/(replay|debrief))?$/);
 if(!match)return null;
 let id;
 try{id=decodeURIComponent(match[2]);}catch{return null;}
 if(!id||id.includes('/'))return null;
 if(match[1]==='tracks')return match[3]?null:{type:'track-detail',id};
 return {type:match[3]==='replay'?'session-replay':match[3]==='debrief'?'session-debrief':'session-detail',id};
}

export function sessionDetailView(record,{currentSessionId=''}={}){
 if(!record?.session||!record.searchState||!record.preparationState)return null;
 const {session,searchState,preparationState,tracerState={}}=record;
 const phase=searchState.phase;
 if(isExitClosure(phase)){const v=coachingClosureView(record);return v?{...v,report:null,distance:v.searchDistance==null?unavailable:v.searchDistance+' m · mock',duration:unavailable,date:formatTimestamp(v.closure.occurredAt)}:null;}
 const terminal=phase==='DEBRIEF'||phase==='ARCHIVED';
 const status=statusFor(phase),dog=session.dog||preparationState.session?.dog||{};
 const mode=modeLabel(session.mode);
 if(terminal){
  const report=debriefView(searchState,preparationState,tracerState);
  return {id:session.id,title:session.title||`Session ${session.code||session.id}`,status,phase,readOnly:true,mode:report.modeLabel,dog:report.summary.dog,participants:report.summary.participants,creatorRole:roleLabels[session.creatorRole]||unavailable,date:report.summary.searchStartedAt?formatTimestamp(report.summary.searchStartedAt):unavailable,distance:report.summary.searchDistance??unavailable,duration:report.summary.totalSeconds===null?unavailable:`${report.summary.totalSeconds} s · mock`,trackAgeAtSearchStart:report.temporal.trackAgeAtSearchStart,trackAgeLabel:report.temporal.trackAgeAtSearchStart==null?unavailable:formatTrackAge(report.temporal.trackAgeAtSearchStart),temporal:report.temporal,observations:report.observations.items||[],poseAvailable:!!report.map?.paths?.some(path=>path.kind==='pose'),searchAvailable:!!report.map?.paths?.some(path=>path.kind==='search'),canResume:false,report};
 }
 const view=sessionView(searchState,preparationState,tracerState);
 const allowed=preparationView(preparationState).team.some(person=>person.id===view.viewerId);
 const current=Boolean(currentSessionId&&currentSessionId===session.id);
 return {id:session.id,title:session.title||`Session ${session.code||session.id}`,status,phase,readOnly:true,mode,dog,participants:view.team.map(person=>({name:person.name,role:person.roleLabel,status:person.status})),creatorRole:roleLabels[session.creatorRole]||unavailable,date:unavailable,distance:unavailable,duration:unavailable,observations:[],poseAvailable:false,searchAvailable:false,canResume:current&&allowed&&canParticipate(preparationState,view.viewerId),report:null};
}

export function sessionReplayView(record){
 if(isExitClosure(record?.searchState?.phase)){const v=coachingClosureView(record);return v?.canReplay?{...v,readOnly:true}:null;}
 if(!record?.searchState||!['DEBRIEF','ARCHIVED'].includes(record.searchState.phase))return null;
 const report=debriefView(record.searchState,record.preparationState,record.tracerState||{});
 return {id:record.session.id,title:record.session.title||`Session ${record.session.code||record.session.id}`,status:statusFor(record.searchState.phase),mode:report.modeLabel,map:report.map,temporal:report.temporal,events:report.events.filter(event=>['SEARCH_PAUSED','SEARCH_RESUMED'].includes(event.type)),poseAvailable:!!report.map?.paths?.some(path=>path.kind==='pose'),searchAvailable:!!report.map?.paths?.some(path=>path.kind==='search'),readOnly:true};
}

export function trackListView(libraryItems=[],sessionRecords=[],sharedSessions=[]){
 const prepared=(libraryItems||[]).map(item=>({
  cloudOnly:!!item.cloudOnly,cloudId:item.cloudId,cloudRevision:item.cloudRevision,createdAt:item.createdAt||item.trainingMemory?.createdAt||null,updatedAt:item.updatedAt||null,dogName:item.dogName||'',id:`prepared:${item.id}`,libraryId:item.id,name:item.name,kind:item.source==='gpx'?'gpx':'prepared',
  realGpx:item.provenance==='gpx-import'||Boolean(item.fileName&&item.geometry?.points?.every(p=>p.space==='wgs84')),provenance:item.provenance==='gpx-import'?'Import GPX · fichier réel':item.provenance==='copy'?`Copie d’un tracé · ${item.copiedFrom?.kind||'source'}`:item.source==='gpx'?'Import GPX · démonstration':'Préparé manuellement',
  lifecycle:item.geometry?.points?.length>1?'prepared':'draft',ownerId:item.ownerId,description:item.description||'',category:item.category||'',difficulty:item.difficulty||'',dogId:item.dogId||'',notes:item.notes||'',trainingMemory:item.trainingMemory?structuredClone(item.trainingMemory):null,
  fileName:item.fileName||null,geometryAvailable:Array.isArray(item.geometry?.points)&&item.geometry.points.length>1,
  editable:item.source!=='gpx'||item.provenance==='gpx-import',sessionId:null,map:null,path:null,points:item.geometry?.points||[]
 }));
 const derived=[];
 for(const record of sessionRecords||[]){
  if(!['DEBRIEF','ARCHIVED'].includes(record.searchState?.phase))continue;
  const replay=sessionReplayView(record);if(!replay?.map)continue;
  for(const path of replay.map.paths||[]){
   if(!['pose','search','reference'].includes(path.kind))continue;
   const archived=record.searchState.phase==='ARCHIVED';
   const traceLabel=path.kind==='pose'?'Tracé de pose':path.kind==='search'?'Tracé de relève':'Tracé préparé utilisé';
   const rawSegments=path.kind==='pose'
    ?(record.preparationState?.session?.productScenario==='external_driver_recorded'?record.searchState?.layingSegments:record.tracerState?.segments)
    :path.kind==='search'?record.searchState?.segments:null;
   // The editor currently models a continuous line. Do not join interrupted segments into invented geometry.
   const sourceSegments=Array.isArray(rawSegments)?rawSegments.filter(segment=>Array.isArray(segment)&&segment.length>=2):[];
   const sourcePoints=sourceSegments.flatMap((segment,segmentIndex)=>segment.map((point,index)=>({id:`${path.kind}-${segmentIndex+1}-${index+1}`,x:point.x,y:point.y,kind:segmentIndex===0&&index===0?'start':segmentIndex===sourceSegments.length-1&&index===segment.length-1?'arrival':'via',...(segmentIndex>0&&index===0?{breakBefore:true}:{})})));
   const copySource=sourcePoints.length>=2?{sessionId:record.session.id,kind:path.kind,points:sourcePoints}:null;
   derived.push({
    id:`session:${record.session.id}:${path.kind}`,name:`${replay.title} · ${traceLabel.toLocaleLowerCase('fr')}`,
    kind:path.kind,provenance:`${archived?'Session archivée · ':''}${traceLabel}${path.kind==='pose'&&record.session.layingRecorder==='driver'?' · enregistrée par le Conducteur':''}`,
    geometryAvailable:Boolean(path.d),editable:false,copySource,sessionId:record.session.id,path,map:replay.map
   });
  }
 }
 return [...prepared,...derived,...sharedTrackRows(sharedSessions)].map(row=>({...row,href:`/tracks/${encode(row.id)}`}));
}

export function trackDetailView(rows,id){return (rows||[]).find(row=>row.id===id)||null;}
