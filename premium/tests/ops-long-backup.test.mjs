import {PGlite} from '@electric-sql/pglite';
import test from 'node:test';
import assert from 'node:assert/strict';
import {packOps,unpackOps} from '../src/ops-gps-storage.mjs';
import {gpsDistance} from '../src/coaching-gps-model.mjs';
import {createOperationalMissionStore} from '../src/operational-missions.mjs';
import {preparePersistenceCandidate} from '../src/persistence-domain-adapters.mjs';
import {createPersonalCloudRepository} from '../src/personal-cloud-client.mjs';
import {createPisteHistoryClient} from '../src/piste-history-client.mjs';
import {createPersonalDataHandler,createPersonalDataRepository} from '../supabase/functions/personal-data/handler.mjs';

const ownerId=crypto.randomUUID(),origin=Date.UTC(2026,1,1);
const client={auth:{getSession:async()=>({data:{session:{user:{id:ownerId},access_token:'test'}}})}};
function device(){
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem(k,v){assert.ok(v.length*2<5242880);data.set(k,v);}};
 return {storage,open:()=>createOperationalMissionStore({ownerId,storage,clock:()=>origin})};
}
function longMission(){
 const store=device().open();
 const {id}=store.createDraft({dog:{id:crypto.randomUUID(),name:'QA'},handler:{id:ownerId,name:'QA'}});
 store.enableGps(id,ownerId);store.startTracking(id);
 const mission=store.get(id),pose=mission.gpsTrack;
 const points=Array.from({length:43200},(_,i)=>{
  const timestamp=origin+i*1000+(i>=21600?60000:0);
  return {latitude:48.302465483124+Math.cos(i*.0003)*.004,longitude:7.245634726432+Math.sin(i*.0003)*.007,accuracy:4.352,timestamp,receivedAt:timestamp+0.125};
 });
 pose.segments=[points.slice(0,21600),points.slice(21600)];
 pose.elapsedMs=43260000;pose.gap=false;
 for(const segment of pose.segments)for(let i=1;i<segment.length;i++)pose.distanceM+=gpsDistance(segment[i-1],segment[i]);
 mission.trackingPausedMs=60000;mission.events=[{kind:'observation',text:'Repère sur la piste'}];
 mission.pauseObservations=[{durationMs:60000}];
 return mission;
}
test('12 h at 1 Hz with a pause survives local save, Edge, RPC, catalogue and another device',async t=>{
 const db=new PGlite();t.after(()=>db.close());
 await db.exec('create table backup(payload jsonb check(octet_length(payload::text)<=5500000))');
 const value=longMission(),first=device(),key='piste-v2-ops-gps:'+ownerId;
 first.storage.setItem(key,JSON.stringify({version:1,ownerId,missions:[packOps(value)]}));
 const local=first.open().get(value.id);
 assert.deepEqual(local.gpsTrack.segments,value.gpsTrack.segments);
 const c=preparePersistenceCandidate({kind:'ops',localId:value.id,value:local},{ownerId});
 assert.ok(Buffer.byteLength(JSON.stringify(c.payload))>5500000);
 await assert.rejects(db.query('insert into backup values ($1::jsonb)',[JSON.stringify(c.payload)]),{code:'23514'});
 let saved,wire;
 const admin={
  async rpc(name,args){
   assert.equal(name,'v2_personal_commit');
   const {rows:[{payload,bytes}]}=await db.query('insert into backup values ($1::jsonb) returning payload,octet_length(payload::text) as bytes',[JSON.stringify(args.p_payload)]);
   console.log('OPS JSONB bytes',bytes);
   saved={kind:'ops',id:args.p_id,revision:1,schemaVersion:1,updatedAt:new Date(origin).toISOString(),deletedAt:null,payload};
   return {data:saved};
  },
  from(){return {select(){return this;},eq(){return this;},order(){return this;},maybeSingle(){return {data:{...saved,schema_version:1,updated_at:saved.updatedAt,deleted_at:null}};},limit(){return {data:[this.maybeSingle().data]};}};}
 };
 const handler=createPersonalDataHandler({authenticate:async()=>({id:ownerId}),enabled:async()=>true,repositoryFor:id=>createPersonalDataRepository(admin,id)});
 const remote=createPersonalCloudRepository({client,ownerId,request:async(url,init)=>{
  if(JSON.parse(init.body).operation==='put')wire=Buffer.byteLength(init.body);
  return handler(new Request(url,init));
 }});
 const id=crypto.randomUUID();
 const written=await remote.put({...c,id,commandId:crypto.randomUUID(),expectedRevision:0});
 assert.ok(wire<2400000);assert.equal(saved.payload.gpsTrack.version,2);
 console.log('OPS bytes',Buffer.byteLength(JSON.stringify(c.payload)),wire,Buffer.byteLength(JSON.stringify(saved.payload)));
 const legacy=async body=>{
  const response=await handler(new Request('https://v2.invalid',{method:'POST',headers:{authorization:'Bearer test','content-type':'application/json'},body:JSON.stringify(body)}));
  assert.equal(response.status,200);return response.json();
 };
 assert.deepEqual((await legacy({operation:'read',kind:'ops',id})).record.payload.gpsTrack,c.payload.gpsTrack);
 assert.deepEqual((await legacy({operation:'list',kind:'ops'})).records[0].payload.gpsTrack,c.payload.gpsTrack);
 const read=await remote.read({kind:'ops',id});
 const history=createPisteHistoryClient({client,getOwnerId:()=>ownerId,request:async(_,init)=>Response.json({sessions:[],hidden:[],records:JSON.parse(init.body).domain==='ops'?[saved]:[]})});
 const second=device(),copy=second.open().restoreCloud(read);
 const restored=second.open().get(copy.id);
 for(const row of [written.payload,read.payload,(await remote.list({kind:'ops'})).records[0].payload,(await history.catalogue()).records[0].payload,restored]){
  for(const field of ['gpsTrack','events','journal','pauseObservations','trackingPausedMs'])assert.deepEqual(row[field],c.payload[field]);
 }
 assert.ok(restored.gpsNeedsResume);
 const bad=structuredClone(saved);bad.revision++;bad.payload.gpsTrack.packed.checksum++;
 assert.throws(()=>second.open().restoreCloud(bad),/GPS/);
 assert.equal(second.open().get(copy.id).cloudRevision,1);
});
test('OPS keeps short or extended GPS records intact and rejects damaged packed data',()=>{
 const legacy={gpsTrack:{segments:[]}};assert.equal(unpackOps(legacy),legacy);
 const mission=longMission(),packed=packOps(mission),p=packed.gpsTrack.packed;
 assert.deepEqual(unpackOps(packed),mission);
 p.sizes=[21599,21601];assert.throws(()=>unpackOps(packed),/GPS/);
 p.sizes=[21600,21600];p.data='A'+p.data.slice(2);assert.throws(()=>unpackOps(packed),/GPS/);
 p.sizes=[Number.MAX_SAFE_INTEGER];assert.throws(()=>unpackOps(packed),/GPS/);
 mission.gpsTrack.segments[0][0].altitude=245;assert.equal(packOps(mission),mission);
 mission.gpsTrack.segments=[];assert.equal(unpackOps(packOps(mission)),mission);
});

test('legacy JSON clients can still save dog photos above 200 kB',async()=>{
 const personalPhotoDataUrl='data:image/png;base64,'+'A'.repeat(250000);
 const handler=createPersonalDataHandler({authenticate:async()=>({id:ownerId}),enabled:async()=>true,
  repositoryFor:()=>({put:async c=>({id:c.id,kind:c.kind,payload:c.payload,revision:1,schemaVersion:1,updatedAt:new Date(origin).toISOString(),deletedAt:null})})});
 const body={operation:'put',kind:'dog',id:crypto.randomUUID(),commandId:crypto.randomUUID(),expectedRevision:0,payload:{name:'Nox',status:'active',personalPhotoDataUrl}};
 const response=await handler(new Request('https://v2.invalid',{method:'POST',headers:{authorization:'Bearer test','content-type':'application/json'},body:JSON.stringify(body)}));
 assert.equal(response.status,200);
 assert.equal((await response.json()).record.payload.personalPhotoDataUrl,personalPhotoDataUrl);
});
