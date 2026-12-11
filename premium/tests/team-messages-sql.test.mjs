import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

test('OPS conversation uses Live OPS access, isolates publication generations and sends one private notification',async()=>{
 const db=new PGlite();
 const [owner,invited,habitual,outsider,mission,message,coaching,command,reply,afterRevocation]=
  Array.from({length:10},(_,i)=>'12345678-1000-4000-8000-'+String(i+1).padStart(12,'0'));
 const chat=async(actor,action='list',id=null,text=null,read=null)=>(await db.query(
  'select ops_team_chat($1,$2,$3,$4,$5,$6) as result',[mission,actor,action,id,text,read]
 )).rows[0].result;
 const claim=async(actor)=>(await db.query('select claim_coaching_message_push($1,$2,$3) as ids',[coaching,actor,command])).rows[0].ids;
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
   create schema auth;create table auth.users(id uuid primary key);
   create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
   create function auth.uid() returns uuid language sql as $$select null::uuid$$;
   create schema realtime;create table realtime.messages(extension text);
   create function realtime.topic() returns text language sql as $$select ''::text$$;
   create function realtime.send(jsonb,text,text,boolean) returns void language sql as $$select$$;
   grant usage on schema realtime to service_role;`);
  for(const path of ['supabase/migrations/20261015054625_coaching_remote_core.sql','supabase/migrations/20261016081506_ops_live_v2.sql',
   'docs/pilot/web-push.sql','supabase/migrations/20261211120000_team_messages.sql','supabase/migrations/20261211130000_ops_chat_live_observers.sql']){
   await db.exec(await readFile(new URL('../'+path,import.meta.url),'utf8'));
  }
  for(const user of [owner,invited,habitual,outsider]){
   await db.query('insert into auth.users values($1)',[user]);
   await db.query("insert into coaching_remote_users values($1,'Participant',false,true)",[user]);
   await db.query("insert into v2_push_subscriptions(owner_id,endpoint,subscription) values($1,'test','{}')",[user]);
  }
  await db.query("insert into ops_live_publications(id,owner_id,local_mission_id,sharing,creation_expires_at) values($1,$2,'test',true,now())",[mission,owner]);
  const source=(await db.query("insert into ops_live_access(owner_id,scope,user_id) values($1,'habitual',$2) returning id",[owner,habitual])).rows[0].id;
  await db.query("insert into ops_live_access(owner_id,scope,user_id,publication_id,generation,source_access_id) values($1,'publication',$2,$3,1,null),($1,'publication',$4,$3,1,$5)",[owner,invited,mission,habitual,source]);
  const coachingState={session:{control:{departures:[{participantId:habitual}]}},search:{phase:'SEARCH_RUNNING'},members:[owner,invited,habitual].map(id=>({id}))};
  await db.query('insert into coaching_remote_sessions(id,owner_id,state) values($1,$2,$3)',[coaching,owner,coachingState]);
  await db.query("insert into coaching_remote_commands values($1,$2,$3,'chat',1)",[coaching,command,owner]);
  await db.exec('set role authenticated');
  await assert.rejects(chat(owner),{code:'42501'});
  await assert.rejects(claim(owner),{code:'42501'});
  await db.exec('set role service_role');
  await assert.rejects(chat(outsider),{code:'42501'});
  assert.equal((await chat(habitual)).canSend,true);
  const sent=await chat(owner,'send',message,'Sur place');
  assert.deepEqual(sent.recipients.sort(),[invited,habitual]);
  assert.equal(sent.messages[0].outgoing,true);
  assert.deepEqual((await chat(owner,'send',message,'Sur place')).recipients,[]);
  await assert.rejects(chat(owner,'send',message,'Texte différent'),{code:'PT409'});
  assert.equal((await chat(invited)).messages[0].read,false);
  assert.equal((await chat(invited,'read',null,null,[message])).messages[0].read,true);
  const observation=await chat(habitual,'send',reply,'Bien reçu');
  assert.deepEqual(observation.recipients.sort(),[owner,invited]);
  assert.equal((await chat(owner)).messages.find(item=>item.id===reply).outgoing,false);
  await db.exec('reset role');
  await db.query('update ops_live_access set revoked_at=now() where id=$1',[source]);
  await db.exec('set role service_role');
  await assert.rejects(chat(habitual),{code:'42501'});
  assert.deepEqual((await chat(owner,'send',afterRevocation,'Merci')).recipients,[invited]);
  assert.deepEqual(await claim(outsider),[]);
  assert.deepEqual(await claim(owner),[invited]);
  assert.deepEqual(await claim(owner),[]);
  await db.exec('reset role');
  await db.query('update ops_live_publications set generation=2 where id=$1',[mission]);
  await db.exec('set role service_role');
  await assert.rejects(chat(invited),{code:'42501'});
  assert.deepEqual((await chat(owner)).messages,[]);
  await db.exec('reset role');
  await db.query('update ops_live_publications set stopped_at=now() where id=$1',[mission]);
  await db.exec('set role service_role');
  assert.equal((await chat(owner)).canSend,false);
  await assert.rejects(chat(owner,'send',message,'Après la fin'),{code:'42501'});
 }finally{await db.close();}
});
