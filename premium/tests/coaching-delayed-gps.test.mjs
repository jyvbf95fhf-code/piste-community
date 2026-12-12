import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {createCoachingHandler} from '../src/server/coaching-http.mjs';
import {createRemoteSession,reduceRemoteSession} from '../src/server/coaching-service.mjs';

const start=1760000000000,hour=3600000,owner={id:crypto.randomUUID(),name:'Test'};
function fix(sequence,offset=sequence*1000){
 return {sequence,segmentId:'one',timestamp:start+offset,capturedAt:start+offset+100,
  coords:{latitude:48+sequence/100000,longitude:7,accuracy:4}};
}
function active(kind){
 const search=kind==='search';
 let s=createRemoteSession({id:crypto.randomUUID(),owner,role:search?'driver':'traceur',
  scenario:search?'external_traceur':'connected_traceur',mode:'normal',dogName:'Test',now:start});
 if(search)s=reduceRemoteSession(s,{userId:owner.id,type:'external-ready',now:start});
 return reduceRemoteSession(s,{userId:owner.id,type:search?'start-search':'start-pose',
  payload:{fix:fix(0),segmentId:'one'},now:start+100});
}
const send=(s,kind,points,now=start+48*hour)=>reduceRemoteSession(s,{userId:owner.id,type:'gps-batch',payload:{kind,points},now});
for(const kind of ['pose','search'])for(const hours of [6,12,24,48,72]){
 test(kind+' recovers after '+hours+'h with original device times and gaps',()=>{
  const now=start+hours*hour,points=[fix(1),fix(2),fix(3,now-start-2000)];
  const result=send(active(kind),kind,points,now);
  const gps=kind==='pose'?result.tracer.gpsPose:result.search.gpsSearch;
  assert.deepEqual(gps.segments.map(s=>s.length),[3,1]);
  assert.deepEqual(gps.segments.flat().slice(1).map(p=>[p.timestamp,p.receivedAt,p.latitude]),
   points.map(p=>[p.timestamp,p.capturedAt,p.coords.latitude]));
 });
}
test('delayed GPS cannot start a session, reopen a phase or cross an actor boundary',()=>{
 const s=active('pose'),now=start+48*hour;
 const draft=createRemoteSession({id:crypto.randomUUID(),owner,role:'traceur',mode:'normal',dogName:'Test',now:start});
 assert.throws(()=>reduceRemoteSession(draft,{type:'start-pose',userId:owner.id,payload:{fix:fix(1)},now}),/GPS/);
 assert.throws(()=>send({...s,search:{...s.search,phase:'ARCHIVED'}},'pose',[fix(1)]),/figée/);
 assert.throws(()=>send({...s,search:{...s.search,phase:'TRACK_FINISHED'}},'pose',[fix(1)]),/non autorisé/);
 for(const patch of [{actorId:crypto.randomUUID()},{sessionId:crypto.randomUUID()},{phase:'finished'},{startedAt:null}]){
  const copy=structuredClone(s);Object.assign(copy.tracer.gpsPose,patch);
  assert.throws(()=>send(copy,'pose',[fix(1)]),/GPS/);
 }
});
test('invalid times, ordering, coordinates or sequence cannot partially commit a batch',()=>{
 const s=active('pose');
 for(const bad of [fix(2,-1000),fix(2,500),fix(1,2000),fix(2,48*hour+10000),
  {...fix(2),capturedAt:start+30000},{...fix(2),capturedAt:undefined},
  {...fix(2),coords:{...fix(2).coords,accuracy:100}}]){
  assert.throws(()=>send(s,'pose',[fix(1),bad]),/GPS/);
  assert.equal(s.recorders.tracer.sequence,0);
  assert.equal(s.tracer.gpsPose.segments[0].length,1);
 }
});

