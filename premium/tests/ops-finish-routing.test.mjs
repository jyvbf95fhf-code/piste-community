import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {createOpsLiveRemote} from '../src/ops-live-remote.mjs';

const ownerId=crypto.randomUUID(),id=crypto.randomUUID();
const sql=path=>readFile(new URL(path,import.meta.url),'utf8');

test('quota read and observer finish reproduce both failures, then preserve closure and permissions',async t=>{
 const db=new PGlite();t.after(()=>db.close());
 await db.exec(`
 create role service_role bypassrls;
 create role anon;
 create role authenticated;
 create table v2_routing_daily_quotas(provider text,quota_day date,used int,quota_limit int,warned_at timestamptz);
 alter table v2_routing_daily_quotas enable row level security;
 insert into v2_routing_daily_quotas values ('qa',current_date,2,100,null);
 create table ops_live_publications(id uuid primary key,owner_id uuid,local_mission_id text,closed_at timestamptz,purged_at timestamptz,
 sharing boolean,projection_metadata jsonb,projection_options jsonb,last_position_at timestamptz,distance_m float,generation bigint,
 last_sequence bigint,mission_finished boolean,live_outcome text,version bigint,updated_at timestamptz);
 create function ops_live_authorized(uuid,uuid) returns boolean language sql as 'select true';
 ${await sql('./fixtures/ops-before-finish.sql')}
 create trigger ops_live_identity_closure before update on ops_live_publications for each row execute function ops_live_guard_identity_and_closure();
 insert into ops_live_publications values ('${id}','${ownerId}','local',now(),null,true,'{"trackingSeconds":45,"events":[]}','{}',now(),93,1,16,false,null,3,now());`);
 const finish=(seconds,actor=ownerId,outcome=null)=>db.query('select ops_live_finish_observer($1,$2,$3,$4)',[id,actor,seconds,outcome]);
 const read='select provider,quota_day,used,quota_limit from v2_routing_daily_quotas where quota_day>=current_date-30 order by quota_day desc limit 100';
 await db.exec('set role service_role');
 await assert.rejects(db.query(read),{code:'42501'});
 await db.exec('reset role');
 await assert.rejects(finish(51),{code:'22023',message:'publication_closed'});
 await db.exec(await sql('../supabase/migrations/20261213130000_v2_ops_finish_routing_metrics.sql'));
 await db.exec('set role service_role');
 assert.equal((await db.query(read)).rows[0].used,2);
 for(const q of ['select warned_at from v2_routing_daily_quotas','update v2_routing_daily_quotas set used=0'])
  await assert.rejects(db.query(q),{code:'42501'});
 for(const role of ['anon','authenticated']){
  await db.exec('reset role; set role '+role);
  await assert.rejects(db.query(read),{code:'42501'});
 }
 await db.exec('reset role');
 await assert.rejects(finish(51,crypto.randomUUID()),{code:'42501'});
 await assert.rejects(finish(-1),{code:'22023'});
 await finish(51);await finish(51);await finish(42);await finish(null,ownerId,'positive');
 const state=async()=> (await db.query('select mission_finished,live_outcome,projection_metadata,version from ops_live_publications')).rows[0];
 const expected={mission_finished:true,live_outcome:'positive',projection_metadata:{trackingSeconds:51,events:[]},version:5};
 assert.deepEqual(await state(),expected);
 for(const change of ['closed_at=null','last_sequence=17','distance_m=99','generation=2','last_position_at=null',
  "projection_metadata='{}'", "projection_metadata='{\"trackingSeconds\":59,\"events\":[1]}'",
  ...['12','null','1.2','"55"','9223372036854775808'].map(n=>"projection_metadata=jsonb_set(projection_metadata,'{trackingSeconds}','"+n+"')")])
  await assert.rejects(db.exec('update ops_live_publications set version=version+1,'+change),{code:'22023'});
 assert.deepEqual(await state(),expected);
 await db.exec("update ops_live_publications set projection_metadata=projection_metadata,sharing=false");
 await assert.rejects(db.exec('update ops_live_publications set sharing=true'),{code:'22023'});
});

test('one stale Live read is retried without the stale version, then the observer sees the final state',async()=>{
 const reads=[];
 const live=createOpsLiveRemote({ownerId,storage:{getItem:()=>null,setItem(){}},call:async b=>{
  if(b.operation==='list')return [{id,version:3,generation:1}];
  if(b.operation!=='read')return [];
  reads.push(b.version);
  if(reads.length===1)throw Object.assign(Error('version_conflict'),{status:409});
  return {id,generation:1,version:4,points:[],lastSequence:0,closed:true,missionFinished:true,metadata:{trackingSeconds:51}};
 }});
 await live.refresh();
 assert.deepEqual(reads,[3,undefined]);assert.equal(live.view().retryPaused,false);
 assert.equal(live.projection(id).trackingSeconds,51);assert.equal(live.projection(id).missionFinished,true);
});

test('rejected finish survives restart without automatic loops, explicit retry keeps seconds',async()=>{
 let raw=JSON.stringify({ownerId,missions:{local:{id,closed:true,policy:{share_live:true}}}});
 const storage={getItem:()=>raw,setItem:(_,s)=>raw=s},sent=[];
 const open=()=>createOpsLiveRemote({ownerId,storage,locks:null,call:async b=>{
  sent.push(b.seconds);
  if(sent.length===1)throw Object.assign(Error('publication_closed'),{status:400});
  return true;
 }});
 await assert.rejects(open().endBroadcast('local',{completedMission:{trackingElapsedMs:51999}}),{status:400});
 const next=open();
 for(let i=0;i<5;i++)await next.syncMission({id:'local',kind:'operational',ownerUserId:ownerId,status:'Terminée'},{share_live:true});
 assert.deepEqual(sent,[51]);
 await next.endBroadcast('local');
 assert.deepEqual(sent,[51,51]);assert.equal(JSON.parse(raw).missions.local.observerFinishPending,null);
});
