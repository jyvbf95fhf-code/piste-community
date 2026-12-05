import {createHash,randomBytes} from 'node:crypto';
import {projectRemoteSession} from './coaching-service.mjs';
import {preparedReferenceGeometry} from '../coaching-geographic-reference.mjs';

const hour=60*60*1000;
const phases=new Set(['PREPARATION','LAYING','TRACK_FINISHED','LAYING_WAIT','SEARCH_READY','SEARCH_RUNNING']);
const tokenPattern=/^[0-9A-Za-z_-]{43}$/;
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

export function projectGuestDemo(row,ownerId,now){
 const state=row?.state,session=state?.session;
 if(row?.owner_id!==ownerId||state?.ownerId!==ownerId||!session||
   session.mode!=='normal'||session.scenario!=='connected_traceur'||!['prepared','gpx'].includes(session.traceType))return null;
 const view=projectRemoteSession(state,ownerId,now);
 if(!['coach','traceur','driver'].includes(view.role)||session.roles?.[view.role]!==ownerId||!phases.has(view.phase)||view.liveEnded)return null;
 const proposed=view.phase==='PREPARATION'?preparedReferenceGeometry(view.referenceProposal?.reference?.geometry?.points):null;
 const reference=proposed||view.reference?.geometry;
 return {status:'live',phase:view.phase,
  reference:guestGeometry(reference?.provenance==='prepared-geographic'?reference.segments:[]),
  referenceProposed:!!proposed,
  pose:guestGeometry(view.pose?.provenance==='device-geolocation'?view.pose.segments:[]),
  search:guestGeometry(view.search?.provenance==='device-geolocation'?view.search.segments:[]),
  poseGps:guestGps(view.pose),searchGps:guestGps(view.search),
  searchActiveMs:Number.isFinite(view.searchActiveMs)?metric(view.searchActiveMs):null,
  trackingState:view.trackingState==='paused'?'paused':'active'};
}

function active(row,now){
 return !!row?.token_hash&&!row.revoked_at&&Date.parse(row.expires_at)>now;
}

function fail(status,error){return {status,body:{error}};}
function ok(body){return {status:200,body};}

export function createCoachingGuestDemo({repository,getIdentity,clock=Date.now,generateToken=makeDemoToken}){
 async function readLink(body,now){
  if(typeof body.token!=='string'||!tokenPattern.test(body.token))return ok({status:'closed'});
  const row=await repository.byToken(hashDemoToken(body.token));
  if(!active(row,now))return ok({status:'closed'});
  if(!row.session_id)return ok({status:row.bound_at?'closed':'waiting'});
  const session=await repository.session(row.session_id,row.owner_id);
  return ok(projectGuestDemo(session,row.owner_id,now)||{status:'closed'});
 }
 return async function handle(body,authorization){
  const now=clock();
  if(body?.action==='watch')return readLink(body,now);
  if(!['status','create','attach','revoke'].includes(body?.action))return fail(400,'Action inconnue.');
  const identity=await getIdentity(authorization);
  if(!identity)return fail(401,'Connecte-toi à ton compte PISTE.');
  if(!['owner_admin','admin'].includes(identity.app_metadata?.admin_role))return fail(403,'Gestion de la démo réservée aux administrateurs.');
  let row=await repository.forOwner(identity.id);
  if(!row&&body.action==='status')return ok({status:'inactive',sessionId:null,expiresAt:null});
  const current=active(row,now);
  if(body.action==='status'){
   const session=current&&row.session_id?await repository.session(row.session_id,row.owner_id):null;
   const status=!current?'inactive':row.bound_at?(projectGuestDemo(session,row.owner_id,now)?'attached':'closed'):'waiting';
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
