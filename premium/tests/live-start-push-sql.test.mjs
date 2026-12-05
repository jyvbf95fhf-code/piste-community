import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

test('Live start Push claims one alert and only returns eligible subscribed observers',async()=>{
 const db=new PGlite();
 const [owner,allowed,revoked,unsubscribed,free,coaching,ops,quietOps,startCoach,startOps,startQuiet]=
  Array.from({length:11},(_,i)=>'12345678-1000-4000-8000-'+String(i+1).padStart(12,'0'));
 const rpc=async(name,args)=>(await db.query(
  `select public.${name}(${Object.keys(args).map((key,i)=>key+'=>$'+(i+1)).join(',')}) v`,Object.values(args)
 )).rows[0].v;
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
   create schema auth;create table auth.users(id uuid primary key,raw_app_meta_data jsonb default '{}');
   create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
   create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   create schema realtime;create table realtime.messages(extension text);
   create function realtime.topic() returns text language sql as $$select ''::text$$;
   create function realtime.send(jsonb,text,text,boolean) returns void language sql as $$select$$;
   grant usage on schema realtime to service_role;`);
  for(const path of [
   'supabase/migrations/20261015054625_coaching_remote_core.sql','docs/community-friendships/01-friendships-final.proposed.sql',
   'supabase/migrations/20261016081506_ops_live_v2.sql','docs/social-live/2026-10-28-social-live.sql','tests/helpers/live-premium-baseline.sql',
   'docs/live-premium/enforce-premium.proposed.sql','docs/pilot/web-push.sql','supabase/migrations/20261203080000_live_start_push.sql'
  ]){
   if(path.startsWith('docs/live-premium/'))await db.exec("create function public.v2_premium_code_entitlement(p_actor uuid) returns jsonb language sql as $$select null::jsonb$$;");
   await db.exec(await readFile(new URL('../'+path,import.meta.url),'utf8'));
  }
  const grant={entitlement:'premium',source:'premium',granted_at:new Date(Date.now()-60000).toISOString(),expires_at:new Date(Date.now()+3600000).toISOString()};
  for(const id of [owner,allowed,revoked,unsubscribed,free]){
   await db.query('insert into auth.users(id,raw_app_meta_data) values($1,$2)',[id,id===free?{}:{premium_entitlement:grant}]);
   await db.query("insert into coaching_remote_users values($1,'QA',false,true)",[id]);
   if(id!==unsubscribed)await db.query("insert into v2_push_subscriptions(owner_id,endpoint,subscription) values($1,'synthetic','{}')",[id]);
   if(id!==owner){
    await db.query("insert into community_friendships(user_low,user_high,requested_by,status,resolved_at,accepted_at) values($1,$2,$1,'accepted',now(),now())",[owner,id]);
    await db.query("insert into community_social_edges(owner_id,peer_id,live_enabled) values($1,$2,$3) on conflict(owner_id,peer_id) do update set live_enabled=excluded.live_enabled",[owner,id,id!==revoked]);
    if(id!==free)await rpc('ops_live_habitual',{p_actor:owner,p_owner:owner,p_user:id,p_enabled:true});
   }
  }
  await db.exec('update private.community_friendship_control set enabled=true');
  await db.query('insert into coaching_remote_sessions(id,owner_id,state) values($1,$2,$3)',[
   coaching,owner,{search:{phase:'LAYING'},session:{mode:'full_blind'}}
  ]);
  await db.query("insert into coaching_remote_commands values($1,$2,$3,'synthetic',1)",[coaching,startCoach,owner]);
  const publish=(id,cmd,notifyObservers)=>rpc('ops_live_commit',{
   p_id:id,p_actor:owner,p_command:cmd,p_expected:-1,p_type:'publish',
   p_payload:{localMissionId:id,creationPurpose:'create',creationExpectedVersion:-1,creationExpiresAt:new Date(Date.now()+120000).toISOString(),metadata:{state:'En cours'},notifyObservers}
  });
  await publish(ops,startOps,true);
  await publish(quietOps,startQuiet,false);
  await rpc('ops_live_habitual',{p_actor:owner,p_owner:owner,p_user:revoked,p_enabled:false});
  assert.equal((await db.query("select has_function_privilege('authenticated','public.claim_live_start_push(text,uuid,uuid,uuid)','execute') has")).rows[0].has,false);
  await db.exec('set role service_role');
  const claim=(kind,id,cmd,actor=owner)=>rpc('claim_live_start_push',{p_kind:kind,p_id:id,p_actor:actor,p_command:cmd});
  assert.deepEqual(await claim('coaching',coaching,startCoach,revoked),[]);
  assert.deepEqual(await claim('coaching',coaching,startCoach),[allowed]);
  assert.deepEqual(await claim('coaching',coaching,startCoach),[]);
  assert.deepEqual(await claim('ops',quietOps,startQuiet),[]);
  assert.deepEqual(await claim('ops',ops,startOps),[allowed]);
  assert.deepEqual(await claim('ops',ops,startOps),[]);
 }finally{await db.close();}
});

test('Coaching stage push reaches the joined team once per committed stage',async()=>{
 const db=new PGlite();
 const [coach,traceur,driver,observer,left,pending,unsubscribed,session,start,finish]=
  Array.from({length:10},(_,i)=>'12345678-1000-4000-8000-'+String(i+1).padStart(12,'0'));
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;
   create schema private;grant usage on schema private to service_role;
   create table coaching_remote_sessions(id uuid primary key,owner_id uuid,state jsonb,updated_at timestamptz default now());
   create table coaching_remote_commands(session_id uuid,command_id uuid,actor_id uuid);
   create table coaching_remote_users(id uuid primary key,enabled boolean);
   create table v2_push_subscriptions(owner_id uuid);
   grant select on coaching_remote_sessions,coaching_remote_commands,coaching_remote_users,v2_push_subscriptions to service_role;`);
  await db.exec(await readFile(new URL('../supabase/migrations/20261205150000_coaching_stage_push.sql',import.meta.url),'utf8'));
  const members=[[coach,'coach'],[traceur,'traceur'],[driver,'driver'],[observer,'observer'],[left,'observer'],[unsubscribed,'observer']].map(([id,role])=>({id,role}));
  const state={members,pendingTeam:[{role:'observer',recipientId:pending,status:'pending'}],session:{mode:'full_blind',scenario:'connected_traceur',roles:{traceur},control:{departures:[{participantId:left}]}},search:{phase:'LAYING'}};
  for(const id of [coach,traceur,driver,observer,left,pending,unsubscribed]){
   await db.query('insert into coaching_remote_users values($1,true)',[id]);
   if(id!==unsubscribed)await db.query('insert into v2_push_subscriptions values($1)',[id]);
  }
  await db.query('insert into coaching_remote_sessions(id,owner_id,state) values($1,$2,$3)',[session,coach,state]);
  await db.query('insert into coaching_remote_commands values($1,$2,$3)',[session,start,traceur]);
  const claim=async(stage,command=start,actor=traceur)=>(await db.query(
   'select claim_coaching_stage_push($1,$2,$3,$4) value',[session,actor,command,stage]
  )).rows[0].value;
  await db.exec('set role authenticated');
  await assert.rejects(claim('pose-started'),{code:'42501'});
  await db.exec('reset role; set role service_role');
  assert.deepEqual(await claim('pose-started',start,coach),[]);
  assert.deepEqual(await claim('traceur-ready'),[]);
  assert.deepEqual((await claim('pose-started')).sort(),[coach,driver,observer]);
  assert.deepEqual(await claim('pose-started'),[]);
  await db.exec('reset role');
  await db.query('update coaching_remote_sessions set state=$2 where id=$1',[session,{...state,search:{phase:'TRACK_FINISHED'}}]);
  await db.exec('set role service_role');
  assert.deepEqual(await claim('traceur-ready'),[]);
  await db.exec('reset role');
  await db.query('update coaching_remote_sessions set state=$2 where id=$1',[session,{...state,search:{phase:'SEARCH_READY'}}]);
  await db.query('insert into coaching_remote_commands values($1,$2,$3)',[session,finish,traceur]);
  await db.exec('set role service_role');
  assert.deepEqual((await claim('traceur-ready',finish)).sort(),[coach,driver,observer]);
  assert.deepEqual(await claim('traceur-ready',finish),[]);
 }finally{await db.close();}
});
