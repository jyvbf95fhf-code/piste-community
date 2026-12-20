import {createHmac} from 'node:crypto';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
const coachingPublisher='piste-coaching-camera';

export function videoPilotConfig(env,sessionType='coaching'){
 const key=env.LIVEKIT_API_KEY?.trim(),secret=env.LIVEKIT_API_SECRET?.trim();
 if(!['preview','production'].includes(env.VERCEL_ENV)||!['ops','coaching'].includes(sessionType)||env.PISTE_VIDEO_PILOT!=='1'||!key||!secret)return null;
 if(!uuid.test(env.PISTE_VIDEO_PUBLISHER_ID||''))return null;
 try{
  const url=new URL(env.LIVEKIT_URL);
  if(url.protocol!=='wss:'||!url.hostname.endsWith('.livekit.cloud')||url.username||url.password||url.search||url.hash||url.pathname!=='/')return null;
  const additional=(sessionType==='ops'?env.PISTE_OPS_VIDEO_ADDITIONAL_PUBLISHER_ID:env.PISTE_COACHING_VIDEO_ADDITIONAL_PUBLISHER_ID)?.trim();
  const publisher=env.PISTE_VIDEO_PUBLISHER_ID;
  const publishers=[...new Set([publisher,additional,env.PISTE_VIDEO_ADDITIONAL_PUBLISHER_ID?.trim()].filter(id=>uuid.test(id||'')))];
  return {url:url.origin,key,secret,publisher,publishers};
 }catch{return null;}
}

export function isVideoPilotPublisher(config,identity){
 return uuid.test(identity||'')&&config?.publishers?.includes(identity)===true;
}

export function videoPilotAccess(config,identity,{sessionId,kind,surface='live',projection,member}={}){
 if(!config||!uuid.test(identity||'')||!uuid.test(sessionId||'')||!['camera','viewer'].includes(kind))return false;
 if(projection?.id!==sessionId||!['normal','simple_blind','full_blind'].includes(projection.mode)||projection.phase!=='SEARCH_RUNNING'||projection.liveEnded||projection.ended||projection.status==='ended')return false;
 if(kind==='camera')return isVideoPilotPublisher(config,identity)&&['driver','coach','observer'].includes(projection.role)&&projection.readOnly!==true;
 if(surface==='session')return ['traceur','coach','observer'].includes(projection.role)&&projection.readOnly!==true;
 if(member&&member.phase!=='SEARCH_RUNNING')return false;
 if(member?.role==='driver'&&projection.mode!=='normal')return false;
 return projection.readOnly===true&&projection.role==='observer';
}

function signedToken(config,claims){
 const body=encode({alg:'HS256',typ:'JWT'})+'.'+encode(claims);
 return body+'.'+createHmac('sha256',config.secret).update(body).digest('base64url');
}
const videoRoom=(sessionId,sessionType,generation)=>sessionType==='ops'?'piste-ops-pilot-'+sessionId+'-'+generation:'piste-coaching-pilot-'+sessionId;

export function videoPilotToken(config,{identity,sessionId,kind,sessionType='coaching',generation,now=Date.now(),expiresAt=Infinity}){
 const camera=kind==='camera';
 const timestamp=Math.floor(now/1000);
 const grants={room:videoRoom(sessionId,sessionType,generation),roomJoin:true,canPublish:camera,canSubscribe:!camera,canPublishData:false,...(camera?{canPublishSources:['camera']}:{}),hidden:!camera};
 // One publisher identity per Coaching room also covers simultaneous joins.
 const participant=camera&&sessionType==='coaching'?coachingPublisher:identity;
 return signedToken(config,{iss:config.key,sub:participant,nbf:timestamp-5,exp:Math.min(timestamp+60,Math.floor(expiresAt/1000)),video:grants});
}

async function roomService(config,room,operation,body,{request=fetch,now=Date.now()}={}){
 const timestamp=Math.floor(now/1000);
 const token=signedToken(config,{iss:config.key,nbf:timestamp-5,exp:timestamp+30,video:{room,roomAdmin:true}});
 const url=new URL('/twirp/livekit.RoomService/'+operation,config.url);
 url.protocol='https:';
 const response=await request(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
  body:JSON.stringify({room,...body}),signal:AbortSignal.timeout(6000)});
 if(response.status===404&&(await response.json()).code==='not_found')return null;
 if(!response.ok)throw Error('État de la caméra indisponible.');
 return response.json();
}

export async function coachingCameraInUse(config,sessionId,{request=fetch,now=Date.now(),publishedOnly=false,sessionType='coaching',generation}={}){
 const result=await roomService(config,videoRoom(sessionId,sessionType,generation),'ListParticipants',{},{request,now});
 return (result?.participants||[]).some(p=>(p.identity===coachingPublisher||p.permission?.canPublish===true)&&
  (!publishedOnly||p.tracks?.some(track=>!track.muted&&(track.type==='VIDEO'||track.type===1))));
}

export async function removeInvalidGuestViewers(config,{sessionId,sessionType,generation,activeHash,request=fetch,now=Date.now()}){
 const room=videoRoom(sessionId,sessionType,generation);
 const result=await roomService(config,room,'ListParticipants',{},{request,now});
 const expired=(result?.participants||[]).filter(p=>p.identity?.startsWith('guest-')&&
  (!activeHash||!p.identity.startsWith('guest-'+activeHash+'-')));
 await Promise.all(expired.map(({identity})=>roomService(config,room,'RemoveParticipant',{identity,revoke_token_ts:Math.floor(now/1000)},{request,now})));
}

export function validVideoPilotRequest(body){
 return uuid.test(body?.sessionId||'')&&['camera','viewer'].includes(body.kind)&&['check','join'].includes(body.action)&&
  (body.sessionType===undefined||['coaching','ops'].includes(body.sessionType))&&
  (body.surface===undefined||body.surface==='session'&&body.kind==='viewer'&&body.sessionType!=='ops');
}
