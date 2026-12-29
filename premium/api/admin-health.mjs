import {COACHING_REMOTE as cfg} from '../src/coaching-remote-config.mjs';

const providers={Supabase:'https://status.supabase.com',Vercel:'https://www.vercel-status.com',GitHub:'https://www.githubstatus.com',LiveKit:'https://status.livekit.io'};
const timed=(url,options={},ms=4000)=>fetch(url,{...options,redirect:'error',signal:AbortSignal.timeout(ms)});
const cache=new Map();
async function cached(key,ms,work){
 const row=cache.get(key);
 if(row&&Date.now()-row.at<ms)return row.value;
 const value=Promise.resolve().then(work).catch(()=>null);
 cache.set(key,{at:Date.now(),value});return value;
}
async function provider(base){
 for(const path of ['/api/v2/status.json','/api/v2/summary.json']){
  try{const r=await timed(base+path,{},2000);
   if(!r.ok)continue;
   const code=(await r.json()).status?.indicator;
   if(['none','minor','major','critical','maintenance'].includes(code))return {code,at:Date.now()};
  }catch{}
 }
 return null;
}
async function probe(){
 const start=Date.now();
 try{const r=await timed('https://piste-community-v2-premium.vercel.app/',{method:'HEAD'},3000);return {status:r.status,ms:Date.now()-start};}catch{return null;}
}
export function summarize(rows,end){
 if(!Array.isArray(rows)||rows.length>=1000)return null;
 const counts=new Map();
 let recent=0,total=0,last=0,loop=false,internal=0,peak=0,fn='autre';
 for(const row of rows){
  const n=Number(row.n),ts=Number(row.ts)*1000;
  if(!Number.isSafeInteger(n)||n<1||!Number.isFinite(ts)||ts>end||ts<end-86400000)return null;
  total+=n;
  if(ts<end-600000)continue;
  recent+=n;
  const name=/^(ops_live_read|ops_live_commit|community_friendship_command|community_social_command|v2_history_action|coaching_commit|community_feed_command|community_feed_command_window_v2)$/.test(row.fn)?row.fn:'autre';
  if(ts>=last){last=ts;fn=name;}
  if(Number(row.internal)>0)internal+=Number(row.internal);
  if(!row.pid||name==='autre')continue;
  const minute=Math.floor(ts/60000),key=row.pid+'/'+name+'/';
  const sum=(counts.get(key+minute)||0)+n;counts.set(key+minute,sum);
  peak=Math.max(peak,sum);
  if(sum>=10&&(counts.get(key+(minute-1))>=10||counts.get(key+(minute+1))>=10))loop=true;
 }
 return {recent,total,loop,peak,internal,last,fn,at:end};
}
const sql=`SELECT toUnixTimestamp(max(timestamp)) ts, log_attributes['parsed.process_id'] pid,
 extract(msg,'(ops_live_read|ops_live_commit|community_friendship_command|community_social_command|v2_history_action|coaching_commit|community_feed_command_window_v2|community_feed_command)') fn,
 count(*) n,countIf(match(msg,'(?i)(version_conflict|Revision conflict)') AND log_attributes['parsed.sql_state_code'] IN ('40001','40P01')) internal
 FROM (SELECT timestamp, log_attributes, concat(event_message,' ',log_attributes['parsed.sql_state_code'],' ',log_attributes['parsed.context'],' ',log_attributes['parsed.query']) AS msg FROM logs WHERE source='postgres_logs') WHERE match(msg,'(?i)(version_conflict|Revision conflict|40001|40P01|PT409)')
 GROUP BY toStartOfMinute(timestamp),pid,fn LIMIT 1000`;
