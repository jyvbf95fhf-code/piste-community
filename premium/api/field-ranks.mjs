import {createHash} from 'node:crypto';
import {COACHING_REMOTE as config} from '../src/coaching-remote-config.mjs';
import {projectVerifiedCapabilities} from '../src/server/account-capabilities.mjs';
import {fieldRank} from '../src/field-ranks.mjs';

const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
function distinction(id){
 const hash=createHash('sha256').update(id).digest('hex');
 if(hash==='9034e4c4a4d8e03140e5ef2765dde5f3e8e349e62160124f20956567f6f42b6f')return 'creator';
 if(process.env.VERCEL_ENV!=='preview')return;
 if(hash==='2dba83cd46be10c60c7aa6cb5db41beb629edd20f1d62792a1bc86ee26a63028')return 'master-test';
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store');
 const deny=status=>res.status(status).json({error:'Profils indisponibles'});
 if(req.method!=='POST')return deny(405);
 const authorization=req.headers.authorization;
 if(!/^Bearer [^\s]+$/.test(authorization||''))return deny(401);
 const key=process.env.SUPABASE_V2_SERVICE_ROLE_KEY;
 if(!key)return deny(503);
 try{
  const signal=AbortSignal.timeout(10000);
  const auth=await fetch(config.url+'/auth/v1/user',{signal,headers:{apikey:config.publishableKey,Authorization:authorization}});
  if(!auth.ok)return deny(401);
  const user=await auth.json(),me=user.id;
  if(!uuid(me))return deny(401);
  const query=async(path,params={},body)=>{
   const url=new URL(path,config.url);
   url.search=new URLSearchParams(params);
   const r=await fetch(url,{signal,headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},method:body?'POST':'GET',body:body?JSON.stringify(body):undefined});
   if(!r.ok)throw Error('Indisponible');
   return r.json();
  };
  const links=await query('/rest/v1/community_friendships',{select:'user_low,user_high',status:'eq.accepted',or:'(user_low.eq.'+me+',user_high.eq.'+me+')'});
  const allowed=new Set([me,...links.map(f=>f.user_low===me?f.user_high:f.user_low)]);
  const offset=Number(req.body?.offset||0);
  if(!Number.isSafeInteger(offset)||offset<0)return deny(400);
  const known=new Map((Array.isArray(req.body?.knownPhotos)?req.body.knownPhotos:[]).filter(pair=>Array.isArray(pair)&&pair.length===2&&uuid(pair[0])&&typeof pair[1]==='string').slice(0,1024));
  const ids=[...allowed].filter(uuid).sort().slice(offset,offset+16);
  if(!ids.length)return res.json({items:[]});
  const list='in.('+ids.join(',')+')';
  const profiles=await query('/rest/v1/coaching_remote_users',{select:'id,display_name,enabled,profile_photo',enabled:'eq.true',id:'in.('+[...new Set([me,...ids])].join(',')+')'});
  if(!profiles.some(p=>p.id===me))return deny(403);
  const totals=new Map(ids.map(id=>[id,new Set()]));
  async function count(table,filters,kind){
   for(let start=0;;start+=500){
    const rows=await query('/rest/v1/'+table,{...filters,order:'id.asc',limit:500,offset:start});
    for(const row of rows)if(row.driver===row.actor)totals.get(row.driver)?.add(kind+row.id);
    if(rows.length<500)return;
   }
  }
  await Promise.all([
   count('coaching_remote_sessions',{select:'id,driver:state->session->roles->>driver,actor:state->search->gpsSearch->>actorId','state->session->roles->>driver':list,'state->search->>phase':'in.(DEBRIEF,ARCHIVED)','state->search->gpsSearch->>phase':'eq.finished','state->search->gpsSearch->>provenance':'eq.device-geolocation','state->search->gpsSearch->segments->0->0':'not.is.null'},'c'),
   count('v2_personal_records',{select:'id,driver:owner_id,actor:payload->>gpsOwnerId',owner_id:list,kind:'eq.ops',deleted_at:'is.null','payload->>status':'in.(Terminée,Archivée)','payload->>completedAt':'not.is.null','payload->gpsTrack->>phase':'eq.finished','payload->gpsTrack->>provenance':'eq.device-geolocation','payload->gpsTrack->segments->0->0':'not.is.null'},'o')
  ]);
  const items=[];
  const queue=profiles.filter(p=>totals.has(p.id));
  async function fill(){
   while(queue.length){
    const p=queue.pop(),id=p.id,count=totals.get(id).size,badge=distinction(id);
    let premium=false;
    if(count<50&&badge!=='master-test'){
     const u=id===me?user:await query('/auth/v1/admin/users/'+id);
     premium=projectVerifiedCapabilities(u,p).permissions.premium;
     if(!premium){
      const code=await query('/rest/v1/rpc/v2_premium_code_entitlement',{}, {p_actor:id});
      premium=projectVerifiedCapabilities(u,p,Date.now(),code).permissions.premium;
     }
    }
    const rank=badge==='master-test'?5:fieldRank(count,premium);
    const photoRev=p.profile_photo?createHash('sha256').update(p.profile_photo).digest('base64url').slice(0,22):null;
    const photo=photoRev&&known.get(id)===photoRev?undefined:p.profile_photo;
    items.push({id,creator:badge==='creator',name:p.display_name,photo,photoRev,rank,premium:rank===2&&premium,...(id===me?{count,preview:badge==='master-test'}:{})});
   }
  }
  await Promise.all([fill(),fill(),fill(),fill()]);
  return res.json({items,more:offset+16<allowed.size});
 }catch{return deny(503);}
}
