import test from 'node:test';
import assert from 'node:assert/strict';
import {createCoachingGuestDemo,hashDemoToken,projectGuestDemo} from '../src/server/coaching-guest-demo.mjs';
import {createRemoteSession,joinRemoteSession,reduceRemoteSession} from '../src/server/coaching-service.mjs';

const owner='account-coach',traceur='account-traceur',driver='account-driver';
const sessionId='11111111-1111-4111-8111-111111111111';
const token='a'.repeat(43),newToken='b'.repeat(43);
const start=Date.parse('2026-12-05T12:00:00Z');
const fix=offset=>({timestamp:start+offset,coords:{latitude:48.2,longitude:7.7,accuracy:7}});

function scenario(type='prepared',mode='normal'){
 let state=createRemoteSession({id:sessionId,owner:{id:owner,name:'PRIVATE COACH'},role:'coach',mode,dogName:'PRIVATE DOG',
  scenario:'connected_traceur',traceType:type,now:start});
 joinRemoteSession(state,{id:traceur,name:'PRIVATE TRACEUR'},'traceur');
 joinRemoteSession(state,{id:driver,name:'PRIVATE DRIVER'},'driver');
 return {
  row:()=>({owner_id:owner,state}),
  send(userId,type,payload={},delta=0){
   state=reduceRemoteSession(state,{userId,type,payload,now:start+delta});
  }
 };
}
function fixture(flow){
 let now=start;
 let row={owner_id:owner,token_hash:hashDemoToken(token),expires_at:new Date(start+86400000).toISOString(),
  session_id:null,bound_at:null,revoked_at:null};
 const repository={
  byToken:hash=>hash===row.token_hash?structuredClone(row):null,
  forOwner:id=>id===owner?structuredClone(row):null,
  session:(id,uid)=>id===sessionId&&uid===owner?flow.row():null,
  update:(previous,patch)=>{
   if(['token_hash','bound_at','revoked_at'].some(key=>row[key]!==previous[key]))return null;
   row={...row,...patch};
   return structuredClone(row);
  }
 };
 const call=createCoachingGuestDemo({repository,getIdentity:auth=>auth?{id:auth}:null,clock:()=>now,generateToken:()=>newToken});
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
 assert.deepEqual(searching.pose,[[[48.2,7.7]]]);
 assert.deepEqual(searching.search,[[[48.2,7.7]]]);
 assert.equal(searching.poseGps.segments[0][0].timestamp,start+1000);
 assert.equal(searching.searchGps.segments[0][0].timestamp,start+4000);
 assert.doesNotMatch(JSON.stringify(searching),/PRIVATE|account-/);
 coaching.send(driver,'finish-search',{},5000);
 assert.deepEqual((await demo.watch()).body,{status:'closed'});
 assert.equal((await demo.call({action:'status'},owner)).body.status,'closed');
});
test('wrong tokens and blind sessions stay closed to guests',async()=>{
 const coaching=scenario('prepared','simple_blind'),demo=fixture(coaching);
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
