import test from 'node:test';
import assert from 'node:assert/strict';
import {createGpsSensor} from '../src/coaching-gps-sensor.mjs';
import {createOperationalMissionStore} from '../src/operational-missions.mjs';
import {createOperationalGpsController} from '../src/operational-gps-controller.mjs';
import {createCoachingRemoteController} from '../src/coaching-remote-controller.mjs';
import {gpsJournal,coachingGpsAlert,gpsAgeMessage} from '../src/gps-continuity.mjs';
import {LiveDetailScreen} from '../src/live-screen.mjs';
import {operationalGpsStatusText} from '../src/operational-gps-screen.mjs';

function device(){
 const watches=[],removed=[],listeners=new Set();
 const document={visibilityState:'visible',addEventListener:(k,cb)=>listeners.add(cb),removeEventListener:(k,cb)=>listeners.delete(cb)};
 const navigator={geolocation:{watchPosition(fn){watches.push(fn);return watches.length;},clearWatch(id){removed.push(id);}}};
 const show=async visibility=>{document.visibilityState=visibility;await Promise.all([...listeners].map(cb=>cb()));};
 return {document,navigator,watches,removed,hide:()=>show('hidden'),back:()=>show('visible')};
}
const fix=(timestamp,longitude=7)=>({timestamp,coords:{latitude:48,longitude,accuracy:4}});
function ops(){
 let now=Date.now(),user='u';
 const d=device(),clock=()=>now;
 const store=createOperationalMissionStore({idFactory:()=> 'ops',clock,ownerId:user});
 const {id}=store.createDraft({dog:{id:'d',name:'Dog'},handler:{id:'u',name:'Test'},time:{disappearanceAt:new Date(now-60000).toISOString()}});
 const c=createOperationalGpsController({...d,clock,schedule:()=>0,cancel:()=>{},getStore:()=>store,getContext:()=>({user:{user_id:user},mission:store.get(id),route:{type:'mission',missionId:id}})});
 c.activate();
 return {...d,c,store,id,clock,advance:ms=>now+=ms,switchUser:()=>user='other'};
}
test('OPS returns to the same mission, excludes cached points and logs a gap without adding distance',async()=>{
 const x=ops();x.store.startTracking(x.id);x.watches[0](fix(x.clock()));
 await x.hide();assert.deepEqual(x.removed,[1]);x.advance(600000);
 await x.back();await x.back();assert.equal(x.watches.length,2);
 assert.match(operationalGpsStatusText(x.c.view()),/interrompu/);
 x.watches[0](fix(x.clock()));x.watches[1](fix(x.clock()-1000));
 assert.equal(x.store.get(x.id).gpsTrack.segments.length,1);
 x.watches[1](fix(x.clock(),7.01));
 assert.match(x.c.view().gpsAlert,/10 min/);
 const track=x.store.get(x.id).gpsTrack;
 assert.equal(track.distanceM,0);assert.equal(track.segments.length,2);
 assert.match(gpsJournal(track),/10 min/);
 x.advance(16000);assert.equal(x.c.view().gpsAlert,'');x.c.dispose();
});
for(const scenario of ['draft','pause','account','stop','dispose'])test('No automatic OPS restart after '+scenario,async()=>{
 const x=ops();
 if(scenario!=='draft')x.store.startTracking(x.id);
 if(scenario==='pause')x.store.pauseTracking(x.id);
 await x.hide();
 if(scenario==='account')x.switchUser();
 if(scenario==='stop')x.store.stopTracking(x.id);
 if(scenario==='dispose')x.c.dispose();
 await x.back();assert.equal(x.watches.length,1);
});
test('Late verification cannot revive a stopped or hidden GPS',async()=>{
 const d=device();let resolve;
 const sensor=createGpsSensor({...d,canResume:()=>true,verifyResume:()=>new Promise(r=>resolve=r)});
 sensor.start();await d.hide();const returning=d.back();await d.hide();resolve(true);await returning;
 assert.equal(sensor.running(),false);
 const again=d.back();sensor.stop();resolve(true);await again;assert.equal(d.watches.length,1);
});
async function coaching(t,phase){
 const d=device(),batches=[];let version=1,offline=false,role=phase==='LAYING'?'traceur':'driver',disk=[];
 const user={id:'u'},client={auth:{getUser:async()=>({data:{user}}),getSession:async()=>({data:{session:{user}}})},
  channel:()=>({on(){return this;},subscribe(){}}),removeChannel(){}};
 t.mock.method(globalThis,'fetch',async(_,init)=>{
  if(offline)throw Error('offline');
  const body=JSON.parse(init.body);
  if(body.type==='gps-batch'){batches.push(body.payload);version++;}
  return Response.json({projection:{id:'s',phase,role,version},acknowledgedVersion:version});
 });
 const c=createCoachingRemoteController({...d,client,storage:{async update(_,fn){return disk=fn(disk);}}});
 t.after(()=>c.destroy());await c.connect('s');c.resumeGps();
 return {...d,c,batches,change:value=>{version++;if(value==='offline')offline=true;else if(value==='role')role='observer';else phase=value;}};
}
for(const phase of ['LAYING','SEARCH_RUNNING'])test('Shared '+phase+' resumes with new segment and no hidden sample',async t=>{
 const x=await coaching(t,phase);
 x.watches[0](fix(Date.now()-1000));await x.hide();await x.back();
 assert.equal(x.watches.length,2);
 x.watches[1](fix(Date.now(),7.01));await x.c.flush();
 const points=x.batches.flatMap(b=>b.points);
 assert.equal(points.length,2);assert.notEqual(points[0].segmentId,points[1].segmentId);
});
for(const change of ['DEBRIEF','role','TRACK_FINISHED','offline'])test('Shared recording stays off on '+change,async t=>{
 const x=await coaching(t,'LAYING');await x.hide();x.change(change);await x.back();
 assert.equal(x.watches.length,1);assert.equal(x.c.view().gpsRunning,false);
});
test('Observer warning uses only the visible active track and clears on a fresh point',()=>{
 const track={segments:[[fix(1000).coords]].map(s=>s.map(p=>({...p,timestamp:1000})))};
 const p={id:'s',role:'observer',phase:'SEARCH_RUNNING',search:track,map:{gpsSearch:track},activity:{state:'live',label:'En direct'}};
 assert.equal(gpsAgeMessage(1000,15999),'');
 assert.equal(coachingGpsAlert(p,{},900999),'');
 assert.match(coachingGpsAlert(p,{},901000),/15 min/);
 assert.doesNotMatch(LiveDetailScreen(p,{now:900999}),/Position GPS non actualisée/);
 assert.match(LiveDetailScreen(p,{now:901000}),/Position GPS non actualisée/);
 assert.match(LiveDetailScreen({...p,sessionType:'ops',sessionId:'s',state:'En cours',gpsTrack:track,lastPositionAt:1000},{now:16000}),/15 s/);
 assert.equal(coachingGpsAlert({...p,search:null,pose:track},{},16000),'');
 assert.equal(coachingGpsAlert({...p,trackingState:'paused'},{},16000),'');
 assert.equal(coachingGpsAlert({...p,search:{segments:[[{timestamp:16000}]]}},{},16001),'');
});

