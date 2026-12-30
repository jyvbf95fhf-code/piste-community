import {PGlite} from '@electric-sql/pglite';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gpsWrite,unpackGps} from '../../src/server/coaching-journal.mjs';
const actor=crypto.randomUUID(),id=crypto.randomUUID();
const sql=name=>readFile(new URL(name+'.sql',import.meta.url),'utf8');
const point=i=>({latitude:48+i/1e6,longitude:7,accuracy:4,timestamp:1700000000000+i*1000,receivedAt:1700000000010+i*1000,trackingState:i%10?'active':'paused',pauseIntervalIndex:i%10?null:0});
const seed=()=>({version:0,members:[{id:actor}],tracer:{gpsPose:{segments:[[point(0)]]}},search:{phase:'SEARCH_RUNNING',gpsSearch:{segments:[]}}});
test('PostgreSQL isolé · reprise, lots, concurrence de versions, fin et lecture historique',async()=>{
 const db=new PGlite();
 try{
 await initialize(db);
 const read=async()=> (await db.query('select state from coaching_expanded')).rows[0].state;
 const wire=async()=>unpackGps((await db.query('select state,chunks from coaching_wire where id=$1',[id])).rows[0]).state;
 const commit=(expected,write,batch,cmd=crypto.randomUUID(),uid=actor)=>db.query('select coaching_commit_delta($1,$2,$3,$4,$5,$6,$7,$8,$9)',[id,uid,cmd,cmd,expected,write.p_state,null,batch,write.p_delta]);
 let state=seed();
 await commit(-1,gpsWrite(null,state,null),null);
 assert.deepEqual(await read(),state);
 let sequence=0;
 for(let i=1;i<=16;i++){
  const next=structuredClone(state);next.version++;
  const kind=i<=2?'pose':'search';
  const segments=kind==='pose'?next.tracer.gpsPose.segments:next.search.gpsSearch.segments;
  if(i===3||i===6)segments.push([]);
  const fixes=[];
  for(let j=0;j<5;j++){
   const p=point(++sequence);segments.at(-1).push(p);
   fixes.push({sequence,segmentId:'leg'+segments.length,timestamp:p.timestamp,coords:{latitude:p.latitude,longitude:7,accuracy:4}});
  }
  const batch={kind,points:fixes},cmd=crypto.randomUUID(),write=gpsWrite(state,next,batch);
  assert.equal(write.p_delta[0].points.length,5);
  if(i===1){
   await assert.rejects(commit(state.version,write,batch,cmd,crypto.randomUUID()),/access_denied/);
   await assert.rejects(commit(state.version,{...write,p_delta:[...write.p_delta,...write.p_delta]},batch,cmd),/duplicate key/);
   assert.deepEqual(await read(),state);
  }
  await commit(state.version,write,batch,cmd);await commit(state.version,write,batch,cmd);
  await assert.rejects(commit(state.version,write,batch),/version_conflict/);
  state=next;assert.deepEqual(await read(),state);assert.deepEqual(await wire(),state);
  const live=async uid=>(await db.query('select community_live_expanded($1,$2) rows',[uid,id])).rows[0].rows;
  assert.deepEqual(await live(actor),[{id,state,owner_id:actor,version:state.version},{ended:true}]);
  assert.deepEqual(await live(crypto.randomUUID()),[]);
  if(i===9){
   const full=structuredClone(state);full.version++;full.label='pause';
   await commit(state.version,gpsWrite(state,full,null),null);state=full;
  }
 }
 state.search.phase='DEBRIEF';state.version++;
 await commit(state.version-1,gpsWrite(null,state,null),null);
 assert.deepEqual(await read(),state);
 assert.equal((await db.query('select count(*)::int n from coaching_gps_chunks')).rows[0].n,0);
 assert.equal((await db.query('select count(*)::int n from coaching_remote_points')).rows[0].n,80);
 // Legacy two-hour checkpoint followed by live writes, then rollback mid-track.
 const old=state;
 state=seed();state.version=old.version+1;
 state.search.gpsSearch.segments=[Array.from({length:7200},(_,j)=>point(j+1))];
 await commit(old.version,gpsWrite(old,state,null),null);
 const measure=async f=>{const t=performance.now();for(let j=0;j<4;j++)await f();return Math.round((performance.now()-t)/4);};
 const direct=await measure(()=>db.query('select state from coaching_remote_sessions where id=$1',[id]));
 for(let i=0;i<5;i++){
  const next=structuredClone(state);next.version++;
  next.search.gpsSearch.segments[0].push(point(7201+i));
  const batch={kind:'search',points:[{sequence:7201+i,segmentId:'leg1'}]};
  await commit(state.version,gpsWrite(state,next,batch),batch);
  state=next;
 }
 const expanded=await measure(()=>db.query('select state from coaching_expanded where id=$1',[id]));
 console.log('GPS_BENCH read_ms',direct,expanded,await measure(wire));
 assert.deepEqual(await wire(),state);
 assert.deepEqual(await read(),state);
 await db.exec('begin;delete from coaching_gps_chunks where revision=(select max(revision) from coaching_gps_chunks)');
 await assert.rejects(read(),/Journal GPS incomplet/);
 await db.exec('rollback');
 await db.exec(await sql('rollback'));
 assert.deepEqual((await db.query('select state from coaching_remote_sessions')).rows[0].state,state);
 }finally{await db.close();}
});
test('Deux heures de recherche à 1 Hz · taille transmise au RPC, comparaison à lots identiques',()=>{
 let full=0,compact=0;
 const state=seed(),points=[];state.search.gpsSearch.segments=[points];
 for(let i=0;i<7200;i+=5){
  const before=points.slice(),version=state.version++;
  const fixes=Array.from({length:5},(_,j)=>point(i+j+1));points.push(...fixes);
  const batch={kind:'search',points:fixes};
  const previous={...state,version,search:{gpsSearch:{segments:[before]}}};
  const {p_state,p_delta}=gpsWrite(previous,state,batch);
  assert.equal(p_delta[0].points.length,5);
  full+=Buffer.byteLength(JSON.stringify({p_state:state,p_batch:batch}));
  compact+=Buffer.byteLength(JSON.stringify({p_state,p_delta,p_batch:batch}));
 }
 console.log('GPS_BYTES',full,compact);
 assert.ok(compact<full*0.2);
});

