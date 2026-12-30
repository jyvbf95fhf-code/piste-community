import {makeRepository} from './coaching-guest-demo.mjs';
import {COACHING_REMOTE} from '../src/coaching-remote-config.mjs';
import {coachingCameraInUse,removeInvalidGuestViewers,isVideoPilotPublisher,validVideoPilotRequest,videoPilotAccess,videoPilotConfig,videoPilotToken} from '../src/server/coaching-video-pilot.mjs';

export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).json({error:'Méthode invalide.'});
 const body=req.body;
 const pilot=videoPilotConfig(process.env,body?.sessionType);
 if(!pilot)return res.status(503).json({error:'Vidéo de test non configurée.'});
 const token=/^Bearer (.+)$/i.exec(req.headers.authorization||'')?.[1];
 if(!token)return res.status(401).json({error:'Connexion requise.'});
 if(!validVideoPilotRequest(body))return res.status(400).json({error:'Demande vidéo invalide.'});
 const headers={apikey:COACHING_REMOTE.publishableKey,Authorization:'Bearer '+token,'Content-Type':'application/json'};
 try{
  const identity=await fetch(COACHING_REMOTE.url+'/auth/v1/user',{headers,signal:AbortSignal.timeout(6000)});
  if(!identity.ok)return res.status(identity.status>=500||identity.status===429?503:401).json({error:'Compte non vérifié.'});
  const {id}=await identity.json();
  const opsViewer=body.sessionType==='ops'&&body.kind==='viewer';
  if(opsViewer||(!isVideoPilotPublisher(pilot,id)&&(body.kind==='camera'||body.surface==='session'))){
   const secret=process.env.SUPABASE_V2_SERVICE_ROLE_KEY;
   const lookup=opsViewer&&secret?{apikey:secret,Authorization:'Bearer '+secret,'Content-Type':'application/json'}:headers;
   // Only the OPS viewer check needs the publisher list. Other callers can read only their own grant.
   try{
    const response=await fetch(COACHING_REMOTE.url+'/rest/v1/rpc/v2_video_publishers',{method:'POST',headers:lookup,body:'{}',signal:AbortSignal.timeout(3500)});
    if(!response.ok&&body.kind==='camera')return res.status(response.status===403?403:503).json({error:'Vérification caméra indisponible.'});
    const ids=response.ok?await response.json():null;
    if(Array.isArray(ids))for(const uid of ids){
     if(typeof uid==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(uid)&&(opsViewer||uid===id)&&!pilot.publishers.includes(uid))pilot.publishers.push(uid);
    }
   }catch{if(body.kind==='camera')return res.status(503).json({error:'Vérification caméra indisponible.'});}
  }
  if(body.kind==='camera'&&!isVideoPilotPublisher(pilot,id))return res.status(403).json({error:'Diffusion vidéo non autorisée.',code:'publisher-unavailable'});
  const compact=body.sessionType!=='ops'&&process.env.PISTE_VIDEO_CONTEXT==='1';
  const premium=await fetch(COACHING_REMOTE.endpoint,{method:'POST',headers,
   body:JSON.stringify(compact?{operation:'video-context',sessionId:body.sessionId,live:body.kind==='viewer'&&body.surface!=='session'}:{operation:'authorize-feature',feature:'premium'}),signal:AbortSignal.timeout(6000)});
  if(premium.status===403)return res.status(403).json({error:'Un accès Premium actif est nécessaire pour la vidéo en direct.'});
  const context=premium.ok?await premium.json():null;
  if(context?.authorized!==true||(compact&&context.uid!==id))return res.status(503).json({error:'Vérification Premium indisponible.'});
  const validateConnectedCamera=async(sessionType,generation)=>{
   if(body.kind!=='camera'||body.action!=='check'||body.connected!==true)return;
   const secret=process.env.SUPABASE_V2_SERVICE_ROLE_KEY;
   if(!secret)return;
   const row=await makeRepository(secret).activeVideoLink(sessionType,body.sessionId);
   const activeHash=row&&Date.parse(row.expires_at)>Date.now()&&
    (sessionType!=='ops'||row.generation===generation)?row.token_hash:null;
   await removeInvalidGuestViewers(pilot,{sessionId:body.sessionId,sessionType,generation,activeHash});
  };
  if(body.sessionType==='ops'){
   const requestOps=async operation=>{
    const response=await fetch(COACHING_REMOTE.url+'/functions/v1/ops-live',{method:'POST',headers,
     body:JSON.stringify({operation,id:body.sessionId}),signal:AbortSignal.timeout(8000)});
    if(!response.ok)throw Object.assign(Error('OPS Live'),{opsStatus:response.status,operation});
    return (await response.json()).result;
   };
   const head=await requestOps('head');
   const active=head?.id===body.sessionId&&head.closed===false&&head.missionFinished!==true&&
    ['En cours','Pause'].includes(head.metadata?.state)&&Number.isSafeInteger(head.generation);
   if(!active)return res.status(409).json({error:'Le Live OPS doit être actif sur cette mission.'});
   // OPS returns ownership relative to the authenticated caller, never the owner's ID.
   const permitted=active&&(body.kind==='camera'
    ?(await requestOps('list'))?.some(row=>row.id===head.id&&row.isOwner===true&&row.generation===head.generation&&!row.closed)
    :await isPilotOpsPublication(head,pilot,id));
   if(!permitted)return res.status(403).json({error:'Droits du propriétaire de la mission OPS non confirmés.'});
   await validateConnectedCamera('ops',head.generation);
   if(body.action==='check'&&body.kind==='viewer'){
    const broadcasting=await coachingCameraInUse(pilot,body.sessionId,{publishedOnly:true,sessionType:'ops',generation:head.generation}).catch(()=>false);
    return res.json({available:true,broadcasting});
   }
   return res.json(body.action==='check'?{available:true}:{url:pilot.url,token:videoPilotToken(pilot,{...body,identity:id,generation:head.generation})});
  }
  let member,projection;
  if(compact){
   ({member,projection}=context);
  }else{
  const readCoaching=operation=>fetch(COACHING_REMOTE.endpoint,{method:'POST',headers,
   body:JSON.stringify({operation,sessionId:body.sessionId}),signal:AbortSignal.timeout(8000)});
  const session=await readCoaching('read');
  if(!session.ok&&session.status!==403)return res.status(503).json({error:'Accès vidéo indisponible.'});
  member=session.ok?(await session.json()).projection:null;
  projection=member;
  if(body.kind==='viewer'&&body.surface!=='session'){
   const live=await readCoaching('community-live-read');
   if(!live.ok)return res.status(live.status>=500?503:403).json({error:'Accès vidéo indisponible.'});
   ({projection}=await live.json());
  }
  }
  if(!videoPilotAccess(pilot,id,{...body,projection,member}))return res.status(403).json({error:'Vidéo non autorisée pour cette séance.'});
  await validateConnectedCamera('coaching');
  if(body.kind==='camera'&&body.action==='join'&&await coachingCameraInUse(pilot,body.sessionId)){
   return res.status(409).json({error:'Une caméra diffuse déjà dans cette séance.'});
  }
  if(body.action==='check'&&body.kind==='viewer'){
   const broadcasting=await coachingCameraInUse(pilot,body.sessionId,{publishedOnly:true}).catch(()=>false);
   return res.json({available:true,broadcasting,...(body.surface==='session'&&['coach','observer'].includes(member?.role)?{canPublish:isVideoPilotPublisher(pilot,id)}:{})});
  }
  return res.json(body.action==='check'?{available:true}:{url:pilot.url,token:videoPilotToken(pilot,{...body,identity:id})});
 }catch(error){
  if(error?.opsStatus)return res.status(503).json({error:'Vérification Live OPS indisponible ('+error.operation+' · HTTP '+error.opsStatus+').'});
  return res.status(503).json({error:'Service vidéo indisponible.'});
 }
}

async function isPilotOpsPublication(head,pilot,viewer){
 const secret=process.env.SUPABASE_V2_SERVICE_ROLE_KEY;
 const owners=pilot.publishers.filter(id=>id!==viewer);
 if(!secret||!owners.length)return false;
 const url=new URL('/rest/v1/ops_live_publications',COACHING_REMOTE.url);
 url.search=new URLSearchParams({select:'id',id:'eq.'+head.id,owner_id:'in.('+owners.join(',')+')',
  generation:'eq.'+head.generation,sharing:'eq.true',closed_at:'is.null',limit:'1'});
 const response=await fetch(url,{headers:{apikey:secret,Authorization:'Bearer '+secret},signal:AbortSignal.timeout(6000)});
 return response.ok&&(await response.json()).length===1;
}
