import {trackAgeAtRelief} from '../coaching-time.mjs';
import {createHash,randomBytes} from 'node:crypto';
import {projectRemoteSession} from './coaching-service.mjs';
import {OPS_GUEST_DEMO_OWNER_ID} from '../ops-guest-demo-access.mjs';
import {selectHistoricalWeather} from '../session-weather-history.mjs';
import {preparedReferenceGeometry} from '../coaching-geographic-reference.mjs';

const hour=60*60*1000, recapWindow=10*60*1000;
const phases=new Set(['PREPARATION','LAYING','TRACK_FINISHED','LAYING_WAIT','SEARCH_READY','SEARCH_RUNNING']);
const tokenPattern=/^[0-9A-Za-z_-]{43}$/;
const localOpsId=/^operational-[0-9]+-[a-z0-9]+$/;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const hashDemoToken=token=>createHash('sha256').update(token).digest('hex');
export const makeDemoToken=()=>randomBytes(32).toString('base64url');

function guestGeometry(segments,format=(latitude,longitude)=>[latitude,longitude]){
 if(!Array.isArray(segments))return [];
 return segments.flatMap(segment=>{
  if(!Array.isArray(segment))return [];
  const step=Math.max(1,Math.ceil(segment.length/2500));
  const points=segment.flatMap((point,index)=>{
   if(index%step!==0&&index!==segment.length-1)return [];
   if(!point||point.space&&point.space!=='wgs84')return [];
   const latitude=point.latitude??point.y,longitude=point.longitude??point.x;
   return Number.isFinite(latitude)&&Math.abs(latitude)<=90&&Number.isFinite(longitude)&&Math.abs(longitude)<=180
    ?[format(latitude,longitude,point)]:[];
  });
  return points.length?[points]:[];
 });
}

const metric=value=>Number.isFinite(value)&&value>=0?value:0;
function guestGps(track){
 if(track?.provenance!=='device-geolocation')return null;
 return {sessionId:'guest-demo',provenance:track.provenance,phase:track.phase,distanceM:metric(track.distanceM),elapsedMs:metric(track.elapsedMs),
  segments:guestGeometry(track.segments,(latitude,longitude,point)=>({latitude,longitude,accuracy:metric(point.accuracy),
   timestamp:metric(point.timestamp),...(point.trackingState==='paused'?{trackingState:'paused'}:{})}))};
}

