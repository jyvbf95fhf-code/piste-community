import {adminHub} from './admin-hub.mjs';
import {packGps,packLive} from '../coaching-gps-delta.mjs';
import {notifyTeamMessage} from './team-message-push.mjs';
import {RETURN_LATER_MESSAGE} from '../coaching-pose-handoff.mjs';
import {dogMileageTotals} from '../dog-mileage.mjs';
import {buildAccountAnalysisSources} from '../account-analysis-sources.mjs';
import {createPersonalDataRepository} from './personal-data-repository.mjs';
import {createCommunityFeedService} from './community-feed-service.mjs';
import {cleanAccountStorage} from './admin-account-storage.mjs';
import {createCommunityLiveService} from './community-live-service.mjs';
import {canJoinCoaching,targetedCoachingExpiresAt} from '../coaching-invitation-policy.mjs';
import {createWebPushService} from './web-push-service.mjs';
import {createLiveStartPush} from './live-start-push.mjs';
import {createCoachingStagePush} from './coaching-stage-push.mjs';
import {createPreparedTrackShareService} from './prepared-track-share-service.mjs';
import {createCommunityFriendshipService} from './community-friendship-service.mjs';
import {createCoachingInboxService} from './coaching-inbox-service.mjs';
import {coachingTeamContacts} from '../coaching-team.mjs';
import {loadPremiumCodeEntitlement,loadPremiumCodeCatalogue,redeemPremiumCode,managePremiumCode} from './premium-code-service.mjs';
import {exportAccountData} from './data-exports-service.mjs';
import {projectAdminSnapshot} from './admin-service.mjs';
import {projectVerifiedCapabilities} from './account-capabilities.mjs';
import {createRemoteSession,joinRemoteSession,reduceRemoteCommand,projectRemoteSession} from './coaching-service.mjs';
const hash=async text=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))].map(n=>n.toString(16).padStart(2,'0')).join('');
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(x);
function error(message,status=400){throw Object.assign(Error(message),{status});}
const assertResult=result=>{if(result.error){const code=result.error.code;if(['PGRST000','PGRST001','PGRST002','PGRST003','53300','57014','57P03'].includes(code))throw Object.assign(Error('Serveur temporairement occupé.'),{status:503,overloaded:true});error(['40001','PT409'].includes(code)?'Session mise à jour ailleurs : actualisez puis réessayez.':code==='42501'?'Accès refusé.':'Commande refusée.',['40001','PT409'].includes(code)?409:code==='42501'?403:400);}return result.data;};
async function contactDogMileage(admin,ownerId,dogs,now){
 const repository=createPersonalDataRepository(admin,ownerId);
 const readRecords=async kind=>{
  const records=[];
  let cursor=null;
  do{
   const page=await repository.list({kind,cursor});
   records.push(...page.records.filter(record=>!record.deletedAt));
   cursor=page.cursor;
  }while(cursor);
  return records;
 };
 const readShared=async ()=>{
  const sessions=[];
  let cursor=null;
  do{
   let query=admin.from('coaching_remote_sessions').select('id,state')
    .contains('state',{members:[{id:ownerId}]}).order('id').limit(50);
   if(cursor)query=query.gt('id',cursor);
   const rows=assertResult(await query)||[];
   sessions.push(...rows.map(row=>projectRemoteSession(row.state,ownerId,now)));
   cursor=rows.length===50?rows.at(-1).id:null;
  }while(cursor);
  return sessions;
 };
 const [links,missions,sharedSessions]=await Promise.all([
  readRecords('session-dog-link'),readRecords('ops'),readShared()
 ]);
 const sources=buildAccountAnalysisSources({
  ownerId,sharedOwnerId:ownerId,dogs,sharedSessions,
  dogIds:Object.fromEntries(links.map(({payload})=>[payload.sessionId,payload.dogId])),
  operationalMissions:missions.map(({id,payload})=>({...payload,id,ownerUserId:ownerId}))
 });
 return dogMileageTotals(dogs,sources);
}
export function createCoachingHandler({admin,authClient,gpsMetricsEnabled=false,conditionalReads=false,clock=Date.now,giftCodesEnabled=false,accountDeletionEnabled=false,teamContactsProvider=null,friendshipsEnabled=false,socialLiveEnabled=false,coachingInboxEnabled=false,pushDelivery=null,liveStartPushEnabled=false,background=work=>{void work.catch(()=>{});}}={}){
 const friendships=createCommunityFriendshipService(admin,{socialLiveEnabled});
 const push=createWebPushService(admin,pushDelivery);
 const coachingStagePush=createCoachingStagePush({admin,push,delivery:pushDelivery});
 const liveStartPush=createLiveStartPush({admin,delivery:pushDelivery,enabled:liveStartPushEnabled&&socialLiveEnabled});
 return async request=>{
 const origin=request.headers.get('origin')||'',allowed=!origin||/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin)||/^https:\/\/piste-community-v2-premium(?:-[a-z0-9-]+-mw2f59b8p2-4030s-projects)?\.vercel\.app$/.test(origin);const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin',...(allowed&&origin?{'Access-Control-Allow-Origin':origin}:{}),'Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info','Access-Control-Allow-Methods':'POST,OPTIONS'};
 const respond=(body,status=200,overloaded=false)=>{
  if(status>=500&&!overloaded)background(Promise.resolve(admin.rpc('v2_admin_hub',{p_actor:null,p_op:'failure',p:{status}})));
  return new Response(JSON.stringify(body),{status,headers});
 };
 try{
 if(!allowed)error('Origine non autorisée.',403);if(request.method==='OPTIONS')return new Response(null,{status:204,headers});if(request.method!=='POST')error('Méthode non autorisée.',405);
 if(Number(request.headers.get('content-length')||0)>200000)error('Requête trop volumineuse.',413);const text=await request.text();if(text.length>200000)error('Requête trop volumineuse.',413);let body;try{body=JSON.parse(text);}catch{error('Requête invalide.');}
 const sharing=createPreparedTrackShareService(admin,{clock});
 if(body.operation==='prepared-share-read')return respond(await sharing.read(body.token));
 const token=request.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];if(!token)error('Connexion requise.',401);const result=await authClient.auth.getUser(token);if(result.error||!result.data?.user)error('Connexion expirée.',401);const uid=result.data.user.id;
 const profile=assertResult(await admin.from('coaching_remote_users').select(body.operation==='profile'?'id,display_name,qa,enabled,profile_photo':'id,display_name,qa,enabled').eq('id',uid).eq('enabled',true).maybeSingle());if(!profile)error('Compte non autorisé pour ce pilote.',403);
 if(body.operation==='admin-heartbeat'){
  return respond(assertResult(await admin.rpc('v2_admin_hub',{p_actor:uid,p_op:'heartbeat',p:{camera:body.camera===true,watching:body.watching===true,viewers:Number.isInteger(body.viewers)?Math.max(0,Math.min(1000,body.viewers)):0}})));
 }
 if(body.operation==='profile-photo-save'){
  const photo=body.photo;
  if(photo!==null&&(typeof photo!=='string'||photo.length>120000||!/^data:image\/jpeg;base64,\/9j\/[a-z0-9+/]+=*$/i.test(photo)))error('Photo de profil invalide.');
  assertResult(await admin.from('coaching_remote_users').update({profile_photo:photo}).eq('id',uid).eq('enabled',true));
  return respond({profilePhoto:photo});
 }
 if(body.operation==='push-public-key')return respond(await push.publicKey());
 if(body.operation==='push-subscribe')return respond(await push.subscribe(uid,body.subscription));
 if(body.operation==='push-unsubscribe')return respond(await push.unsubscribe(uid,body.endpoint));
 if(body.operation==='prepared-share-create')return respond(await sharing.create(uid,body));
 if(body.operation==='prepared-share-list')return respond(await sharing.list(uid,body.sourceId));
 if(body.operation==='prepared-share-revoke')return respond(await sharing.revoke(uid,body.id));
 const codeEntitlement=giftCodesEnabled&&['profile','authorize-feature','video-context','export-data','admin-snapshot'].includes(body.operation)?await loadPremiumCodeEntitlement(admin,uid):null;
 const capabilities=projectVerifiedCapabilities(result.data.user,profile,clock(),codeEntitlement);
 if(body.operation==='premium-code-redeem'){
  if(!giftCodesEnabled)error('Les codes cadeaux sont en attente d’activation serveur.',503);
  const redeemed=await redeemPremiumCode(admin,uid,body.code);
  return respond({ok:true,...projectVerifiedCapabilities(result.data.user,profile,clock(),redeemed.entitlement)});
 }
 if(body.operation==='export-data')return respond(await exportAccountData({admin,uid,capabilities,body,clock}));
 // Recheck identity, membership and premium on every call. Never return geometry.
 if(body.operation==='video-context'){
  if(!capabilities.permissions.premium)error('Accès Premium requis.',403);
  const id=body.sessionId;
  if(!uuid(id))error('Identifiant de session invalide.');
  const live=body.live===true;
  let state;
  if(live){
   if(!socialLiveEnabled)error('Live indisponible.',503);
   const result=await admin.rpc('community_live_sessions',{p_actor:uid,p_session_id:id});
   if(result.error)error('Live inaccessible.',result.error.code==='42501'?403:503);
   state=result.data?.find(row=>row.id===id&&!row.ended&&row.status!=='ended')?.state;
  }else{
   const result=await admin.from('coaching_remote_sessions')
    .select('members:state->members,mode:state->session->>mode,departures:state->session->control->departures,phase:state->search->>phase,liveEndedAt:state->liveEndedAt')
    .eq('id',id).maybeSingle();
   if(result.error)error('Lecture indisponible.',503);
   const r=result.data;
   if(r)state={members:r.members,session:{mode:r.mode,control:{departures:r.departures}},search:{phase:r.phase},liveEndedAt:r.liveEndedAt};
  }
  const who=state?.members?.find(m=>m.id===uid);
  if(!state||!Array.isArray(state.members)||(!live&&!who)||state.liveEndedAt!=null||
    state.search?.phase!=='SEARCH_RUNNING'||state.session?.control?.departures?.some(d=>d.participantId===uid))
   error('Vidéo inaccessible.',403);
  const base={id,mode:state.session.mode,phase:state.search.phase};
  const member=who?{...base,role:who.role}:null;
  return respond({authorized:true,uid,member,projection:live?{...base,role:'observer',readOnly:true}:member});
 }
 if(body.operation==='authorize-feature'){
  const allowed={premium:capabilities.permissions.premium,science:capabilities.permissions.research,jumolf:capabilities.jumolf_entitlement.entitlement!=='none',smart_routing:capabilities.permissions.premium,live_ops_advanced:capabilities.permissions.premium,coaching_advanced:capabilities.permissions.premium,analytics_advanced:capabilities.permissions.premium,export_advanced:capabilities.permissions.premium}[body.feature];
  if(!allowed)error('Accès non autorisé.',403);return respond({authorized:true,...capabilities});
 }
 if(body.operation==='admin-hub'){
  if(capabilities.admin_role!=='owner_admin')error('Accès propriétaire requis.',403);
  if(!giftCodesEnabled&&body.op==='campaign')error('Codes indisponibles.',403);
  return respond(await adminHub(admin,uid,body,push,background));
 }
 if(['admin-snapshot','admin-command'].includes(body.operation)){
  if(capabilities.admin_role!=='owner_admin')error('Accès propriétaire requis.',403);
  if(body.operation==='admin-snapshot'){
   const snapshot=assertResult(await admin.rpc('v2_admin_snapshot',{p_actor:uid}));
   const codes=giftCodesEnabled?await loadPremiumCodeCatalogue(admin,uid,{page:body.codesPage,historyPage:body.codesHistoryPage}):null;
   if(codes)snapshot.members=(snapshot.members||[]).map(m=>({...m,premium_code_entitlement:codes.member_grants?.[m.id]||null}));
   return respond({...projectAdminSnapshot({...snapshot,account_deletion_version:accountDeletionEnabled?1:0},clock()),...(codes?{gift_codes_version:codes.gift_codes_version,codes:codes.codes,code_history:codes.history,code_pagination:{page:codes.page,history_page:codes.history_page,total:codes.total,history_total:codes.history_total}}:{})});
  }
  if(giftCodesEnabled&&['create-code','activate-code','deactivate-code'].includes(body.action))return respond(await managePremiumCode(admin,uid,body.action,body.payload,body.targetId));
  if(!uuid(body.targetId)||typeof body.action!=='string'||!body.payload||typeof body.payload!=='object'||Array.isArray(body.payload))error('Commande Admin invalide.');
  if(body.action==='delete-account'){
   if(!accountDeletionEnabled)error('Suppression de compte en attente d’activation serveur.',503);
   const p=body.payload;
   if(body.targetId===uid)error('Le compte propriétaire est protégé.',403);
   if(p.confirmed!==true||p.confirmation!=='SUPPRIMER'||typeof p.email!=='string'||!p.email.trim()||typeof p.reason!=='string'||p.reason.trim().length<2||p.reason.length>180)error('Confirmez la suppression avec l’adresse e-mail, SUPPRIMER et un motif.');
   const confirmed={confirmed:true,confirmation:p.confirmation,email:p.email,reason:p.reason.trim()};
   const cleanup=await cleanAccountStorage(admin,uid,body.targetId,confirmed);
   const deletion=cleanup.error?{error:cleanup.error}:await admin.rpc('v2_admin_delete_account',{p_actor:uid,p_target:body.targetId,p_payload:confirmed});
   if(deletion.error){
    const reasons={storage_cleanup_failed:'Nettoyage des fichiers incomplet. Le compte est conservé ; réessayez.',shared_coaching_data:'Ce compte est lié à un dossier Coaching partagé. Suppression bloquée pour préserver les autres membres ; vous pouvez suspendre son accès.',shared_live_data:'Ce compte est lié à un dossier Live partagé. Vous pouvez suspendre son accès.',storage_objects:'Ce compte possède des fichiers. Leur suppression doit être traitée avant celle du compte ; vous pouvez suspendre son accès.',owner_protected:'Le compte propriétaire est protégé.',owner_required:'Accès propriétaire requis.',email_confirmation_required:'L’adresse e-mail ne correspond plus au compte. Actualisez la fiche.',member_not_found:'Ce compte n’existe plus. Actualisez la liste.',confirmation_required:'La confirmation de suppression est requise.',reason_required:'Indiquez un motif de 2 à 180 caractères.'};
    const code=deletion.error.message;if(cleanup.removed>0)error('Des fichiers ont été supprimés, mais la suppression du compte n’est pas terminée. Actualisez puis réessayez.',409);error(reasons[code]||'Suppression non effectuée. Aucune donnée n’a été supprimée ; actualisez et réessayez.',deletion.error.code==='42501'?403:['shared_coaching_data','shared_live_data','storage_objects','email_confirmation_required','member_not_found'].includes(code)?409:400);
   }
   return respond(deletion.data);
  }
  return respond(assertResult(await admin.rpc('v2_admin_command',{p_actor:uid,p_action:body.action,p_target:body.targetId,p_payload:body.payload})));
 }
 const teamContacts=async ownerId=>{if(typeof teamContactsProvider!=='function')error('Les amis réels sont en attente de raccordement serveur.',503);return coachingTeamContacts(await teamContactsProvider(ownerId),ownerId);};
 const inbox=createCoachingInboxService({admin,contacts:teamContacts,clock,result:assertResult});
 if(['coaching-inbox','accept-coaching-invitation','decline-coaching-invitation'].includes(body.operation)&&!coachingInboxEnabled)error('Invitations Coaching en attente d’activation serveur.',503);
 if(body.operation==='coaching-inbox')return respond(await inbox.inbox(uid));
 if(body.operation==='coaching-contacts'){
  const contacts=await teamContacts(uid);
  if(body.page===undefined)return respond({version:1,ownerId:uid,contacts});
  if(!Number.isSafeInteger(body.page)||body.page<0)error('Page de contacts invalide.');
  const catalogueId=await hash(JSON.stringify(contacts));
  if(body.catalogueId!==undefined&&body.catalogueId!==catalogueId)error('Vos amis ont changé : actualisez le catalogue.',409);
  const offset=body.page*200;return respond({version:1,ownerId:uid,contacts:contacts.slice(offset,offset+200),page:body.page,total:contacts.length,catalogueId,hasMore:offset+200<contacts.length});
 }
 if(['community-feed-snapshot','community-feed-command'].includes(body.operation)){const feed=createCommunityFeedService(admin);return respond(await (body.operation==='community-feed-snapshot'?feed.snapshot(uid,{postId:body.postId}):feed.command(uid,body)));}
 if(['community-friendship-snapshot','community-friendship-command','community-friendship-profile'].includes(body.operation)){
  if(!friendshipsEnabled)error('Amitiés en attente d’activation serveur.',503);
  if(body.operation==='community-friendship-profile'){
   if(!uuid(body.peerId))error('Identifiant de profil invalide.');
   const social=await friendships.snapshot(uid);
   const peer=assertResult(await admin.from('coaching_remote_users').select('id,display_name,profile_photo').eq('id',body.peerId).eq('enabled',true).maybeSingle());
   if(!peer)error('Profil indisponible.',404);
   const dogs=[];
   if(social.contacts.some(contact=>contact.id===peer.id)){
    const records=assertResult(await admin.from('v2_personal_records')
     .select('id,payload').eq('owner_id',peer.id).eq('kind','dog').is('deleted_at',null).order('id').limit(50))||[];
    for(const {id,payload} of records){
     if(typeof payload?.name!=='string')continue;
     const {name,breed,sex,dateOfBirth,specialty,portrait,disciplines}=payload;
     const photo=payload.personalPhotoDataUrl;
     const personalPhotoDataUrl=typeof photo==='string'&&/^data:image\/(?:png|jpeg|webp|gif);base64,[a-z0-9+/]+=*$/i.test(photo)?photo:null;
     dogs.push({id,name,breed,sex,dateOfBirth,specialty,portrait,disciplines,personalPhotoDataUrl});
    }
   }
   if(dogs.length){
    const mileage=await contactDogMileage(admin,peer.id,dogs,clock());
    for(const dog of dogs)dog.mileage=mileage[dog.id];
   }
   return respond({id:peer.id,displayName:peer.display_name,profilePhoto:peer.profile_photo??null,dogs});
  }
  const friendshipResult=await (body.operation==='community-friendship-snapshot'?friendships.snapshot(uid):friendships.command(uid,body));if(body.operation==='community-friendship-command'&&body.action==='contact-request'&&body.peerId!==uid)background(push.notify(body.peerId,{body:'Vous avez reçu une demande de contact.',tag:'piste-contact'}));return respond(friendshipResult);
 }
 if(['community-live-list','community-live-read','community-member-search'].includes(body.operation)){
  if(!socialLiveEnabled)error('Live social en attente d’activation serveur.',503);
  if(body.operation==='community-member-search')return respond(await friendships.search(uid,body.query));
  const live=createCommunityLiveService(admin);
  if(body.operation==='community-live-list')return respond(await live.list(uid));
  if(!uuid(body.sessionId))error('Identifiant de session invalide.');
  const visible=await live.read(uid,body.sessionId);
  const sample=body.liveSample,kind=sample?.kind;
  if(gpsMetricsEnabled&&['search','pose'].includes(kind)&&Number.isSafeInteger(sample.stamp)&&
     Number.isSafeInteger(sample.seen)&&Math.abs(clock()-sample.seen)<90000&&
     visible.projection?.[kind]?.segments?.some(segment=>segment.some(point=>Math.floor(point.timestamp)===sample.stamp))){
   background(Promise.resolve(admin.rpc('coaching_live_sample_v1',{p_id:body.sessionId,p_kind:kind,p_stamp:sample.stamp,p_seen:sample.seen})));
  }
  return respond(await packLive(visible,body.liveTracks));
 }
 if(body.operation==='profile')return respond({assisted_blind_version:1,driver_assist_version:1,id:uid,name:profile.display_name,profilePhoto:profile.profile_photo??null,qa:profile.qa,...capabilities,coaching_invitations_version:coachingInboxEnabled?1:0,coaching_team_version:typeof teamContactsProvider==='function'?1:0});
 // Never accept client projections. A tag can only suppress an unchanged,
 // still-authorized row. Older clients receive the original complete response.
 if(conditionalReads&&body.revisions?.format===1&&['read','list'].includes(body.operation)){
  const single=body.operation==='read';
  if(single&&!uuid(body.sessionId))error('Identifiant de session invalide.');
  const known=Object.fromEntries(Object.entries(body.revisions.known||{}).slice(0,30)
   .filter(([id,tag])=>uuid(id)&&typeof tag==='string'&&tag.length<=80));
  const rows=assertResult(await admin.rpc('coaching_conditional_read_v1',{
   p_actor:uid,p_session:single?body.sessionId:null,p_known:known
  }));
  if(!Array.isArray(rows))error('Lecture indisponible.',503);
  const revisions=rows.map(({id,tag})=>({id,tag}));
  if(single){
   if(!rows.length)error('Session inaccessible.',403);
   if(rows[0].state===null)return respond({revisions,unchanged:true});
   const projection=projectRemoteSession(rows[0].state,uid,clock());
   return respond({...await packGps({projection},body.gpsCursor),revisions});
  }
  return respond({revisions,sessions:rows.filter(r=>r.state!==null).map(r=>projectRemoteSession(r.state,uid,clock()))});
 }
 if(body.operation==='list'){const rows=assertResult(await admin.from('coaching_remote_sessions').select('id,state').contains('state',{members:[{id:uid}]}).order('updated_at',{ascending:false}).limit(30));return respond({sessions:rows.map(r=>projectRemoteSession(r.state,uid,clock()))});}
 const id=body.sessionId;if(!uuid(id))error('Identifiant de session invalide.');
 const load=async()=>assertResult(await admin.from('coaching_remote_sessions').select('state,version,owner_id').eq('id',id).maybeSingle());
 let row=await load();
 // Only shrink geometry already visible to this authenticated member.
 const respondProjection=async value=>respond(
  body.operation==='read'||(body.operation==='command'&&body.type==='gps-batch')
   ?await packGps(value,body.gpsCursor):value);
 if(body.operation==='decline-coaching-invitation')return respond(await inbox.decline(row&&{...row,id},uid,body.role));
 if(body.operation==='accept-coaching-invitation'){
  if(!uuid(body.commandId))error('Identifiant de commande invalide.');
  if(row?.state.members.some(m=>m.id===uid&&m.role===body.role))return respond({projection:projectRemoteSession(row.state,uid,clock())});
  const invite=await inbox.find(row&&{...row,id},uid,body.role),state=structuredClone(row.state);
  joinRemoteSession(state,{id:uid,name:profile.display_name},invite.role);state.qa=state.qa||profile.qa;state.version++;
  const accepted=assertResult(await admin.rpc('coaching_commit',{p_session_id:id,p_actor_id:uid,p_command_id:body.commandId,p_fingerprint:await hash(JSON.stringify({operation:body.operation,role:body.role})),p_expected:row.version,p_state:state,p_invite:invite.token_hash,p_batch:null}));
  row=await load();return respond({acknowledgedVersion:accepted,projection:projectRemoteSession(row.state,uid,clock())});
 }
 if(body.operation==='read'){if(!row)error('Session inaccessible.',403);return await respondProjection({projection:projectRemoteSession(row.state,uid,clock())});}
 if(body.operation==='invite'){if(!row||row.owner_id!==uid||!canJoinCoaching(row.state.search.phase)||row.state.members.some(m=>m.role===body.role&&body.role!=='observer')||!['traceur','driver','coach','observer'].includes(body.role)||body.role==='traceur'&&row.state.session.scenario!=='connected_traceur')error('Invitation refusée.',403);let recipientId=null;
 if(body.recipientId!==undefined){
  const pending=row.state.pendingTeam?.find(a=>a.status==='pending'&&a.recipientId===body.recipientId&&a.role===body.role);
  if(!uuid(body.recipientId)||!pending||!(await teamContacts(uid)).some(c=>c.id===body.recipientId))error('Destinataire ou affectation indisponible.',403);recipientId=body.recipientId;
  if(coachingInboxEnabled)await inbox.find({...row,id},recipientId,body.role);
 }else if(row.state.pendingTeam?.some(a=>a.status==='pending'&&a.role===body.role))error('Choisissez l’invitation du participant déjà affecté.',403);
 const token=crypto.randomUUID()+crypto.randomUUID();assertResult(await admin.from('coaching_remote_invites').insert({token_hash:await hash(token),session_id:id,role:body.role,...(recipientId?{recipient_id:recipientId,expires_at:targetedCoachingExpiresAt}:{})}));if(recipientId)background(push.notify(recipientId,{body:'Vous avez reçu une invitation Coaching.',tag:'piste-coaching'}));return respond({token,sessionId:id,role:body.role,...(recipientId?{recipientId}:{})});}
 if(!uuid(body.commandId))error('Identifiant de commande invalide.');const payload=body.payload||{},fingerprint=await hash(JSON.stringify({operation:body.operation,type:body.type,payload,token:body.token||null}));
 const notifyMessage=()=>{
  if(!pushDelivery||body.operation!=='command'||body.type!=='send-message'||payload.text?.trim()===RETURN_LATER_MESSAGE)return;
  background((async()=>{
   const claim=await admin.rpc('claim_coaching_message_push',{p_id:id,p_actor:uid,p_command:body.commandId});
   if(!claim.error)await notifyTeamMessage(push,claim.data,'coaching',id);
  })());
 };
 const notifyStage=()=>{
  if(coachingStagePush&&body.operation==='command'&&['start-pose','in-place'].includes(body.type))
   background(coachingStagePush({id,actor:uid,commandId:body.commandId,command:body.type}));
 };
 const notifyFriendLive=state=>{
  if(!liveStartPush||body.operation!=='command'||body.type!=='start-search')return;
  const conductorName=state.session.mode==='normal'&&state.session.roles?.driver===uid?profile.display_name:null;
  background(liveStartPush({kind:'coaching',id,actor:uid,commandId:body.commandId,conductorName}));
 };
 if(row){const previous=assertResult(await admin.from('coaching_remote_commands').select('actor_id,fingerprint,accepted_version').eq('session_id',id).eq('command_id',body.commandId).maybeSingle());if(previous){if(previous.actor_id!==uid||previous.fingerprint!==fingerprint)error('Identifiant de commande réutilisé.',409);notifyStage();notifyMessage();notifyFriendLive(row.state);return await respondProjection({acknowledgedVersion:previous.accepted_version,projection:projectRemoteSession(row.state,uid,clock())});}}
 if(row&&body.operation==='command'&&(!Number.isSafeInteger(body.expectedVersion)||body.expectedVersion!==row.version))error('Session mise à jour ailleurs : actualisez puis réessayez.',409);
 let state,batch=null,inviteHash=null;
 if(body.operation==='create'){if(row)error('Session déjà créée.',409);state=createRemoteSession({id,owner:{id:uid,name:profile.display_name},role:payload.role,mode:payload.mode,assistance:payload.assistance,dogName:payload.dogName,scenario:payload.scenario,traceType:payload.traceType,reference:payload.reference,now:clock(),...(payload.teamAssignments!==undefined?{teamAssignments:payload.teamAssignments,teamContacts:await teamContacts(uid)}:{})});state.qa=profile.qa;}
 else if(body.operation==='join'){if(!row||typeof body.token!=='string'||body.token.length>100)error('Invitation invalide.',403);inviteHash=await hash(body.token);const invite=assertResult(await admin.from('coaching_remote_invites').select('*').eq('session_id',id).eq('token_hash',inviteHash).maybeSingle());if(!invite||invite.consumed_by||Date.parse(invite.expires_at)<=clock())error('Invitation expirée ou déjà utilisée.',403);if(invite.recipient_id&&(invite.recipient_id!==uid||!(await teamContacts(row.owner_id)).some(c=>c.id===uid)))error('Invitation destinée à un autre compte ou autorisation retirée.',403);if(coachingInboxEnabled&&invite.recipient_id)await inbox.find({...row,id},uid,invite.role);state=structuredClone(row.state);joinRemoteSession(state,{id:uid,name:profile.display_name},invite.role);state.qa=state.qa||profile.qa;state.version++;}
 else if(body.operation==='command'){if(!row)error('Session inaccessible.',403);({state,batch}=reduceRemoteCommand(row.state,{userId:uid,type:body.type,payload,now:clock()}));}
 else error('Opération inconnue.');
 if(body.operation==='command'&&(!Number.isSafeInteger(body.expectedVersion)||body.expectedVersion!==row.version))error('Session mise à jour ailleurs : actualisez puis réessayez.',409);
 if(gpsMetricsEnabled&&body.operation==='command'&&body.type==='gps-batch'&&batch){
  const packed=compactGpsBatch(row.state,state);
  const result=assertResult(await admin.rpc('coaching_gps_append_v1',{
   p_session_id:id,p_actor_id:uid,p_command_id:body.commandId,p_fingerprint:fingerprint,
   p_expected:body.expectedVersion,p_state:packed.state,p_batch:batch,p_prefix:packed.prefix
  }));
  // A concurrent retry must project the persisted winner, never the losing copy.
  const current=result.fresh&&result.accepted===state.version?state:(await load()).state;
  return await respondProjection({acknowledgedVersion:result.accepted,projection:projectRemoteSession(current,uid,clock())});
 }
 const accepted=assertResult(await admin.rpc('coaching_commit',{p_session_id:id,p_actor_id:uid,p_command_id:body.commandId,p_fingerprint:fingerprint,p_expected:body.operation==='create'?-1:body.operation==='join'?row.version:body.expectedVersion,p_state:state,p_invite:inviteHash,p_batch:batch}));
 notifyStage();
 notifyMessage();
 notifyFriendLive(state);
 row=await load();let invitationsPending=false;if(coachingInboxEnabled&&body.operation==='create')try{await inbox.issue({...row,id});}catch{invitationsPending=true;}if(coachingInboxEnabled&&body.operation==='create')for(const member of row.state.pendingTeam||[])if(member.recipientId!==uid)background(push.notify(member.recipientId,{body:'Vous avez reçu une invitation Coaching.',tag:'piste-coaching'}));return await respondProjection({...(invitationsPending?{invitationsPending:true}:{}),acknowledgedVersion:accepted,projection:projectRemoteSession(row.state,uid,clock())});
 }catch(e){return respond({error:e.status?e.message:'Service temporairement indisponible.'},e.status||503,e.overloaded);}
 };
}

// Preserve the full state in storage. Only shorten the internal write request.
// Compare the whole prefix, including pause metadata. Segment changes fall back to full writes.
export function compactGpsBatch(previous,next){
 const state={...next},prefix={};
 for(const [kind,key,track] of [['pose','tracer','gpsPose'],['search','search','gpsSearch']]){
  const old=previous[key]?.[track]?.segments,current=next[key]?.[track]?.segments;
  if(!old?.length||current?.length!==old.length||!Array.isArray(old.at(-1))||!Array.isArray(current.at(-1)))continue;
  const last=old.at(-1).length;
  if(current.at(-1).length<last||JSON.stringify(old)!==JSON.stringify([...current.slice(0,-1),current.at(-1).slice(0,last)]))continue;
  prefix[kind]={count:old.length,last};
  state[key]={...next[key],[track]:{...next[key][track],segments:current.at(-1).slice(last)}};
 }
 return {state,prefix};
}
