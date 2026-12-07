import test from 'node:test';
import assert from 'node:assert/strict';
import {OPS_GUEST_DEMO_OWNER_ID} from '../src/ops-guest-demo-access.mjs';
import {createCoachingGuestDemo,hashDemoToken,projectGuestDemo} from '../src/server/coaching-guest-demo.mjs';
import {createRemoteSession,joinRemoteSession,reduceRemoteSession} from '../src/server/coaching-service.mjs';

const owner=OPS_GUEST_DEMO_OWNER_ID,traceur='account-traceur',driver='account-driver';
const sessionId='11111111-1111-4111-8111-111111111111';
const token='a'.repeat(43),newToken='b'.repeat(43);
const start=Date.parse('2026-12-05T12:00:00Z');
const fix=offset=>({timestamp:start+offset,coords:{latitude:48.2,longitude:7.7,accuracy:7}});

function scenario(type='prepared',mode='normal',role='coach',organizer=owner){
 let state=createRemoteSession({id:sessionId,owner:{id:organizer,name:'PRIVATE OWNER'},role,mode,dogName:'PRIVATE DOG',
  scenario:'connected_traceur',traceType:type,now:start});
 if(role!=='traceur')joinRemoteSession(state,{id:traceur,name:'PRIVATE TRACEUR'},'traceur');
 if(role!=='driver')joinRemoteSession(state,{id:driver,name:'PRIVATE DRIVER'},'driver');
 return {
  row:()=>({owner_id:organizer,state}),
  send(userId,type,payload={},delta=0){
   state=reduceRemoteSession(state,{userId,type,payload,now:start+delta});
  }
 };
}
function fixture(flow,{seeded=true,adminRole='owner_admin'}={}){
 let now=start;
 let row=seeded?{owner_id:owner,token_hash:hashDemoToken(token),expires_at:new Date(start+86400000).toISOString(),
  session_id:null,bound_at:null,revoked_at:null}:null;
 const repository={
  byToken:hash=>hash===row?.token_hash?structuredClone(row):null,
  forOwner:id=>id===owner?structuredClone(row):null,
  ensureOwner:id=>{if(id===owner)row??={owner_id:owner,token_hash:null,expires_at:null,session_id:null,bound_at:null,revoked_at:null};},
  session:(id,uid)=>id===sessionId&&uid===owner?flow.row():null,
  update:(previous,patch)=>{
   if(['token_hash','bound_at','revoked_at'].some(key=>row[key]!==previous[key]))return null;
   row={...row,...patch};
   return structuredClone(row);
  }
 };
 const call=createCoachingGuestDemo({repository,getIdentity:auth=>auth?{id:auth,app_metadata:{admin_role:auth===owner?adminRole:'admin'}}:null,clock:()=>now,generateToken:()=>newToken});
 return {call,watch:key=>call({action:'watch',token:key??token}),advance:time=>{now+=time;}};
}
for(const type of ['prepared','gpx'])test(`guest follows the coach's ${type} session from the waiting room to the end`,async()=>{
 const coaching=scenario(type),demo=fixture(coaching);
 assert.deepEqual((await demo.watch()).body,{status:'waiting'});
 assert.equal((await demo.call({action:'attach',sessionId})).status,401);
 assert.equal((await demo.call({action:'attach',sessionId},driver)).status,403);
 assert.equal((await demo.call({action:'attach',sessionId},owner)).status,200);
 assert.equal((await demo.call({action:'attach',sessionId},owner)).status,200);
 assert.equal((await demo.call({action:'attach',sessionId:'22222222-2222-4222-8222-222222222222'},owner)).status,409);
 coaching.send(owner,'propose-reference',{reference:{name:'PRIVATE GPX',coordinates:[[7.7,48.2],[7.71,48.21]]}});
 const proposed=(await demo.watch()).body;
 assert.deepEqual(proposed.reference,[[[48.2,7.7],[48.21,7.71]]]);
 assert.equal(proposed.referenceProposed,true);
 assert.deepEqual(proposed.pose,[]);
 coaching.send(traceur,'accept-reference');
 assert.deepEqual((await demo.watch()).body.reference,[[[48.2,7.7],[48.21,7.71]]]);
 assert.equal((await demo.watch()).body.referenceProposed,false);
 for(const step of ['approach-start','arrive-start','ready-pose'])coaching.send(traceur,step);
 coaching.send(traceur,'start-pose',{fix:fix(1000)},1000);
 const laying=(await demo.watch()).body;
 assert.equal(laying.phase,'LAYING');
 assert.deepEqual(laying.pose,[[[48.2,7.7]]]);
 assert.deepEqual(laying.search,[]);
 coaching.send(traceur,'finish-pose',{},2000);
 coaching.send(traceur,'in-place',{},3000);
 coaching.send(driver,'start-search',{fix:fix(4000)},4000);
 const searching=(await demo.watch()).body;
 assert.equal(searching.phase,'SEARCH_RUNNING');
 assert.equal(searching.trackAgeAtSearchStart,2);
 assert.deepEqual(searching.pose,[[[48.2,7.7]]]);
 assert.deepEqual(searching.search,[[[48.2,7.7]]]);
 assert.equal(searching.poseGps.segments[0][0].timestamp,start+1000);
 assert.equal(searching.searchGps.segments[0][0].timestamp,start+4000);
 assert.doesNotMatch(JSON.stringify(searching),/PRIVATE|account-/);
 coaching.send(driver,'finish-search',{},5000);
 demo.advance(5000);
 const recap=(await demo.watch()).body;
 assert.equal(recap.status,'finished');
 assert.equal(recap.trackAgeAtSearchStart,2);
 assert.equal(recap.activeMs,1000);
 assert.equal(recap.recapUntil,start+605000);
 assert.ok(!('poseGps' in recap));
 assert.equal((await demo.call({action:'status'},owner)).body.status,'attached');
 demo.advance(600000);
 assert.deepEqual((await demo.watch()).body,{status:'closed'});
});
test('wrong tokens and double blind sessions stay closed to guests',async()=>{
 const coaching=scenario('prepared','full_blind'),demo=fixture(coaching);
 assert.equal(projectGuestDemo(coaching.row(),owner,start),null);
 assert.equal((await demo.call({action:'attach',sessionId},owner)).status,409);
 assert.equal((await demo.call({action:'create',sessionId,replaceWaiting:true},owner)).status,409);
 assert.deepEqual((await demo.watch('x'.repeat(43))).body,{status:'closed'});
});

