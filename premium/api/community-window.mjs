import {createCommunityFeedService} from '../src/server/community-feed-service.mjs';
import {createHash} from 'node:crypto';
import {COACHING_REMOTE as config} from '../src/coaching-remote-config.mjs';

export const revision=value=>createHash('sha256').update(JSON.stringify(value)).digest('base64url').slice(0,22);
function lines(groups,points){
 const total=groups.reduce((n,a)=>n+a.length,0);
 const step=Math.max(1,Math.ceil(total/points));
 return groups.map(line=>line.filter((_,i)=>i===0||i===line.length-1||i%step===0).map(({x,y})=>({x,y})));
}
export function preview(map){
 if(map?.coordinateSpace!=='wgs84')return map;
 const small={coordinateSpace:map.coordinateSpace,segments:lines(map.segments||[],120)};
 if(map.departures?.length)small.departures=map.departures;
 if(map.poseSegments)small.poseSegments=lines(map.poseSegments,90);
 // Preserve polygon topology. Show all the polygons on the enlarged map.
 if(map.corridor?.polygons?.length){
  const polygons=map.corridor.polygons;
  const step=Math.max(1,Math.ceil(polygons.reduce((n,a)=>n+a.length,0)/300));
  small.corridor={polygons:polygons.filter((_,i)=>i%step===0).map(a=>a.map(({x,y})=>({x,y})))};
 }
 return small;
}
function group(p){
 const a=p.attachment;
 return a?.type==='session'&&a.sourceId?.startsWith('coaching:')&&p.visibility!=='private'
  ?JSON.stringify([a.sourceId,p.visibility]):p.id;
}
export function project(data,window){
 const limit=Math.max(5,Math.min(100,Number.isInteger(window.limit)?window.limit:5));
 const ids=new Set(),order=[],posts=[];
 let more=data.more===true;
 const maps=new Map(Array.isArray(window.maps)?window.maps.slice(0,100):[]);
 const known=new Map(Array.isArray(window.known)?window.known.slice(0,100):[]);
 for(const p of data.posts){
  const key=group(p);
  if(!ids.has(key)&&ids.size>=limit){more=true;continue;}
  ids.add(key);order.push(p.id);
  const fields=p.attachment?.fields;
  const small=fields?.map?.coordinateSpace==='wgs84'
    ?{...p,attachment:{...p.attachment,fields:{...fields,map:preview(fields.map)}}}:p;
  const rev=revision(p);
  if(known.get(p.id)===rev)continue;
  const patch={...small,previewRev:rev};
  if(small.attachment?.fields?.map?.coordinateSpace==='wgs84'){
   patch.mapRev=revision(fields.map);
   if(maps.get(p.id)===patch.mapRev){
    delete patch.attachment.fields.map;
    patch.reuseMap=true;
   }
  }
  posts.push(patch);
 }
 const profileRev=revision(data.profiles);
 return {version:1,ownerId:data.ownerId,createdPostId:data.createdPostId,profiles:profileRev===window.profileRev?undefined:data.profiles,profileRev,posts,order,more,limit};
}
// Opt in only after the versioned RPC is installed. No client-supplied actor.
async function serveWindow(authorization,window,res,fail,command=null,ackOnly=false){
 const key=process.env.SUPABASE_V2_SERVICE_ROLE_KEY;
 if(!key)return fail(503);
 const signal=AbortSignal.timeout(18000);
 const user=await fetch(config.url+'/auth/v1/user',{signal,headers:{Authorization:authorization,apikey:config.publishableKey}});
 if(!user.ok)return fail(user.status===401||user.status===403?401:503);
 const {id}=await user.json();
 if(!id)return fail(401);
 const limit=Math.max(5,Math.min(100,Number.isInteger(window.limit)?window.limit:5));
 if(command){
  // Reuse the Edge validator and pass only its normalized body to the RPC.
  const feed=createCommunityFeedService({async rpc(name,args){
   if(name!=='community_feed_command')throw Error('Unsupported command');
   const result=await fetch(config.url+'/rest/v1/rpc/community_feed_command_window_v2',{
    method:'POST',signal,headers:{Authorization:'Bearer '+key,apikey:key,'Content-Type':'application/json'},
    body:JSON.stringify({p_actor:id,p_body:args.p_body,p_limit:ackOnly?0:limit})
   });
   const data=await result.json();
   if(!result.ok)return {error:data||{code:'unavailable'}};
   if(data?.ownerId!==id)throw Error('Invalid receipt');
   return {data};
  }});
  try{
   const data=await feed.command(id,command);
   return res.json(ackOnly?{createdPostId:data.createdPostId}:project(data,window));
  }catch(error){
   if([400,403,409,429].includes(error.status))return fail(error.status,error.message);
   return fail(503);
  }
 }
 const out=await fetch(config.url+'/rest/v1/rpc/community_feed_window_v1',{
  method:'POST',signal,headers:{Authorization:'Bearer '+key,apikey:key,'Content-Type':'application/json'},
  body:JSON.stringify({p_actor:id,p_limit:limit})
 });
 const value=await out.json();
 if(!out.ok||value.ownerId!==id)return fail(value.code==='42501'?403:503);
 return res.json(project(value,window));
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store');
 const fail=(status,error='Communauté momentanément indisponible.')=>res.status(status).json({error});
 if(req.method!=='POST')return fail(405);
 const authorization=req.headers.authorization;
 if(!/^Bearer [^\s]+$/.test(authorization||''))return fail(401);
 const {window,ackOnly,...body}=req.body||{};
 if(!['community-feed-snapshot','community-feed-command'].includes(body.operation))return fail(400);
 if(!window&&!ackOnly)return fail(400);
 try{
  if(process.env.PISTE_FEED_WINDOW_SQL==='1'&&body.operation==='community-feed-snapshot'&&window&&!body.postId)
   return await serveWindow(authorization,window,res,fail);
  if(process.env.PISTE_FEED_COMMAND_V2==='1'&&body.operation==='community-feed-command'&&body.action!=='refresh-session-map')
   return await serveWindow(authorization,window||{},res,fail,body,ackOnly===true);
  // Only the existing authenticated service determines the visible rows.
  const response=await fetch(config.endpoint,{method:'POST',headers:{Authorization:authorization,apikey:config.publishableKey,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(19000)});
  const data=await response.json();
  if(!response.ok)return fail(response.status,data.error);
  if(ackOnly)return res.json({createdPostId:data.createdPostId,updated:data.updated});
  return res.json(project(data,window));
 }catch{return fail(503);}
}
