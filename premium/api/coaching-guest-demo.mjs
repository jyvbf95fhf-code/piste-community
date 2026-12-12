import {encodeGuestFrame} from '../src/guest-gps-wire.mjs';
import {randomUUID} from 'node:crypto';
import {videoPilotConfig,videoPilotToken} from '../src/server/coaching-video-pilot.mjs';
import {COACHING_REMOTE} from '../src/coaching-remote-config.mjs';
import {OPS_GUEST_DEMO_OWNER_ID} from '../src/ops-guest-demo-access.mjs';
import {createCoachingGuestDemo} from '../src/server/coaching-guest-demo.mjs';

const links='coaching_guest_demo_links';
const sessions='coaching_remote_sessions';
const equal=value=>value===null?'is.null':'eq.'+value;

export function makeRepository(secret){
 const headers={apikey:secret,Authorization:'Bearer '+secret,'Content-Type':'application/json'};
 async function request(table,query,patch){
  const url=new URL('/rest/v1/'+table,COACHING_REMOTE.url);
  url.search=new URLSearchParams(query);
  const response=await fetch(url,{headers:{...headers,...(patch?{Prefer:'return=representation'}:{})},
   method:patch?'PATCH':'GET',body:patch?JSON.stringify(patch):undefined,signal:AbortSignal.timeout(6000)});
  if(!response.ok)throw Error('Stockage de la démo indisponible.');
  return (await response.json())[0]??null;
 }
 return {
  activeVideoLink:(sessionType,id)=>request(sessionType==='ops'?'ops_guest_demo_links':links,{
   session_id:equal(id),revoked_at:'is.null',expires_at:'gt.'+new Date().toISOString(),
   select:sessionType==='ops'?'token_hash,generation,expires_at':'token_hash,expires_at',limit:'1'
  }),
  opsLinkByToken:hash=>request('ops_guest_demo_links',{token_hash:equal(hash),limit:'1'}),
  opsLinkForOwner:owner=>request('ops_guest_demo_links',{owner_id:equal(owner),limit:'1'}),
  updateOpsLink:(row,patch)=>request('ops_guest_demo_links',{owner_id:equal(row.owner_id),token_hash:equal(row.token_hash),revoked_at:equal(row.revoked_at)},patch),
  async createOpsLink(owner,values){
   const url=new URL('/rest/v1/ops_guest_demo_links?on_conflict=owner_id',COACHING_REMOTE.url);
   const response=await fetch(url,{headers:{...headers,Prefer:'resolution=ignore-duplicates,return=representation'},
    method:'POST',body:JSON.stringify({owner_id:owner,...values}),signal:AbortSignal.timeout(6000)});
   if(!response.ok)throw Error('Stockage de la démo OPS indisponible.');
   return (await response.json())[0]??null;
  },
  async opsFrame(id,owner,generation=null){
   const url=new URL('/rest/v1/rpc/ops_guest_demo_frame',COACHING_REMOTE.url);
   const response=await fetch(url,{headers,method:'POST',body:JSON.stringify({p_id:id,p_owner:owner,p_generation:generation}),
    signal:AbortSignal.timeout(6000)});
   if(!response.ok)throw Error('Live OPS indisponible.');
   return response.json();
  },
  byToken:token=>request(links,{token_hash:equal(token),select:'owner_id,token_hash,session_id,bound_at,expires_at,revoked_at',limit:'1'}),
  forOwner:id=>request(links,{owner_id:equal(id),select:'owner_id,token_hash,session_id,bound_at,expires_at,revoked_at',limit:'1'}),
  async ensureOwner(id){
   const url=new URL('/rest/v1/'+links,COACHING_REMOTE.url);
   url.searchParams.set('on_conflict','owner_id');
   const response=await fetch(url,{headers:{...headers,Prefer:'resolution=ignore-duplicates,return=minimal'},
    method:'POST',body:JSON.stringify({owner_id:id}),signal:AbortSignal.timeout(6000)});
   if(!response.ok)throw Error('Stockage de la démo indisponible.');
  },
  session:(id,owner)=>id?request(sessions,{id:equal(id),...(owner===OPS_GUEST_DEMO_OWNER_ID
   ?{state:'cs.'+JSON.stringify({members:[{id:owner}]})}:{owner_id:equal(owner)}),select:'owner_id,state',limit:'1'}):null,
  update:(row,patch)=>request(links,{owner_id:equal(row.owner_id),token_hash:equal(row.token_hash),bound_at:equal(row.bound_at),revoked_at:equal(row.revoked_at)},patch)
 };
}

async function getIdentity(authorization){
 if(typeof authorization!=='string'||!/^Bearer [A-Za-z0-9._-]+$/i.test(authorization))return null;
 const response=await fetch(COACHING_REMOTE.url+'/auth/v1/user',{headers:{apikey:COACHING_REMOTE.publishableKey,Authorization:authorization},signal:AbortSignal.timeout(6000)});
 if(!response.ok)return null;
 return response.json();
}

export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 const secret=process.env.SUPABASE_V2_SERVICE_ROLE_KEY;
 if(!['preview','production'].includes(process.env.VERCEL_ENV)||!secret)return res.status(404).json({error:'Démo indisponible.'});
 if(req.method!=='POST')return res.status(405).json({error:'Méthode invalide.'});
 try{
  const handle=createCoachingGuestDemo({repository:makeRepository(secret),getIdentity,authorizeVideo:async({row,sessionType,generation,join,now})=>{
   const pilot=videoPilotConfig(process.env,sessionType);
   if(!pilot)return null;
   if(!join)return {available:true};
   return {url:pilot.url,token:videoPilotToken(pilot,{identity:'guest-'+row.token_hash+'-'+randomUUID(),sessionId:row.session_id,
    kind:'viewer',sessionType,generation,now,expiresAt:Date.parse(row.expires_at)})};
  }});
  const result=await handle(req.body,req.headers.authorization);
  return res.status(result.status).json(encodeGuestFrame(req.body,result.body));
 }catch{
  return res.status(503).json({error:'Connexion à la démo momentanément indisponible.'});
 }
}