test('the organizer creates and revokes a link from the chosen session',async()=>{
 const coaching=scenario(),demo=fixture(coaching);
 const create={action:'create',sessionId,replaceWaiting:true};
 assert.equal((await demo.call(create,driver)).status,403);
 assert.equal((await demo.call({action:'create'},owner)).status,400);
 assert.equal((await demo.call({action:'create',sessionId},owner)).status,409);
 assert.equal((await demo.call(create,owner)).body.token,newToken);
 assert.deepEqual((await demo.watch()).body,{status:'closed'});
 assert.equal((await demo.watch(newToken)).body.phase,'PREPARATION');
 assert.equal((await demo.call(create,owner)).status,409);
 assert.equal((await demo.call({action:'revoke',sessionId:'22222222-2222-4222-8222-222222222222'},owner)).status,409);
 assert.equal((await demo.call({action:'revoke',sessionId},owner)).status,200);
 assert.deepEqual((await demo.watch(newToken)).body,{status:'closed'});
 assert.equal((await demo.call(create,owner)).body.token,newToken);
 demo.advance(3*60*60*1000);
 assert.deepEqual((await demo.watch(newToken)).body,{status:'closed'});
});

for(const role of ['traceur','driver'])test(`designated organizer can share as ${role} without a pre-existing link row`,async()=>{
 const coaching=scenario('prepared','normal',role);
 const demo=fixture(coaching,{seeded:false});
 assert.deepEqual((await demo.call({action:'status'},owner)).body,{status:'inactive',sessionId:null,expiresAt:null});
 assert.equal((await demo.call({action:'create',sessionId},driver)).status,403);
 assert.equal((await demo.call({action:'create',sessionId},owner)).body.token,newToken);
 const poseActor=role==='traceur'?owner:traceur;
 const searchActor=role==='driver'?owner:driver;
 coaching.send(owner,'propose-reference',{reference:{name:'PRIVATE Reference',coordinates:[[7.7,48.2],[7.71,48.21]]}});
 assert.equal((await demo.watch(newToken)).body.referenceProposed,true);
 coaching.send(poseActor,'accept-reference');
 for(const step of ['approach-start','arrive-start','ready-pose'])coaching.send(poseActor,step);
 coaching.send(poseActor,'start-pose',{fix:fix(1000)},1000);
 coaching.send(poseActor,'finish-pose',{},2000);
 coaching.send(poseActor,'in-place',{},3000);
 coaching.send(searchActor,'start-search',{fix:fix(4000)},4000);
 const view=(await demo.watch(newToken)).body;
 assert.equal(view.phase,'SEARCH_RUNNING');
 assert.deepEqual(view.pose,[[[48.2,7.7]]]);
 assert.deepEqual(view.search,[[[48.2,7.7]]]);
 assert.equal((await demo.call({action:'revoke',sessionId},owner)).status,200);
 assert.deepEqual((await demo.watch(newToken)).body,{status:'closed'});
});

