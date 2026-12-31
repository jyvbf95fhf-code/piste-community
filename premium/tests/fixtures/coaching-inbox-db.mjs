import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
import {createCoachingHandler} from '../../src/server/coaching-http.mjs';
export const gmail='eeca6271-b459-443b-8c2f-46ce20215c8a',icloud='d9abed28-7f8a-4bec-b5a6-5d89b6b16ad8',stranger='33333333-3333-4333-8333-333333333333';
// A local Postgres adapter: requests run the real handler, reducer and commit SQL.
export async function coachingInboxFixture({gpsMetricsEnabled=false,conditionalReads=false}={}){
 const db=new PGlite();await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql as $$select null::uuid$$;create schema realtime;create table realtime.messages(extension text);create function realtime.topic() returns text language sql as $$select ''::text$$;create function realtime.send(jsonb,text,text,boolean) returns void language sql as $$select$$;grant usage on schema realtime to service_role;`);
 for(const path of ['supabase/migrations/20261015054625_coaching_remote_core.sql','docs/community-friendships/01-friendships-final.proposed.sql','docs/coaching/2026-10-28-late-invitations.sql'])await db.exec(await readFile(new URL('../../'+path,import.meta.url),'utf8'));
 // Profile loading uses the optional photo column added after the initial schema.
 await db.exec('alter table coaching_remote_users add column if not exists profile_photo text');
 for(const id of [gmail,icloud,stranger]){await db.query('insert into auth.users values($1)',[id]);await db.query('insert into coaching_remote_users values($1,$2,true,true)',[id,id===gmail?'Sébastien':id===icloud?'seb.lobstein':'Autre']);}
 await db.exec('update private.community_friendship_control set enabled=true');
 async function friendship(actor,peer,action,version,enabled=null){return db.query('select community_friendship_command($1,$2,$3,$4,$5,$6)',[actor,peer,action,crypto.randomUUID(),version,enabled]);}
 await friendship(gmail,icloud,'contact-request',-1);await friendship(icloud,gmail,'accept-contact',0);await friendship(gmail,icloud,'set-contact-permission',1,true);await friendship(icloud,gmail,'set-contact-permission',2,true);
 const admin={from(table){assert.match(table,/^coaching_remote_(users|sessions|invites|commands)$/);let fields='*',where=[],args=[],action='select',values,one=false,sort='',limit='';const bind=v=>{args.push(v);return '$'+args.length;};const q={select(s='*'){fields=s;return q;},eq(k,v){where.push(`${k}=${bind(v)}`);return q;},is(k,v){assert.equal(v,null);where.push(`${k} is null`);return q;},gt(k,v){where.push(`${k}>${bind(v)}`);return q;},contains(k,v){where.push(`${k} @> ${bind(JSON.stringify(v))}::jsonb`);return q;},order(k,{ascending=true}={}){sort=` order by ${k} ${ascending?'asc':'desc'}`;return q;},limit(n){limit=' limit '+Number(n);return q;},maybeSingle(){one=true;return q;},insert(v){action='insert';values=v;return q;},upsert(v){action='upsert';values=v;return q;},update(v){action='update';values=v;return q;},async then(resolve,reject){try{let sql;if(action==='select')sql=`select ${fields} from ${table}`;else if(action==='update')sql=`update ${table} set `+Object.entries(values).map(([k,v])=>`${k}=${bind(v)}`).join(',');else sql=`insert into ${table} (${Object.keys(values)}) values (${Object.values(values).map(bind)})`+(action==='upsert'?' on conflict do nothing':'');if(where.length)sql+=' where '+where.join(' and ');sql+=sort+limit;if(action!=='select')sql+=' returning *';const r=await db.query(sql,args);resolve({data:one?r.rows[0]||null:r.rows});}catch(e){resolve({error:{code:e.code,message:e.message}});}}};return q;},async rpc(name,p){
 if(conditionalReads&&name==='coaching_conditional_read_v1'){
  return {data:(await db.query('select coaching_conditional_read_v1($1,$2,$3) result',[p.p_actor,p.p_session,p.p_known])).rows[0].result};
 }
 if(gpsMetricsEnabled&&name==='coaching_gps_append_v1'){
  const args=[p.p_session_id,p.p_actor_id,p.p_command_id,p.p_fingerprint,p.p_expected,p.p_state,p.p_batch,p.p_prefix];
  return {data:(await db.query('select coaching_gps_append_v1($1,$2,$3,$4,$5,$6,$7,$8) result',args)).rows[0].result};
 }
 assert.equal(name,'coaching_commit');try{return {data:(await db.query('select coaching_commit($1,$2,$3,$4,$5,$6,$7,$8) result',[p.p_session_id,p.p_actor_id,p.p_command_id,p.p_fingerprint,p.p_expected,p.p_state,p.p_invite,p.p_batch])).rows[0].result};}catch(e){return {error:{code:e.code,message:e.message}};}}};
 const handler=createCoachingHandler({admin,gpsMetricsEnabled,conditionalReads,coachingInboxEnabled:true,authClient:{auth:{getUser:async id=>({data:{user:{id}}})}},teamContactsProvider:async id=>(await db.query('select community_coaching_contacts($1) contacts',[id])).rows[0].contacts});
 async function call(uid,body,status=200){const r=await handler(new Request('https://qa.invalid',{method:'POST',headers:{Authorization:'Bearer '+uid},body:JSON.stringify(body)}));const value=await r.json();assert.equal(r.status,status,JSON.stringify(value));return value;}
 async function create(owner=gmail,recipient=icloud,role='traceur',mode='normal'){const sessionId=crypto.randomUUID();await call(owner,{operation:'create',sessionId,commandId:crypto.randomUUID(),payload:{role:role==='driver'?'traceur':'driver',mode,dogName:'Nox',teamAssignments:[{recipientId:recipient,role}]}});return sessionId;}
 return {db,call,create,handler,revoke:()=>friendship(gmail,icloud,'set-contact-permission',3,false)};
}