import {createCoachingRemoteTransport} from '../../src/coaching-remote-transport.mjs';
import {createCoachingRemoteQueue} from '../../src/coaching-remote-queue.mjs';
for(const size of [10,25,50])test('GPS · '+size+' appareils simulés pendant deux heures',async()=>{
 const devices=Array.from({length:size},()=>{
  let rows=[],version=1,count=0,online=true,attempts=0;
  const sessionId=crypto.randomUUID(),userId=crypto.randomUUID(),ids=new Set();
  const queue=createCoachingRemoteQueue({userId,sessionId,storage:{update:async(_,f)=>rows=f(rows)}});
  const client={auth:{getSession:async()=>({data:{session:{user:{id:userId}}}})}};
  const transport=createCoachingRemoteTransport({client,queue,sessionId,online:()=>online,request:async(_,opt)=>{
   const cmd=JSON.parse(opt.body);
   if(cmd.type){
    attempts++;
    if(!ids.has(cmd.commandId)){
     ids.add(cmd.commandId);
     for(const p of cmd.payload.points)assert.equal(p.sequence,++count);
     version++;
     if(count===600)throw Error('ack lost');
    }
   }
   return {ok:true,json:async()=>({projection:{id:sessionId,version,phase:'SEARCH_RUNNING'},acknowledgedVersion:version})};
  }});
  return async t=>{
   for(let j=t-4;j<=t;j++)await queue.appendPoint('search',{sequence:j});
   online=t<3600||t>=3780;
   if(online){
    if(t===600)await assert.rejects(transport.flush(true),e=>e.unavailable);
    else await transport.flush(true);
   }
   if(t===7200){await transport.flush();assert.equal(count,7200);assert.equal(rows.length,0);transport.disconnect();return attempts;}
  };
 });
 let result;
 for(let t=5;t<=7200;t+=5)result=await Promise.all(devices.map(step=>step(t)));
 console.log('FLEET',size,'points',size*7200,'attempts',result.reduce((a,b)=>a+b));
});
test('Journal incomplet · refuser la lecture tronquée',()=>{
 const s=seed();const previous=seed();s.version=1;
 const {p_state}=gpsWrite(previous,s,{kind:'pose'});
 assert.throws(()=>unpackGps({state:p_state,chunks:null}),/incomplet/);
});

