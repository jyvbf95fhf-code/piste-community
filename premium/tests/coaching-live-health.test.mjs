import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {coachingInboxFixture,gmail} from './fixtures/coaching-inbox-db.mjs';
import {compactGpsBatch} from '../src/server/coaching-http.mjs';
import {createFriendLiveClient} from '../src/friend-live-client.mjs';

test('Lot GPS compact · conservation, concurrence, reprise et indicateurs au-delà de 1000 points',async t=>{
 const {db}=await coachingInboxFixture();
 t.after(()=>db.close());
 await db.exec(await readFile(new URL('../supabase/migrations/20261230152500_coaching_live_health.sql',import.meta.url),'utf8'));
 const id=crypto.randomUUID(),cmd=crypto.randomUUID(),stamp=Date.now()-4000;
 const pts=Array.from({length:2000},(_,i)=>({timestamp:stamp-2000+i,latitude:48,longitude:7}));
 const prior={version:2,members:[{id:gmail}],tracer:{gpsPose:{segments:[pts]}},search:{phase:'SEARCH_RUNNING',gpsSearch:{segments:[[...pts]]}}};
 const point={sequence:1002,timestamp:stamp,capturedAt:stamp,segmentId:'segment'};
 const next=structuredClone(prior);
 next.version++;next.search.gpsSearch.segments[0].push(point);
 const packed=compactGpsBatch(prior,next);
 assert.ok(JSON.stringify(packed).length*100<JSON.stringify(next).length);
 const split=structuredClone(next);split.search.gpsSearch.segments.push([point]);
 assert.equal(compactGpsBatch(prior,split).prefix.search,undefined);
 const changed=structuredClone(next);changed.search.gpsSearch.segments[0][0].latitude++;
 assert.equal(compactGpsBatch(prior,changed).prefix.search,undefined);
 await db.query('insert into coaching_remote_sessions(id,owner_id,version,state) values ($1,$2,2,$3)',[id,gmail,prior]);
 await db.query(`insert into coaching_remote_points(session_id,actor_id,kind,sequence,segment_id,point)
  select $1,$2,'search',i,'s',jsonb_build_object('capturedAt',$3::bigint-case when i=1 then 500000 else 1000 end) from generate_series(1,1001)i`,[id,gmail,stamp]);
 await db.exec('set role service_role');
 const write=(command=cmd,prefix=packed.prefix)=>db.query('select coaching_gps_append_v1($1,$2,$3,$4,2,$5,$6,$7) result',[id,gmail,command,'fingerprint',packed.state,{kind:'search',points:[point]},prefix]);
 await assert.rejects(write(cmd,{search:{count:3,last:4}}));
 assert.deepEqual((await write()).rows[0].result,{fresh:true,accepted:3});
 assert.equal((await write()).rows[0].result.fresh,false);
 await assert.rejects(write(crypto.randomUUID()),/version_conflict/);
 assert.deepEqual((await db.query('select state from coaching_remote_sessions where id=$1',[id])).rows[0].state,next);
 const seen=Date.now()+1000;
 for(let i=0;i<2;i++)await db.query("select coaching_live_sample_v1($1,'search',$2,$3)",[id,stamp,seen]);
 const [g]=(await db.query('select coaching_live_health_v1() data')).rows[0].data;
 assert.equal(g.count,1002);assert.equal(g.late,1);assert.ok(g.max>=500000);
 assert.equal(g.samples,1);assert.equal(g.total,seen-stamp);assert.equal(g.total,g.upstream+g.downstream);
 assert.ok(!JSON.stringify(g).includes('latitude'));
 await db.exec('reset role; set role authenticated');
 await assert.rejects(db.query('select coaching_live_health_v1()'),/permission denied/);
});
test('Live · réception du dernier point visible, sans envoi dédié ni report sur une autre séance',async()=>{
 let time=100000;
 const bodies=[];
 const viewer=createFriendLiveClient({clock:()=>time,call:async body=>{
  bodies.push(body);
  return {projection:{id:body.sessionId,role:'observer',phase:'SEARCH_RUNNING',search:{segments:[[{timestamp:time-2000}]]}}};
 }});
 await viewer.open('a');time+=5000;await viewer.tick();time+=5000;await viewer.tick();
 assert.deepEqual(bodies[1].liveSample,{kind:'search',stamp:98000,seen:100000});
 assert.equal(bodies[2].liveSample,undefined);
 time+=30000;await viewer.tick();await viewer.open('b');
 assert.equal(bodies.length,5);assert.equal(bodies[4].liveSample,undefined);
});

test('Coaching HTTP et SQL · trois lots envoyés deux fois préservent les six positions dans le bon ordre',async t=>{
 const {db,call}=await coachingInboxFixture({gpsMetricsEnabled:true});
 t.after(()=>db.close());
 await db.exec(await readFile(new URL('../supabase/migrations/20261230152500_coaching_live_health.sql',import.meta.url),'utf8'));
 const sessionId=crypto.randomUUID(),at=Date.now()-40000;
 const fix=i=>({timestamp:at+i*1500,capturedAt:at+i*1500,coords:{latitude:48+i*.0001,longitude:7,accuracy:4},segmentId:'one',sequence:i});
 let result=await call(gmail,{operation:'create',sessionId,commandId:crypto.randomUUID(),payload:{role:'driver',dogName:'Test',mode:'normal',scenario:'self_trace',traceType:'direct'}});
 async function send(type,payload){
  const body={operation:'command',sessionId,commandId:crypto.randomUUID(),expectedVersion:result.projection.version,type,payload};
  result=await call(gmail,body);
  assert.equal((await call(gmail,body)).acknowledgedVersion,result.acknowledgedVersion);
 }
 await send('start-pose',{fix:fix(0),segmentId:'one'});
 for(let i=1;i<=6;i+=2)await send('gps-batch',{kind:'pose',points:[fix(i),fix(i+1)]});
 const {rows:[row]}=await db.query("select state#>'{tracer,gpsPose,segments}' segments,(select count(*) from coaching_remote_points) n from coaching_remote_sessions");
 assert.equal(row.n,6);
 assert.deepEqual(row.segments.flat().map(p=>p.timestamp),[1,2,3,4,5,6].map(i=>fix(i).timestamp));
});