export function projectGuestDemo(row,managerId,now,{includeRecap=false}={}){
 const state=row?.state,session=state?.session;
 const ownsSession=row?.owner_id===managerId;
 const accountWideAccess=managerId===OPS_GUEST_DEMO_OWNER_ID;
 if(!session||!row?.owner_id||state.ownerId!==row.owner_id||(!ownsSession&&!accountWideAccess)||
    !['normal','simple_blind'].includes(session.mode))return null;
 const member=state.members?.find(person=>person.id===managerId);
 const assigned=member?.role==='observer'
  ?accountWideAccess&&session.roles?.observers?.includes(managerId)
  :['coach','traceur','driver'].includes(member?.role)&&session.roles?.[member.role]===managerId;
 if(!assigned)return null;
 const view=projectRemoteSession(state,managerId,now);
 const finishedAt=state.searchCompletedAt??Date.parse(state.search.search_finished_at||'');
 const ended=['DEBRIEF','ARCHIVED'].includes(view.phase);
 if(ended&&(!includeRecap||!Number.isFinite(finishedAt)||finishedAt>now||now-finishedAt>=recapWindow))return null;
 if(!ended&&(!phases.has(view.phase)||view.liveEnded))return null;
 const search=state.search;
 const paused=view.trackingState==='paused';
 const pausedAt=paused?Date.parse(search.searchPausedAt||''):NaN;
 const pauseMs=metric(search.searchTotalPausedMs)+(Number.isFinite(pausedAt)?Math.max(0,now-pausedAt):0);
 const searching=ended||view.phase==='SEARCH_RUNNING';
 const trackAgeAtSearchStart=searching&&session.mode==='normal'&&view.pose?trackAgeAtRelief(search):null;
 const weather=selectHistoricalWeather((view.weatherHistory||[]).filter(row=>session.mode==='normal'||row.kind==='search'),ended?finishedAt:now);
 if(ended)return {status:'finished',recapUntil:finishedAt+recapWindow,distanceM:view.search?.distanceM??null,trackAgeAtSearchStart,
  activeMs:search.searchActiveDurationMs??view.searchActiveMs,pauseMs,weather:guestWeather(weather)};

 const sharedPose=session.mode==='normal'?view.pose:null;
 const proposed=session.mode==='normal'&&view.phase==='PREPARATION'?preparedReferenceGeometry(view.referenceProposal?.reference?.geometry?.points):null;
 const reference=session.mode==='normal'?(proposed||view.reference?.geometry):null;
 return {status:'live',phase:view.phase,blind:session.mode==='simple_blind',trackAgeAtSearchStart,directSearch:session.scenario==='external_traceur',
  traceurInPlace:session.mode==='normal'&&session.scenario==='connected_traceur'&&view.phase==='SEARCH_READY',weather:guestWeather(weather),pauseMs:searching?pauseMs:null,
  reference:guestGeometry(reference?.provenance==='prepared-geographic'?reference.segments:[]),
  referenceProposed:!!proposed,
  pose:guestGeometry(sharedPose?.provenance==='device-geolocation'?sharedPose.segments:[]),
  search:guestGeometry(view.search?.provenance==='device-geolocation'?view.search.segments:[]),
  poseGps:guestGps(sharedPose),searchGps:guestGps(view.search),
  searchActiveMs:Number.isFinite(view.searchActiveMs)?metric(view.searchActiveMs):null,
  trackingState:view.trackingState==='paused'?'paused':'active'};
}

function guestWeather(weather){
 if(!weather)return null;
 const {temperature_c,wind_speed_kmh,wind_direction_deg,observedAt}=weather;
 return {temperature_c,wind_speed_kmh,wind_direction_deg,observedAt};
}
function active(row,now){
 return !!row?.token_hash&&!row.revoked_at&&Date.parse(row.expires_at)>now;
}

function fail(status,error){return {status,body:{error}};}
function ok(body){return {status:200,body};}

