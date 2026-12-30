import {trackAgeAtRelief} from '../coaching-time.mjs';
import {searchGpsActiveMs} from '../coaching-driver-gps-model.mjs';
import {liveViewerHasBlindTerrain} from '../coaching-terrain-access.mjs';
import {liveActivity} from '../live-activity.mjs';
// Dedicated observer projection: never reuse a participant projection.
export const communityLiveActivePhases=['LAYING','TRACK_FINISHED','LAYING_WAIT','SEARCH_READY','SEARCH_RUNNING'];
export const communityLiveEndedPhases=['DEBRIEF','ARCHIVED','CANCELLED','INTERRUPTED'];
const ended=row=>row.state?.liveEndedAt!=null||row.ended===true||row.status==='ended'||communityLiveEndedPhases.includes(row.state?.search?.phase)||!!row.state?.session?.control?.departures?.some(d=>d.participantId===row.owner_id);
const endedProjection=row=>({id:row.id,status:'ended',ended:true,readOnly:true,role:'observer',title:'Live terminé',ownerId:row.state?.session?.mode==='full_blind'?null:row.owner_id??null});
const activityFor=(row,tracks,showBlindTerrain)=>{const result=liveActivity({lastPositionAt:tracks.reduce((latest,t)=>(t?.segments||[]).reduce((n,segment)=>segment.reduce((m,p)=>Math.max(m,Number(p.timestamp)||0),n),latest),0),updatedAt:row.updated_at});return row.state?.session?.mode==='full_blind'&&!showBlindTerrain&&result.state==='waiting'?{state:'live',label:'Activité récente · positions masquées'}:result;};
const geometry=p=>p?{version:1,...(p.departures?.length?{departures:p.departures.map(({index})=>({index}))}:{}),provenance:'device-geolocation',phase:p.phase,startedAt:p.startedAt,endedAt:p.endedAt,distanceM:Number.isFinite(p.distanceM)?p.distanceM:null,elapsedMs:Number.isFinite(p.elapsedMs)?p.elapsedMs:null,segments:(p.segments||[]).map(s=>s.map(({latitude,longitude,accuracy,timestamp})=>({latitude,longitude,accuracy,timestamp})))}:null;
export function projectCommunityLive(row,viewerId){
 if(ended(row))return endedProjection(row);
 const s=row.state,mode=s.session.mode,supervise=liveViewerHasBlindTerrain(s,viewerId);
 const pose=(mode==='normal'||supervise)?geometry(s.tracer?.gpsPose):null;
 const search=(supervise||['normal','simple_blind'].includes(mode))?geometry(s.search?.gpsSearch):null;
 if(search&&s.search.search_started_at){
  const elapsed=searchGpsActiveMs({...s.search,searchTotalPausedMs:s.search.searchTotalPausedMs??0});
  if(Number.isFinite(elapsed))search.elapsedMs=elapsed;
 }
 const trackingState=s.search.phase==='SEARCH_RUNNING'&&s.search.searchTrackingState==='paused'?'paused':null;
 return {id:row.id,ownerId:mode==='full_blind'?null:row.owner_id,isOwner:viewerId===row.owner_id,title:'Coaching en direct',mode,...(s.assist?{assistedMode:true}:{}),phase:s.search.phase,trackingState,version:row.version,
  trackAgeAtSearchStart:pose&&s.search.phase==='SEARCH_RUNNING'?trackAgeAtRelief(s.search):null,
  activity:activityFor(row,[pose,search],supervise),readOnly:true,role:'observer',pose,search,
  map:{gpsPose:pose,gpsSearch:search,events:[],showTracerMarker:supervise,endpointVisibility:{start:false,arrival:false}}};
}
export function createCommunityLiveService(admin,experimentalJournal=false){const rpc=async(name,args)=>{const {data,error}=await admin.rpc(name,args);if(error)throw Object.assign(Error('Live inaccessible.'),{status:error.code==='42501'?403:503});return data;};return {
 async list(actorId){const rows=await rpc(experimentalJournal?'community_live_expanded':'community_live_sessions',{p_actor:actorId,p_session_id:null});return {version:1,sessions:rows.filter(r=>r.owner_id!==actorId&&!ended(r)&&communityLiveActivePhases.includes(r.state?.search?.phase)).map(r=>{const {id,ownerId,isOwner,title,mode,assistedMode,phase,version,activity}=projectCommunityLive(r,actorId);return {id,ownerId,isOwner,title,mode,...(assistedMode?{assistedMode}:{}),phase,version,activity,...(r.updated_at?{updatedAt:r.updated_at}:{})};})};},
 async read(actorId,sessionId){const rows=await rpc(experimentalJournal?'community_live_expanded':'community_live_sessions',{p_actor:actorId,p_session_id:sessionId});const row=rows.find(r=>r.id===sessionId&&(ended(r)||communityLiveActivePhases.includes(r.state?.search?.phase)));if(!row)throw Object.assign(Error('Live inaccessible.'),{status:403});return {projection:projectCommunityLive(row,actorId)};}
};}