import {createCoachingHandler} from '../../src/server/coaching-http.mjs';
async function initialize(db){
 await db.exec(`
 create role anon;create role authenticated;create role service_role bypassrls;
 create schema realtime;
 create function realtime.send(jsonb,text,text,boolean) returns void language plpgsql as 'begin return; end';
 create table coaching_remote_users(id uuid primary key,enabled boolean);
 create table coaching_remote_sessions(id uuid primary key,owner_id uuid,version bigint,state jsonb,updated_at timestamptz);
 create table coaching_remote_commands(session_id uuid,command_id uuid,actor_id uuid,fingerprint text,accepted_version bigint,primary key(session_id,command_id));
 create table coaching_remote_invites(session_id uuid,token_hash text,consumed_by uuid,expires_at timestamptz);
 create table coaching_remote_batches(session_id uuid,actor_id uuid,batch_id uuid,kind text,primary key(session_id,batch_id));
 create table coaching_remote_points(session_id uuid,actor_id uuid,kind text,sequence bigint,segment_id text,point jsonb,primary key(session_id,kind,sequence));
 create function community_live_sessions(uuid,uuid) returns jsonb language sql stable as $$
 select case when $1='${actor}'::uuid or $1=any(array(select id from public.coaching_remote_users where enabled)) then jsonb_build_array(jsonb_build_object('id',id,'state',state,'owner_id',owner_id,'version',version),jsonb_build_object('ended',true)) else '[]'::jsonb end from public.coaching_remote_sessions where id=$2 $$;
 insert into coaching_remote_users values ('${actor}',true);
 `);
 await db.exec(await sql('baseline'));await db.exec(await sql('journal'));
}
test('Charge mixte · deux séances GPS, cartes Live et contrôles vidéo sur PostgreSQL isolé',async()=>{
 const db=new PGlite();
 try{
  await initialize(db);
  const viewers=Array.from({length:50},()=>crypto.randomUUID());
  await db.query('insert into coaching_remote_users select unnest($1::uuid[]),true',[viewers]);
  const sessions=[crypto.randomUUID(),crypto.randomUUID()];
  const states=sessions.map(id=>({...seed(),session:{id,mode:'normal'}}));
  for(const [i,id] of sessions.entries())await db.query('insert into coaching_remote_sessions values($1,$2,0,$3,now())',[id,actor,states[i]]);
  let maps=0,checks=0;
  const admin={
   from(table){assert.equal(table,'coaching_remote_users');return {
    select(){return this},eq(k,v){if(k==='id')this.uid=v;return this},
    async maybeSingle(){return {data:(await db.query('select * from coaching_remote_users where id=$1 and enabled',[this.uid])).rows[0]}}
   }},
   async rpc(name,{p_actor,p_session_id}){
    assert.ok(['community_live_sessions','community_live_expanded'].includes(name));
    return {data:(await db.query('select public.'+name+'($1,$2) entries',[p_actor,p_session_id])).rows[0].entries};
   }
  };
  const authClient={auth:{async getUser(id){return {data:{user:{id,app_metadata:{admin_role:'owner_admin'}}}}}}};
  const handle=createCoachingHandler({admin,authClient,socialLiveEnabled:true,experimentalJournal:true});
  async function request(uid,sessionId,operation){
   const response=await handle(new Request('https://test.invalid',{method:'POST',headers:{authorization:'Bearer '+uid},body:JSON.stringify({operation,sessionId,live:true})}));
   assert.equal(response.status,200);return response.json();
  }
  for(let tick=1;tick<=12;tick++){
   await Promise.all(sessions.map(async(id,i)=>{
    const state=states[i],next=structuredClone(state);next.version++;
    const fixes=Array.from({length:5},(_,j)=>point(5*tick-4+j+i*1000));
    next.search.gpsSearch.segments[0]??=[];next.search.gpsSearch.segments[0].push(...fixes);
    const batch={kind:'search',points:fixes.map((p,j)=>({sequence:5*tick-4+j,segmentId:'leg1',timestamp:p.timestamp}))};
    const write=gpsWrite(state,next,batch),cmd=crypto.randomUUID();
    await db.query('select coaching_commit_delta($1,$2,$3,$4,$5,$6,null,$7,$8)',[id,actor,cmd,cmd,state.version,write.p_state,batch,write.p_delta]);
    states[i]=next;
   }));
   await Promise.all(viewers.map(async(uid,i)=>{
    const sessionId=sessions[i%2];
    const {projection}=await request(uid,sessionId,'community-live-read');
    assert.equal(projection.search.segments[0].length,tick*5);
    assert.equal(projection.search.segments[0].at(-1).latitude,point(tick*5+(i%2)*1000).latitude);
    maps++;
    if(tick%4===0){
     const result=await request(uid,sessionId,'video-context');
     assert.equal(result.authorized,true);assert.ok(!JSON.stringify(result).includes('latitude'));checks++;
    }
   }));
  }
  assert.deepEqual([maps,checks],[600,150]);
  assert.equal((await db.query('select count(*)::int n from coaching_remote_points')).rows[0].n,120);
 }finally{await db.close()}
});
