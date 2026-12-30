import {PGlite} from '@electric-sql/pglite';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gpsWrite} from '../../src/server/coaching-journal.mjs';
const actor=crypto.randomUUID(),id=crypto.randomUUID();
const sql=name=>readFile(new URL(name+'.sql',import.meta.url),'utf8');
const point=i=>({latitude:48+i/1e6,longitude:7,accuracy:4,timestamp:1700000000000+i*1000,receivedAt:1700000000010+i*1000,trackingState:i%10?'active':'paused',pauseIntervalIndex:i%10?null:0});
const seed=()=>({version:0,members:[{id:actor}],tracer:{gpsPose:{segments:[[point(0)]]}},search:{phase:'SEARCH_RUNNING',gpsSearch:{segments:[]}}});
test('PostgreSQL isolé · reprise, lots, concurrence de versions, fin et lecture historique',async()=>{
 const db=new PGlite();
 try{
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
 insert into coaching_remote_users values ('${actor}',true);
 `);
 await db.exec(await sql('baseline'));await db.exec(await sql('journal'));
 const read=async()=> (await db.query('select state from coaching_expanded')).rows[0].state;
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
  state=next;assert.deepEqual(await read(),state);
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