test('HTTP + local PostgreSQL: mixed 24h batch and lost response replay commit exactly once',async t=>{
 const db=new PGlite();t.after(()=>db.close());
 const migration=await readFile(new URL('../supabase/migrations/20261015054625_coaching_remote_core.sql',import.meta.url),'utf8');
 // Stand in for platform auth and Realtime only. Use the actual SQL commit function.
 await db.exec(`create role anon;create role authenticated;create role service_role;
 create schema auth;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql as $$select null::uuid$$;
 create schema realtime;create table realtime.messages(extension text);
 create function realtime.topic() returns text language sql as $$select null::text$$;
 create function realtime.send(jsonb,text,text,boolean) returns void language plpgsql as $$begin return;end$$;`);
 await db.exec(migration);
 const state=active('pose'),id=state.session.id;
 await db.query('insert into auth.users values ($1)',[owner.id]);
 await db.query('insert into coaching_remote_users(id,display_name) values ($1,$2)',[owner.id,owner.name]);
 await db.query('insert into coaching_remote_sessions(id,owner_id,version,state) values ($1,$2,$3,$4)',[id,owner.id,state.version,state]);
 const queries={
  coaching_remote_users:['select * from coaching_remote_users where id=$1 and enabled',f=>[f.id]],
  coaching_remote_sessions:['select * from coaching_remote_sessions where id=$1',f=>[f.id]],
  coaching_remote_commands:['select * from coaching_remote_commands where session_id=$1 and command_id=$2',f=>[f.session_id,f.command_id]]
 };
 const admin={from(table){
  const filters={},[sql,args]=queries[table];
  return {select(){return this;},eq(k,v){filters[k]=v;return this;},
   async maybeSingle(){return {data:(await db.query(sql,args(filters))).rows[0]??null};}};
 },async rpc(name,p){
  assert.equal(name,'coaching_commit');
  const r=await db.query('select coaching_commit($1,$2,$3,$4,$5,$6,$7,$8) as v',
   [p.p_session_id,p.p_actor_id,p.p_command_id,p.p_fingerprint,p.p_expected,p.p_state,p.p_invite,p.p_batch]);
  return {data:Number(r.rows[0].v)};
 }};
 const handler=createCoachingHandler({admin,authClient:{auth:{getUser:async()=>({data:{user:owner}})}},clock:()=>start+24*hour+2500});
 const body={operation:'command',sessionId:id,type:'gps-batch',expectedVersion:state.version,
  commandId:crypto.randomUUID(),payload:{kind:'pose',points:[{...fix(0),sequence:1},fix(2),fix(3)]}};
 const request=()=>handler(new Request('https://localhost/coaching',{method:'POST',headers:{authorization:'Bearer test'},body:JSON.stringify(body)}));
 for(let i=0;i<2;i++){
  const response=await request(),value=await response.json();
  assert.equal(response.status,200,value.error);assert.equal(value.acknowledgedVersion,state.version+1);
  assert.equal(value.projection.pose.segments[0].length,3);
 }
 assert.deepEqual((await db.query('select point from coaching_remote_points order by sequence')).rows.map(r=>r.point),body.payload.points.slice(1));
 assert.equal((await db.query('select * from coaching_remote_batches')).rows.length,1);
 // A batch containing just the repeated fix still needs a durable acknowledgement.
 body.expectedVersion=state.version+1;body.commandId=crypto.randomUUID();
 body.payload.points=[{...fix(3),sequence:4,segmentId:'next'}];
 const duplicate=await request(),ack=await duplicate.json();
 assert.equal(duplicate.status,200,ack.error);
 assert.equal(ack.projection.recorderSequence,4);
 assert.equal(ack.projection.pose.segments[0].length,3);
 assert.equal((await db.query('select * from coaching_remote_points')).rows.length,2);
 assert.equal((await db.query('select * from coaching_remote_batches')).rows.length,2);
});

for(const kind of ['pose','search'])test(kind+' • 25h restart duplicate unblocks 61 new points across two batches',()=>{
 const t=start+25*hour,initial=active(kind);
 const repeated={...fix(0),capturedAt:start+1200,sequence:1,segmentId:'restart'};
 const points=Array.from({length:61},(_,i)=>({...fix(i+2),segmentId:'restart'}));
 const first=send(initial,kind,[repeated,...points.slice(0,59)],t);
 const final=send(first,kind,points.slice(59),t);
 const gps=kind==='pose'?final.tracer.gpsPose:final.search.gpsSearch;
 assert.deepEqual(gps.segments.map(x=>x.length),[1,61]);
 assert.deepEqual(gps.segments.flat().map(p=>p.timestamp),[start,...points.map(p=>p.timestamp)]);
 assert.equal(final.recorders[kind==='pose'?'tracer':'driver'].sequence,62);
 for(const coords of [{latitude:49},{longitude:8},{accuracy:8}]){
  assert.throws(()=>send(initial,kind,[{...repeated,coords:{...repeated.coords,...coords}}],t),/GPS/);
 }
 assert.throws(()=>send(initial,kind,[{...repeated,sequence:0}],t),/GPS/);
});
