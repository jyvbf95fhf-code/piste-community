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
  const additionalPublisher=uuid.test(additional||'')?additional:null;
  return {url:url.origin,key,secret,publisher:env.PISTE_VIDEO_PUBLISHER_ID,additionalPublisher};
 }catch{return null;}
}

export function isVideoPilotPublisher(config,identity){
 return uuid.test(identity||'')&&(identity===config?.publisher||identity===config?.additionalPublisher);
}

export function videoPilotAccess(config,identity,{sessionId,kind,surface='live',projection,member}={}){
 if(!config||!uuid.test(identity||'')||!uuid.test(sessionId||'')||!['camera','viewer'].includes(kind))return false;
 if(projection?.id!==sessionId||!['normal','simple_blind','full_blind'].includes(projection.mode)||projection.phase!=='SEARCH_RUNNING'||projection.liveEnded||projection.ended||projection.status==='ended')return false;
 if(kind==='camera')return isVideoPilotPublisher(config,identity)&&['driver','coach','observer'].includes(projection.role)&&projection.readOnly!==true;
 if(surface==='session')return projection.role==='traceur'&&projection.readOnly!==true;
 if(member&&member.phase!=='SEARCH_RUNNING')return false;
 if(member?.role==='driver'&&projection.mode!=='normal')return false;
 return projection.readOnly===true&&projection.role==='observer';
}

function signedToken(config,claims){
 const body=encode({alg:'HS256',typ:'JWT'})+'.'+encode(claims);
 return body+'.'+createHmac('sha256',config.secret).update(body).digest('base64url');
}
const coachingRoom=sessionId=>'piste-coaching-pilot-'+sessionId;

export function videoPilotToken(config,{identity,sessionId,kind,sessionType='coaching',generation,now=Date.now()}){
 const camera=kind==='camera';
 const timestamp=Math.floor(now/1000);
 const grants={room:sessionType==='ops'?'piste-ops-pilot-'+sessionId+'-'+generation:coachingRoom(sessionId),roomJoin:true,canPublish:camera,canSubscribe:!camera,canPublishData:false,...(camera?{canPublishSources:['camera']}:{}),hidden:!camera};
 // One publisher identity per Coaching room also covers simultaneous joins.
 const participant=camera&&sessionType==='coaching'?coachingPublisher:identity;
 return signedToken(config,{iss:config.key,sub:participant,nbf:timestamp-5,exp:timestamp+60,video:grants});
}

export const droneRoom=sessionId=>'piste-drone-test-'+sessionId;

export function droneVideoAccess(config,identity,{sessionId,kind,projection}){
 if(!config||!uuid.test(identity||'')||!uuid.test(sessionId||'')||projection?.id!==sessionId||
    projection.mode!=='normal'||projection.readOnly===true||projection.liveEnded||
    !['SEARCH_READY','SEARCH_RUNNING'].includes(projection.phase))return false;
 if(kind==='drone-setup')return projection.role==='coach'&&isVideoPilotPublisher(config,identity);
 return kind==='drone-viewer'&&['traceur','coach','observer'].includes(projection.role);
}

export function droneViewerToken(config,{identity,sessionId,now=Date.now()}){
 const timestamp=Math.floor(now/1000);
 return signedToken(config,{iss:config.key,sub:identity,nbf:timestamp-5,exp:timestamp+60,video:{
  room:droneRoom(sessionId),roomJoin:true,canPublish:false,canSubscribe:true,canPublishData:false,hidden:true}});
}

const droneIngressPending=new Map();

export async function droneIngressDetails(config,sessionId,{request=fetch,now=Date.now()}={}){
 const room=droneRoom(sessionId);
 const scope=config.url+'/'+config.key+'/'+room;
 if(droneIngressPending.has(scope))return droneIngressPending.get(scope);
 const pending=prepareDroneIngress(config,room,{request,now});
 droneIngressPending.set(scope,pending);
 try{return await pending;}
 finally{droneIngressPending.delete(scope);}
}

async function prepareDroneIngress(config,room,{request,now}){
 const timestamp=Math.floor(now/1000);
 const token=signedToken(config,{iss:config.key,nbf:timestamp-5,exp:timestamp+30,video:{ingressAdmin:true}});
 const callIngress=async(method,body)=>{
  const url=new URL('/twirp/livekit.Ingress/'+method,config.url);
  url.protocol='https:';
  const response=await request(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
   body:JSON.stringify(body),signal:AbortSignal.timeout(6000)});
  if(!response.ok)throw Error('Entrée vidéo drone indisponible.');
  return response.json();
 };
 const {items=[]}=await callIngress('ListIngress',{room_name:room});
 const existing=items.find(item=>(item.room_name??item.roomName)===room&&[0,'RTMP_INPUT'].includes(item.input_type??item.inputType??0));
 const ingress=existing??await callIngress('CreateIngress',{
  input_type:'RTMP_INPUT',name:room,room_name:room,participant_identity:'drone-dji',participant_name:'Drone DJI'
 });
 const key=ingress.stream_key??ingress.streamKey;
 const address=ingress.url;
 if(typeof key!=='string'||!key||typeof address!=='string'||!/^rtmps?:\/\//i.test(address))throw Error('Adresse DJI Fly indisponible.');
 return {room,address:address.replace(/\/+$/,'')+'/'+key};
}

export async function coachingCameraInUse(config,sessionId,{request=fetch,now=Date.now(),publishedOnly=false}={}){
 const room=coachingRoom(sessionId);
 const timestamp=Math.floor(now/1000);
 const token=signedToken(config,{iss:config.key,nbf:timestamp-5,exp:timestamp+30,video:{room,roomAdmin:true}});
 const url=new URL('/twirp/livekit.RoomService/ListParticipants',config.url);
 url.protocol='https:';
 const response=await request(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
  body:JSON.stringify({room}),signal:AbortSignal.timeout(6000)});
 if(response.status===404&&(await response.json()).code==='not_found')return false;
 if(!response.ok)throw Error('État de la caméra Coaching indisponible.');
 const {participants=[]}=await response.json();
 return participants.some(p=>(p.identity===coachingPublisher||p.permission?.canPublish===true)&&
  (!publishedOnly||p.tracks?.some(track=>!track.muted&&(track.type==='VIDEO'||track.type===1))));

}

export function validVideoPilotRequest(body){
 return uuid.test(body?.sessionId||'')&&['camera','viewer'].includes(body.kind)&&['check','join'].includes(body.action)&&
  (body.sessionType===undefined||['coaching','ops'].includes(body.sessionType))&&
  (body.surface===undefined||body.surface==='session'&&body.kind==='viewer'&&body.sessionType!=='ops');
}