test('organizers without administration rights cannot manage guest links',async()=>{
 for(const adminRole of [null,'admin','support_admin','readonly_admin']){
  const demo=fixture(scenario(),{seeded:false,adminRole});
  assert.equal((await demo.call({action:'status'},owner)).status,403);
  assert.equal((await demo.call({action:'create',sessionId},owner)).status,403);
 }
});

test('direct Coaching streams the pose and search without a prepared reference',async()=>{
 const coaching=scenario('direct','normal','traceur'),demo=fixture(coaching,{seeded:false});
 assert.equal((await demo.call({action:'create',sessionId},owner)).status,200);

 coaching.send(owner,'start-pose',{fix:fix(1000)},1000);
 assert.deepEqual((await demo.watch(newToken)).body.pose,[[[48.2,7.7]]]);
 assert.deepEqual((await demo.watch(newToken)).body.reference,[]);
});

test('simple blind guest links only show the search and omit the proposed route and pose',async()=>{
 const coaching=scenario('prepared','simple_blind'),demo=fixture(coaching,{seeded:false});
 assert.equal((await demo.call({action:'create',sessionId},owner)).status,200);
 coaching.send(owner,'propose-reference',{reference:{name:'PRIVATE Route',coordinates:[[7.7,48.2],[7.71,48.21]]}});
 const before=(await demo.watch(newToken)).body;
 assert.deepEqual(before.reference,[]);
 assert.equal(before.referenceProposed,false);
 coaching.send(traceur,'accept-reference');
 for(const step of ['approach-start','arrive-start','ready-pose'])coaching.send(traceur,step);
 coaching.send(traceur,'start-pose',{fix:fix(1000)},1000);
 coaching.send(traceur,'finish-pose',{},2000);
 coaching.send(traceur,'in-place',{},3000);
 coaching.send(driver,'start-search',{fix:fix(4000)},4000);
 const view=(await demo.watch(newToken)).body;
 assert.deepEqual(view.reference,[]);
 assert.equal(view.poseGps,null);
 assert.equal(view.trackAgeAtSearchStart,null);
 assert.deepEqual(view.search,[[[48.2,7.7]]]);
});

test('only the designated owner can share an active OPS generation with a minimal projection',async()=>{
 const opsOwner=OPS_GUEST_DEMO_OWNER_ID;
 let row,live=true,generation=1,ended=false;
 const repository={
  opsLinkByToken:hash=>hash===row?.token_hash?row:null,
  opsLinkForOwner:uid=>uid===opsOwner?row:null,
  opsFrame:(id,uid,expected)=>id===sessionId&&uid===opsOwner&&live&&(expected==null||expected===generation)
   ?{status:ended?'finished':'live',recapUntil:start+600000,pauseMs:3000,generation,paused:false,distance:32,seconds:10,points:[['a',48.2,7.7,4,start],['b',48.3,7.8,5,start+1000]],metadata:'PRIVATE'}:null,
  createOpsLink:(uid,values)=>row={owner_id:uid,...values},
  updateOpsLink:(previous,patch)=>row={...previous,...patch}
 };
 const call=createCoachingGuestDemo({repository,getIdentity:id=>id?{id,app_metadata:{admin_role:'owner_admin'}}:null,
  clock:()=>start,generateToken:()=>token});
 const create={kind:'ops',action:'create',sessionId},watch={kind:'ops',action:'watch',token};
 assert.equal((await call(create,traceur)).status,403);
 assert.equal((await call(create,opsOwner)).status,200);
 const snapshot=(await call(watch)).body;
 assert.equal(snapshot.kind,'ops');
 assert.equal(snapshot.searchGps.segments.length,2);
 assert.doesNotMatch(JSON.stringify(snapshot),/PRIVATE|account-/);
 ended=true;
 assert.equal((await call(watch)).body.status,'finished');
 assert.equal((await call(watch)).body.pauseMs,3000);
 ended=false;
 live=false;
 assert.deepEqual((await call(watch)).body,{status:'closed'});
 live=true;
 generation++;
 assert.deepEqual((await call(watch)).body,{status:'closed'});
 assert.equal((await call(create,opsOwner)).status,200);
 assert.equal((await call({kind:'ops',action:'revoke',sessionId},opsOwner)).status,200);
 assert.deepEqual((await call(watch)).body,{status:'closed'});
});