export function createCoachingGuestDemo({repository,getIdentity,clock=Date.now,generateToken=makeDemoToken}){
 async function resolveOpsLink(row,now){
  if(!active(row,now))return null;
  if(row.session_id)return row;
  const publication=await repository.opsPublicationForMission(row.owner_id,row.local_mission_id);
  if(!publication)return row;
  if(publication.generation!==1)return null;
  const link=await repository.updateOpsLink(row,{session_id:publication.id,generation:1})||
   await repository.opsLinkByToken(row.token_hash);
  return active(link,now)&&link.owner_id===row.owner_id&&link.session_id===publication.id&&link.generation===1?link:null;
 }
 async function readLink(body,now){
  if(typeof body.token!=='string'||!tokenPattern.test(body.token))return ok({status:'closed'});
  const hash=hashDemoToken(body.token);
  if(body.kind==='ops'){
   const row=await repository.opsLinkByToken(hash);
   if(row?.owner_id!==OPS_GUEST_DEMO_OWNER_ID||!active(row,now))return ok({status:'closed'});
   const link=await resolveOpsLink(row,now);
   if(!link)return ok({status:'closed'});
   if(!link.session_id)return ok({status:'waiting'});
   const frame=await repository.opsFrame(link.session_id,link.owner_id,link.generation);
   if(!frame)return ok({status:'closed'});
   if(frame.status==='ending')return ok({status:'ending'});
   if(frame.status==='finished')return ok({status:'finished',recapUntil:Math.min(Date.parse(row.expires_at),frame.recapUntil),
    distanceM:frame.distance,activeMs:Number.isFinite(frame.seconds)?frame.seconds*1000:null,pauseMs:frame.pauseMs,pauseEstimated:true});
   const segments=[];
   let lastSegment;
   for(const [segment,latitude,longitude,accuracy,timestamp] of frame.points){
    if(lastSegment!==segment){segments.push([]);lastSegment=segment;}
    segments.at(-1).push({latitude,longitude,accuracy,timestamp});
   }
   const seconds=Number.isFinite(frame.seconds)?metric(frame.seconds):null;
   const searchGps=guestGps({provenance:'device-geolocation',phase:'active',segments,distanceM:frame.distance,elapsedMs:(seconds??0)*1000});
   return ok({status:'live',kind:'ops',phase:frame.ready?'PREPARATION':'SEARCH_RUNNING',searchGps:frame.ready?null:searchGps,searchActiveMs:seconds===null?null:seconds*1000,pauseMs:frame.pauseMs,pauseEstimated:true,trackingState:frame.paused?'paused':'active'});
  }
  const row=await repository.byToken(hash);
  if(row?.owner_id!==OPS_GUEST_DEMO_OWNER_ID||!active(row,now))return ok({status:'closed'});
  if(!row.session_id)return ok({status:row.bound_at?'closed':'waiting'});
  const session=await repository.session(row.session_id,row.owner_id);
  const view=projectGuestDemo(session,row.owner_id,now,{includeRecap:true});
  if(view?.status==='finished')view.recapUntil=Math.min(view.recapUntil,Date.parse(row.expires_at));
  return ok(view||{status:'closed'});
 }
 return async function handle(body,authorization){
  const now=clock();
  if(body?.action==='watch')return readLink(body,now);
  if(!['status','create','attach','revoke','prepare'].includes(body?.action))return fail(400,'Action inconnue.');
  const identity=await getIdentity(authorization);
  if(!identity)return fail(401,'Connecte-toi à ton compte PISTE.');
  if(identity.id!==OPS_GUEST_DEMO_OWNER_ID||identity.app_metadata?.admin_role!=='owner_admin')return fail(403,'Gestion de la démo réservée aux administrateurs.');
  if(body.kind==='ops'){
   if(identity.id!==OPS_GUEST_DEMO_OWNER_ID)return fail(403,'Lien invité OPS réservé au compte propriétaire.');
   const local=typeof body.localMissionId==='string'&&body.localMissionId.length<=64&&localOpsId.test(body.localMissionId);
   if(!['status','create','revoke','prepare'].includes(body.action)||
      (body.action==='prepare'?!local:!(local||uuid.test(body.sessionId||''))))return fail(400,'Mission invalide.');
   const existing=await repository.opsLinkForOwner(identity.id);
   const resolved=body.action==='revoke'?existing:await resolveOpsLink(existing,now);
   const row=resolved||existing;
   const stillActive=active(resolved,now);
   const frameStatus=stillActive&&row.session_id?(await repository.opsFrame(row.session_id,identity.id,row.generation))?.status:null;
   const pending=stillActive&&!row.session_id;
   const attachedHere=stillActive&&(local&&row.local_mission_id===body.localMissionId||uuid.test(body.sessionId||'')&&row.session_id===body.sessionId);
   if(body.action==='status')return ok({status:pending||frameStatus?'attached':'inactive',sessionId:row?.session_id,localMissionId:row?.local_mission_id,expiresAt:row?.expires_at,pending});
   if(body.action==='revoke'){
    if(!attachedHere)return fail(409,'Le lien actif appartient à une autre mission.');
    let updated=await repository.updateOpsLink(row,{revoked_at:new Date(now).toISOString()});
    if(!updated&&pending){
     const latest=await repository.opsLinkForOwner(identity.id);
     if(latest?.token_hash===row.token_hash&&active(latest,now))updated=await repository.updateOpsLink(latest,{revoked_at:new Date(now).toISOString()});
    }
    return updated?ok({status:'closed'}):fail(409,'Le lien a changé. Réessaie.');
   }
   if(pending||frameStatus==='live')return fail(409,'Un lien OPS est déjà actif. Ferme-le avant d’en créer un autre.');
   let sessionId=null,generation=null;
   if(body.action==='prepare'){
    const publication=await repository.opsPublicationForMission(identity.id,body.localMissionId);
    if(publication){
     const frame=await repository.opsFrame(publication.id,identity.id,publication.generation);
     if(frame?.status!=='live')return fail(409,'Le Live de cette mission est terminé.');
     sessionId=publication.id;generation=publication.generation;
    }
   }else{
    if(!uuid.test(body.sessionId||''))return fail(400,'Démarre le partage Live de cette mission.');
    const frame=await repository.opsFrame(body.sessionId,identity.id);
    if(frame?.status!=='live')return fail(409,'Démarre le partage Live de cette mission.');
    sessionId=body.sessionId;generation=frame.generation;
   }
   const token=generateToken(),expiresAt=new Date(now+3*hour).toISOString();
   const values={session_id:sessionId,generation,token_hash:hashDemoToken(token),expires_at:expiresAt,revoked_at:null,
    ...(body.action==='prepare'?{local_mission_id:body.localMissionId}:row?.local_mission_id?{local_mission_id:null}:{})};
   const saved=row?await repository.updateOpsLink(row,values):await repository.createOpsLink(identity.id,values);
   return saved?ok({token,expiresAt,pending:sessionId===null}):fail(409,'Le lien a changé. Réessaie.');
  }
  if(body.action==='prepare')return fail(400,'Action inconnue.');
  let row=await repository.forOwner(identity.id);
  if(!row&&body.action==='status')return ok({status:'inactive',sessionId:null,expiresAt:null});
  const current=active(row,now);
  if(body.action==='status'){
   const session=current&&row.session_id?await repository.session(row.session_id,row.owner_id):null;
   const status=!current?'inactive':row.bound_at?(projectGuestDemo(session,row.owner_id,now,{includeRecap:true})?'attached':'closed'):'waiting';
   return ok({status,sessionId:row.session_id,expiresAt:row.expires_at});
  }
  if(typeof body.sessionId!=='string'||!uuid.test(body.sessionId))return fail(400,'Session invalide.');
  if(body.action==='create'){
   if(current&&(row.bound_at?projectGuestDemo(await repository.session(row.session_id,row.owner_id),row.owner_id,now):body.replaceWaiting!==true)){
    return fail(409,'Un lien est déjà actif. Ferme-le avant d’en créer un autre.');
   }
   const session=await repository.session(body.sessionId,identity.id);
   if(!projectGuestDemo(session,identity.id,now))return fail(409,'Cette séance n’est pas compatible avec le lien invité.');
   if(!row){
    await repository.ensureOwner(identity.id);
    row=await repository.forOwner(identity.id);
    if(!row||active(row,now))return fail(409,'Le lien a changé. Réessaie.');
   }
   const token=generateToken(),expiresAt=new Date(now+3*hour).toISOString();
   const updated=await repository.update(row,{token_hash:hashDemoToken(token),expires_at:expiresAt,session_id:body.sessionId,bound_at:new Date(now).toISOString(),revoked_at:null});
   return updated?ok({token,expiresAt}):fail(409,'Le lien a changé. Réessaie.');
  }
  if(!current)return fail(409,'Prépare un lien invité actif.');
  if(body.action==='revoke'){
   if(row.session_id!==body.sessionId)return fail(409,'Le lien actif appartient à une autre séance.');
   const updated=await repository.update(row,{revoked_at:new Date(now).toISOString()});
   return updated?ok({status:'closed'}):fail(409,'Le lien a changé. Réessaie.');
  }
  if(row.bound_at)return row.session_id===body.sessionId?ok({status:'attached'}):fail(409,'Le lien est déjà associé à une séance.');
  const session=await repository.session(body.sessionId,identity.id);
  const projection=projectGuestDemo(session,identity.id,now);
  if(!projection)return fail(409,'Cette séance n’est pas compatible avec le lien invité.');
  const expiresAt=new Date(Math.min(Date.parse(row.expires_at),now+3*hour)).toISOString();
  const updated=await repository.update(row,{session_id:body.sessionId,bound_at:new Date(now).toISOString(),expires_at:expiresAt});
  return updated?ok({status:'attached'}):fail(409,'Le lien a changé. Réessaie.');
 };
}