async function logs(){
 const token=process.env.PISTE_HEALTH_LOGS_READ;
 if(!token)return {reason:'missing'};
 const end=Math.floor(Date.now()/60000)*60000;
 const params=new URLSearchParams({sql,iso_timestamp_start:new Date(end-86400000).toISOString(),iso_timestamp_end:new Date(end).toISOString()});
 const r=await timed(`https://api.supabase.com/v1/projects/${cfg.projectRef}/analytics/endpoints/logs?${params}`,{headers:{Authorization:'Bearer '+token}},9000);
 if(!r.ok)return {reason:[401,403].includes(r.status)?'denied':'unavailable'};
 const body=await r.json();return body.error?null:summarize(body.result,end);
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store');
 const deny=n=>res.status(n).json({error:'Contrôle indisponible'});
 if(req.method!=='GET')return deny(405);
 const authorization=req.headers.authorization;
 if(!/^Bearer [^\s]+$/.test(authorization||''))return deny(401);
 const key=process.env.SUPABASE_V2_SERVICE_ROLE_KEY;
 if(!key)return deny(503);
 try{
  const start=Date.now();
  const auth=await timed(cfg.url+'/auth/v1/user',{headers:{apikey:cfg.publishableKey,Authorization:authorization}});
  if(!auth.ok)return deny(auth.status>=500?503:401);
  const user=await auth.json();
  if(!user.id||user.app_metadata?.admin_role!=='owner_admin')return deny(403);
  const authMs=Date.now()-start;
  const headers={apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'};
  const t=Date.now();
  const rpc=await timed(cfg.url+'/rest/v1/rpc/v2_admin_hub',{method:'POST',headers,body:JSON.stringify({p_actor:user.id,p_op:'live',p:{}})});
  if(!rpc.ok)return deny(rpc.status===403?403:503);
  const hub=await rpc.json(),dbMs=Date.now()-t;
  if(!hub?.sampled||!Number.isFinite(hub.errors))return deny(503);
  const [outside,home,conflicts,quotas,gps]=await Promise.all([
   cached('providers',300000,async()=>Object.fromEntries(await Promise.all(Object.entries(providers).map(async([name,base])=>[name,await provider(base)])))),
   probe(),cached('logs',60000,logs),
   cached('quotas-'+new Date().toISOString().slice(0,10),60000,async()=>{
    const r=await timed(cfg.url+'/rest/v1/v2_routing_daily_quotas?select=provider,used,quota_limit&quota_day=eq.'+new Date().toISOString().slice(0,10),{headers});
    return r.ok?dailyCredits(await r.json()):null;
   })
   ,cached('gps',60000,()=>gpsSummary(headers))
  ]);
  const limit=Number(process.env.PISTE_DB_LIMIT_MB);
  return res.json({at:Date.now(),sampled:hub.sampled,authMs,dbMs,gps,home,providers:outside,conflicts,quotas,bytes:hub.bytes,limit:limit>0?limit:500,limitDefault:!(limit>0),errors:hub.errors});
 }catch{return deny(503);}
}


// Only transfer timing and counters. No coordinates, names or account identifiers.
// The reservation RPC creates its first row on first use, at UTC day boundaries.
export function dailyCredits(rows){
 if(!Array.isArray(rows))return null;
 return [['geoapify',3000],['ors',2000]].map(([provider,quota_limit])=>{
  const row=rows.find(x=>x.provider===provider);
  return row||{provider,quota_limit,used:0};
 });
}
export function gpsMetrics(points){
 const groups=new Map();
 for(const x of points){
  const at=Date.parse(x.server_received_at),capture=Number(x.captured);
  if(!Number.isFinite(at)||!Number.isSafeInteger(capture)||capture<1||capture>at+5000)continue;
  const lag=Math.max(0,at-capture);
  const g=groups.get(x.kind)||{kind:x.kind==='pose'?'Pose':'Recherche',count:0,sum:0,max:0,errors:null,pending:null,at:0};
  g.count++;g.sum+=lag;g.max=Math.max(g.max,lag);
  const counter=n=>n!=null&&Number.isSafeInteger(Number(n))&&Number(n)>=0&&Number(n)<1000000?Number(n):null;
  if(counter(x.errors)!==null)g.errors=Math.max(g.errors||0,Number(x.errors));
  if(capture>=g.at){g.at=capture;g.lastLag=lag;g.pending=counter(x.pending)}
  groups.set(x.kind,g);
 }
 return [...groups.values()].map(({sum,...g})=>({...g,avg:Math.round(sum/g.count)}));
}
async function gpsSummary(headers){
 const read=async path=>{
  const r=await timed(cfg.url+'/rest/v1/'+path,{headers},3500);
  if(!r.ok)throw Error('GPS indisponible');
  return r.json();
 };
 const since=new Date(Date.now()-86400000).toISOString();
 const sessions=await read('coaching_remote_sessions?select=id,phase:state->search->>phase&updated_at=gte.'+since+'&order=updated_at.desc&limit=5');
 const reports=await Promise.all(sessions.map(async ({id,phase})=>{
  if(!/^[a-f0-9-]{36}$/i.test(id))return [];
  const rows=await read('coaching_remote_points?select=kind,server_received_at,captured:point->>capturedAt,pending:point->>pendingBefore,errors:point->>syncErrors&session_id=eq.'+id+'&server_received_at=gte.'+since+'&order=server_received_at.desc,sequence.desc&limit=1000');
  return gpsMetrics(rows).map(g=>({...g,active:phase===(g.kind==='Pose'?'LAYING':'SEARCH_RUNNING'),ref:id.slice(0,8).toUpperCase()}));
 }));
 return reports.flat().sort((a,b)=>b.at-a.at);
}