test('the designated administrator can create a guest link for a Coaching session they joined',async()=>{
 const manager=OPS_GUEST_DEMO_OWNER_ID;
 const coaching=scenario('direct','normal','coach','another-organizer');
 let state=coaching.row().state, managerLink, authRole='owner_admin';
 joinRemoteSession(state,{id:manager,name:'PRIVATE ADMIN'},'observer');
 const repository={
  session:id=>id===sessionId?{owner_id:state.ownerId,state}:null,
  forOwner:id=>id===manager?managerLink:null,
  ensureOwner:id=>{if(id===manager)managerLink={owner_id:manager};},
  update:(previous,patch)=>managerLink={...previous,...patch},
  byToken:hash=>hash===managerLink?.token_hash?managerLink:null
 };
 const call=createCoachingGuestDemo({repository,getIdentity:id=>id?{id,app_metadata:{admin_role:authRole}}:null,
  clock:()=>start,generateToken:()=>token});
 const create={action:'create',sessionId},watch={action:'watch',token};
 assert.equal((await call(create,traceur)).status,403);
 authRole='support_admin';
 assert.equal((await call(create,manager)).status,403);
 authRole='owner_admin';
 assert.equal((await call(create,manager)).status,200);
 assert.equal((await call(watch)).body.phase,'PREPARATION');
 assert.equal((await call({action:'status'},manager)).body.status,'attached');
 state.session.mode='full_blind';
 assert.deepEqual((await call(watch)).body,{status:'closed'});
 state.session.mode='normal';
 state.members=state.members.filter(member=>member.id!==manager);
 assert.deepEqual((await call(watch)).body,{status:'closed'});
 assert.equal((await call(create,manager)).status,409);
});

test('an OPS guest can open a waiting link before the first publication',async()=>{
 const owner=OPS_GUEST_DEMO_OWNER_ID,localMissionId='operational-1796550000000-first';
 let row,publication=null,live=true,now=start;
 const repository={
  opsLinkForOwner:uid=>uid===owner?row:null,
  opsLinkByToken:hash=>hash===row?.token_hash?row:null,
  opsPublicationForMission:(uid,id)=>uid===owner&&id===localMissionId?publication:null,
  createOpsLink:(uid,values)=>row={owner_id:uid,...values},
  updateOpsLink:(previous,patch)=>previous===row?row={...row,...patch}:null,
  opsFrame:(id,uid,generation)=>id===sessionId&&uid===owner&&generation===publication?.generation&&live
   ?{status:'live',generation,points:[['a',48.2,7.7,4,start]]}:null
 };
 const call=createCoachingGuestDemo({repository,getIdentity:id=>id?{id,app_metadata:{admin_role:'owner_admin'}}:null,
  clock:()=>now,generateToken:()=>token});
 const prepare={kind:'ops',action:'prepare',localMissionId};
 const watch={kind:'ops',action:'watch',token};
 assert.equal((await call(prepare,traceur)).status,403);
 assert.equal((await call(prepare,owner)).status,200);
 assert.equal(row.session_id,null);
 assert.deepEqual((await call(watch)).body,{status:'waiting'});
 assert.equal((await call({...prepare,action:'status'},owner)).body.pending,true);
 assert.equal((await call({...prepare,localMissionId:'operational-1796550000000-other'},owner)).status,409);
 publication={id:sessionId,generation:1};
 assert.equal((await call(watch)).body.status,'live');
 assert.equal(row.session_id,sessionId);
 assert.equal(row.generation,1);
 publication={id:sessionId,generation:2};
 assert.deepEqual((await call(watch)).body,{status:'closed'});
 now=start+3*60*60*1000;
 assert.deepEqual((await call(watch)).body,{status:'closed'});
});

test('the owner can revoke a prepared OPS link before anyone receives GPS',async()=>{
 const owner=OPS_GUEST_DEMO_OWNER_ID,localMissionId='operational-1796550000000-first';
 let row;
 const repository={
  opsLinkForOwner:()=>row,
  opsLinkByToken:hash=>hash===row?.token_hash?row:null,
  opsPublicationForMission:()=>null,
  createOpsLink:(uid,values)=>row={owner_id:uid,...values},
  updateOpsLink:(previous,patch)=>row={...previous,...patch}
 };
 const call=createCoachingGuestDemo({repository,getIdentity:id=>id?{id,app_metadata:{admin_role:'owner_admin'}}:null,
  clock:()=>start,generateToken:()=>token});
 const input={kind:'ops',localMissionId};
 assert.equal((await call({...input,action:'prepare'},owner)).status,200);
 assert.equal((await call({...input,action:'revoke'},owner)).status,200);
 assert.deepEqual((await call({kind:'ops',action:'watch',token})).body,{status:'closed'});
});