import {SharedCoachingCockpit} from '../src/coaching-shared-cockpit.mjs';
import {OperationalGpsScreen} from '../src/operational-gps-screen.mjs';
import {createCoachingRemoteTransport} from '../src/coaching-remote-transport.mjs';

test('Field screens place warnings outside the collapsed GPS details',()=>{
 const track={sessionId:'s',phase:'active',segments:[[{timestamp:1000,latitude:48,longitude:7}]],distanceM:10,elapsedMs:1200};
 const state={gpsAlert:'GPS repris · application masquée 10 min 12 s',gpsRunning:true,running:true};
 const p={id:'s',role:'observer',mode:'normal',phase:'SEARCH_RUNNING',search:track,dog:'Test'};
 const hidden=/data-gps-continuity role="status" hidden/;
 for(const role of ['observer','driver','coach','traceur']){
  const who={...p,role};
  assert.match(SharedCoachingCockpit(who,state,{now:900999}),hidden);
  assert.match(SharedCoachingCockpit(who,state,{now:901000}),/data-gps-continuity role="status" >Position GPS non actualisée · dernier point il y a 15 min/);
  assert.match(SharedCoachingCockpit({...who,trackingState:'paused'},state,{now:999999}),hidden);
 }
 assert.match(SharedCoachingCockpit({...p,role:'driver'},{...state,lastGpsAt:900500},{now:901000}),hidden);
 assert.match(SharedCoachingCockpit({...p,search:null},state,{now:901000}),hidden);
 const laying={...p,phase:'LAYING',role:'traceur',poseRecorder:'traceur',pose:track};
 assert.match(SharedCoachingCockpit(laying,state,{now:900999}),hidden);
 assert.match(SharedCoachingCockpit(laying,state,{now:901000}),/dernier point il y a 15 min/);
 assert.equal(coachingGpsAlert({...p,phase:'DEBRIEF'},state,901000),'');
 assert.equal(coachingGpsAlert({...p,trackingState:'paused'},state,901000),'');
 assert.equal(coachingGpsAlert({...p,search:{segments:[[{timestamp:901000}]]}},state,901100),'');
 const opsScreen=OperationalGpsScreen({gpsTrack:track,id:'s',events:[],dogName:'Test',trackingState:'active',status:'En cours',trackingElapsedMs:5000},state);
 assert.match(opsScreen,/data-ops-gps-status>GPS repris/);
});
test('Returning to a session waits for a new read even if a previous request is still in flight',async()=>{
 let release,count=0;
 const wait=new Promise(resolve=>{release=resolve;});
 const client={auth:{getSession:async()=>({data:{session:{user:{id:'u'}}}})}};
 const transport=createCoachingRemoteTransport({client,sessionId:'s',request:async()=>{
  const version=++count;if(version===1)await wait;
  return Response.json({projection:{id:'s',version,phase:version===1?'LAYING':'DEBRIEF'}});
 }});
 const old=transport.getProjection(),fresh=transport.checkAfterReturn();
 release();assert.equal((await old).projection.phase,'LAYING');
 assert.equal((await fresh).projection.phase,'DEBRIEF');
});
test('A denied watch does not restart when switching apps again',async()=>{
 const d=device();let fail;
 const statuses=[];
 d.navigator.geolocation.watchPosition=(fn,error)=>{d.watches.push(fn);fail=error;return d.watches.length;};
 const sensor=createGpsSensor({...d,canResume:()=>true,onStatus:value=>statuses.push(value)});
 sensor.start();await d.hide();await d.back();fail({code:1});
 await d.hide();await d.back();
 assert.equal(statuses.at(-1),'denied');
 assert.equal(sensor.running(),false);assert.equal(d.watches.length,2);
});

for(const phase of ['LAYING','SEARCH_RUNNING'])test(phase+' offline fixes refresh only the recorder’s 15 minute banner',async t=>{
 const x=await coaching(t,phase),at=Date.now();
 x.navigator.onLine=false;
 const track={segments:[[{timestamp:at-1000000}]]};
 const p={...x.c.view().projection,pose:track,search:track};
 assert.match(coachingGpsAlert(p,x.c.view(),at),/Position GPS/);
 x.watches[0](fix(at));await x.c.flush();
 assert.equal(x.c.lastGpsAt(),at);
 assert.equal(coachingGpsAlert(p,x.c.view(),at+899999),'');
 assert.match(coachingGpsAlert(p,x.c.view(),at+900000),/15 min/);
 assert.match(coachingGpsAlert({...p,role:'observer'},x.c.view(),at),/Position GPS/);
 assert.equal(x.batches.length,0);
});
