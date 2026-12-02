import test from 'node:test';
import assert from 'node:assert/strict';
import {coachingCameraInUse,validVideoPilotRequest,videoPilotAccess,videoPilotConfig,videoPilotToken} from '../src/server/coaching-video-pilot.mjs';
import {SharedCoachingCockpit} from '../src/coaching-shared-cockpit.mjs';
import {OperationalGpsScreen} from '../src/operational-gps-screen.mjs';
import {JumolfPremiumScreen} from '../src/jumolf-premium-screen.mjs';
import {LiveDetailScreen} from '../src/live-screen.mjs';
import videoHandler from '../api/coaching-video.mjs';
const owner='11111111-1111-4111-8111-111111111111';
const guest='22222222-2222-4222-8222-222222222222';
const id='33333333-3333-4333-8333-333333333333';
const env={VERCEL_ENV:'preview',PISTE_VIDEO_PILOT:'1',PISTE_VIDEO_PUBLISHER_ID:owner,LIVEKIT_URL:'wss://pilot.livekit.cloud',LIVEKIT_API_KEY:'test-key',LIVEKIT_API_SECRET:'test-secret'};
const config=videoPilotConfig(env);
const base={id,mode:'normal',phase:'SEARCH_RUNNING'};
const premiumCockpit=p=>SharedCoachingCockpit(p,{}, {mediaPremium:true});
const plan=(kind,identity,projection)=>({identity,sessionId:id,kind,projection});
test('pilot fails closed outside production and preview or without trusted configuration',()=>{
 assert.ok(config);
 for(const type of ['ops','coaching'])assert.equal(videoPilotConfig({...env,VERCEL_ENV:'production'},type).publisher,owner);
 for(const values of [{VERCEL_ENV:'development'},{PISTE_VIDEO_PILOT:''},{LIVEKIT_API_SECRET:''},{LIVEKIT_URL:'wss://other.example'}]){
  assert.equal(videoPilotConfig({...env,...values}),null);
 }
 assert.equal(videoPilotConfig({...env,PISTE_VIDEO_PUBLISHER_ID:''},'ops'),null);
 assert.equal(videoPilotConfig({...env,PISTE_VIDEO_PUBLISHER_ID:''},'coaching'),null);
});
test('only the pilot in an active driver, coach or observer role can publish',()=>{
 const projection={...base,role:'driver'};
 for(const mode of ['normal','simple_blind','full_blind']){
  for(const role of ['driver','coach','observer']){
   assert.equal(videoPilotAccess(config,owner,plan('camera',owner,{...projection,mode,role})),true);
   assert.equal(videoPilotAccess(config,guest,plan('camera',guest,{...projection,mode,role})),false);
  }
 }
 for(const change of [{role:'traceur'},{role:'observer',readOnly:true},{mode:'invalid'},{phase:'DEBRIEF'},{liveEnded:true},{id:guest}]){
  assert.equal(videoPilotAccess(config,owner,plan('camera',owner,{...projection,...change})),false);
 }
});
test('existing authorized Live spectator gets only a short-lived video subscription token',()=>{
 const projection={...base,role:'observer',readOnly:true};
 assert.equal(videoPilotAccess(config,guest,plan('viewer',guest,projection)),true);
 assert.equal(videoPilotAccess(config,guest,plan('viewer',guest,null)),false);
 assert.equal(videoPilotAccess(config,guest,plan('viewer',guest,{...projection,ended:true})),false);
 const claims=kind=>JSON.parse(Buffer.from(videoPilotToken(config,{...plan(kind,guest,projection),now:100000}).split('.')[1],'base64url'));
 assert.equal(claims('viewer').video.canPublish,false);
 assert.equal(claims('viewer').video.canSubscribe,true);
 assert.equal(claims('viewer').exp,160);
 assert.deepEqual(claims('camera').video.canPublishSources,['camera']);
});
test('traceur viewing requires membership during the search and blind conductors cannot watch through Live',()=>{
 const projection={...base,role:'observer',readOnly:true};
 for(const mode of ['normal','simple_blind','full_blind']){
  const member={...base,mode,role:'traceur'};
  const local={...plan('viewer',guest,member),surface:'session'};
  assert.equal(videoPilotAccess(config,guest,local),true);
  assert.equal(videoPilotAccess(config,guest,{...local,projection:{...member,phase:'LAYING'}}),false);
  assert.equal(videoPilotAccess(config,guest,{...local,projection:{...member,role:'observer'}}),false);
  const live={...plan('viewer',guest,{...projection,mode}),member:{...member,role:'driver'}};
  assert.equal(videoPilotAccess(config,guest,live),mode==='normal');
  assert.equal(videoPilotAccess(config,guest,{...live,member:{...member,phase:'LEFT'}}),false);
 }
 assert.equal(validVideoPilotRequest({sessionId:id,kind:'viewer',action:'join',surface:'session',sessionType:'ops'}),false);
});
test('Coaching cameras share one publisher identity while OPS keeps its separate publisher',async()=>{
 const claims=(identity,sessionType)=>JSON.parse(Buffer.from(videoPilotToken(config,{identity,sessionType,sessionId:id,kind:'camera',generation:1}).split('.')[1],'base64url'));
 const camera=claims(owner,'coaching');
 assert.equal(camera.sub,claims(guest,'coaching').sub);
 assert.equal(claims(owner,'ops').sub,owner);
 const response=(data,options)=>async(url,request)=>{
  assert.equal(url.href,'https://pilot.livekit.cloud/twirp/livekit.RoomService/ListParticipants');
  assert.deepEqual(JSON.parse(request.body),{room:camera.video.room});
  return Response.json(data,options);
 };
 assert.equal(await coachingCameraInUse(config,id,{request:response({code:'not_found'},{status:404})}),false);
 assert.equal(await coachingCameraInUse(config,id,{request:response({participants:[{identity:guest,permission:{canPublish:false}}]})}),false);
 assert.equal(await coachingCameraInUse(config,id,{request:response({participants:[{identity:camera.sub}]})}),true);
 assert.equal(await coachingCameraInUse(config,id,{request:response({participants:[{identity:owner,permission:{canPublish:true}}]})}),true);
 const publication=tracks=>response({participants:[{identity:camera.sub,tracks}]});
 assert.equal(await coachingCameraInUse(config,id,{publishedOnly:true,request:publication([{type:'VIDEO'}])}),true);
 assert.equal(await coachingCameraInUse(config,id,{publishedOnly:true,request:publication([{type:'VIDEO',muted:true},{type:'AUDIO'}])}),false);
 await assert.rejects(coachingCameraInUse(config,id,{request:response({error:'unauthorized'},{status:401})}));
});
test('Coaching shows camera and viewer controls for their corresponding roles',()=>{
 const p={...base,role:'driver',dog:'QA',search:null,pose:null};
 assert.match(premiumCockpit(p),/data-coaching-video="camera"/);
 for(const mode of ['normal','simple_blind','full_blind']){
  assert.match(premiumCockpit({...p,mode}),/data-field-capture/);
  assert.match(premiumCockpit({...p,mode}),/data-coaching-video="camera"/);
  for(const role of ['coach','observer']){
   const html=premiumCockpit({...p,mode,role});
   assert.match(html,/data-coaching-video="camera"/);
   assert.doesNotMatch(html,/data-field-capture/);
  }
  const coach=premiumCockpit({...p,mode,role:'coach'});
  assert.ok(coach.indexOf('data-coaching-video="camera"')<coach.indexOf('class="gps-actions"'));
  assert.equal((coach.match(/data-coaching-video="camera"/g)||[]).length,1);
  const traceur=premiumCockpit({...p,mode,role:'traceur'});
  assert.match(traceur,/data-coaching-video="viewer".*data-video-surface="session"/);
  assert.ok(traceur.indexOf('data-video-surface="session"')<traceur.indexOf('class="gps-actions"'));
  assert.match(SharedCoachingCockpit({...p,role:'traceur',unread:2}),/Messages, 2 non lu\(s\).*coaching-unread-dot/);
  assert.doesNotMatch(SharedCoachingCockpit({...p,role:'traceur',unread:0}),/coaching-unread-dot/);
  assert.doesNotMatch(traceur,/data-coaching-video="camera"/);
 }
 assert.doesNotMatch(premiumCockpit({...p,liveEnded:true}),/data-coaching-video/);
 assert.doesNotMatch(premiumCockpit({...p,phase:'SEARCH_READY'}),/data-field-capture/);
 assert.match(LiveDetailScreen({...base,map:{}}),/data-coaching-video="viewer"/);
 assert.doesNotMatch(LiveDetailScreen({...base,map:{},sessionType:'ops'}),/data-coaching-video/);
});

test('traceur can capture photos only during their own GPS pose in every Coaching mode',()=>{
 for(const mode of ['normal','simple_blind','full_blind']){
  const traceur={...base,mode,role:'traceur',poseRecorder:'traceur',phase:'LAYING',dog:'QA'};
  assert.match(premiumCockpit(traceur),/data-field-capture-mode="photo"/);
  assert.doesNotMatch(premiumCockpit(traceur),/data-coaching-video/);
  assert.doesNotMatch(premiumCockpit({...traceur,phase:'TRACK_FINISHED'}),/data-field-capture/);
  assert.doesNotMatch(premiumCockpit({...traceur,poseRecorder:'driver'}),/data-field-capture/);
 }
});

test('free sessions show the Premium offer without mounting media controls',()=>{
 for(const [role,phase] of [['driver','SEARCH_RUNNING'],['coach','SEARCH_RUNNING'],['observer','SEARCH_RUNNING'],['traceur','SEARCH_RUNNING'],['traceur','LAYING']]){
  const html=SharedCoachingCockpit({...base,role,phase,poseRecorder:'traceur',dog:'QA'});
  assert.match(html,/href="\/jumolf\/premium"/);
  assert.doesNotMatch(html,/data-coaching-video|data-field-capture/);
 }
 const mission={id,dogName:'QA',trackingState:'active',gpsTrack:{sessionId:id,segments:[],distanceM:0},events:[]};
 const free=OperationalGpsScreen(mission,{}, {realMode:true,videoPublicationId:id});
 const paid=OperationalGpsScreen(mission,{}, {realMode:true,videoPublicationId:id,mediaPremium:true});
 assert.match(free,/href="\/jumolf\/premium"/);
 assert.doesNotMatch(free,/data-coaching-video|data-field-capture/);
 assert.match(paid,/data-coaching-video="camera"/);
 assert.match(paid,/data-field-capture/);
 assert.match(JumolfPremiumScreen(),/Caméra en direct, photos et vidéos de terrain/);
 assert.match(JumolfPremiumScreen(),/diffusion en phase pilote/);
});

test('the endpoint distinguishes Coaching team roles from read-only Live contacts',async t=>{
 const additionalKey='PISTE_COACHING_VIDEO_ADDITIONAL_PUBLISHER_ID';
 const opsKey='PISTE_OPS_VIDEO_ADDITIONAL_PUBLISHER_ID';
 const serviceKey='SUPABASE_V2_SERVICE_ROLE_KEY';
 const previousEnv=Object.fromEntries([...Object.keys(env),additionalKey,opsKey,serviceKey].map(key=>[key,process.env[key]]));
 delete process.env[additionalKey];
 delete process.env[opsKey];
 Object.assign(process.env,env);
 t.after(()=>{
  for(const [key,value] of Object.entries(previousEnv)){
   if(value===undefined)delete process.env[key];
   else process.env[key]=value;
  }
 });
 let identity=guest,member=null,liveAllowed=true,cameraBusy=false,premiumActive=true;
 let opsOwner=guest,opsShared=true,opsClosed=false,opsAllowed=true;
 const calls=[];
 t.mock.method(globalThis,'fetch',async(input,options)=>{
  const url=new URL(input);
  if(url.pathname==='/auth/v1/user')return Response.json({id:identity});
  if(url.pathname==='/rest/v1/ops_live_publications'){
   const allowed=url.searchParams.get('owner_id').slice(4,-1).split(',');
   return Response.json(allowed.includes(opsOwner)&&opsShared?[{id}]:[]);
  }
  const {operation}=JSON.parse(options.body);
  calls.push(operation||url.pathname);
  if(operation==='authorize-feature'){
   assert.equal(JSON.parse(options.body).feature,'premium');
   return premiumActive?Response.json({authorized:true}):new Response(null,{status:403});
  }
  if(url.pathname.endsWith('/ops-live')){
   if(!opsAllowed)return new Response(null,{status:403});
   if(operation==='head')return Response.json({result:{id,generation:1,closed:opsClosed,metadata:{state:'En cours'}}});
   if(operation==='list')return Response.json({result:[{id,isOwner:identity===opsOwner,generation:1,closed:false}]});
  }
  if(operation==='read')return member?Response.json({projection:member}):new Response(null,{status:403});
  if(operation==='community-live-read')return liveAllowed
   ?Response.json({projection:{...base,mode:'full_blind',role:'observer',readOnly:true}})
   :new Response(null,{status:403});
  if(url.pathname.endsWith('/ListParticipants'))return Response.json({participants:cameraBusy?[{permission:{canPublish:true}}]:[]});
  throw Error('Unexpected request');
 });
 async function request(kind,surface,action='join',sessionType='coaching'){
  calls.length=0;
  const req={method:'POST',headers:{authorization:'Bearer test'},body:{sessionId:id,sessionType,kind,surface,action}};
  const res={code:200,setHeader(){},status(code){this.code=code;return this;},json(body){return {status:this.code,body};}};
  return videoHandler(req,res);
 }
 assert.deepEqual(await request('camera'),{status:403,body:{error:'Diffusion vidéo non autorisée.',code:'publisher-unavailable'}});
 assert.equal((await request('viewer')).status,200);
 assert.deepEqual(calls,['authorize-feature','read','community-live-read']);
 member={...base,mode:'full_blind',role:'driver'};
 assert.equal((await request('viewer')).status,403);
 member={...base,role:'coach'};
 assert.equal((await request('camera')).status,403);
 identity=owner;
 member=null;
 assert.equal((await request('camera')).status,403);
 for(const role of ['coach','observer']){
  member={...base,role};
  assert.equal((await request('camera')).status,200);
  assert.deepEqual(calls,['authorize-feature','read','/twirp/livekit.RoomService/ListParticipants']);
 }
 cameraBusy=true;
 assert.equal((await request('camera')).status,409);
 assert.equal((await request('camera',undefined,'check')).status,200);
 assert.deepEqual(calls,['authorize-feature','read']);
 identity=guest;
 member={...base,role:'traceur'};
 liveAllowed=false;
 assert.equal((await request('viewer','session')).status,200);
 assert.deepEqual(calls,['authorize-feature','read']);
 assert.deepEqual((await request('viewer','session','check')).body,{available:true,broadcasting:false});
 assert.deepEqual(calls,['authorize-feature','read','/twirp/livekit.RoomService/ListParticipants']);
 premiumActive=false;
 assert.equal((await request('viewer','session')).status,403);
 assert.deepEqual(calls,['authorize-feature']);
 assert.equal((await request('viewer',undefined,'join','ops')).status,403);
 assert.deepEqual(calls,['authorize-feature']);
 identity=owner;
 assert.equal((await request('camera',undefined,'join','ops')).status,403);
 assert.equal((await request('camera')).status,403);
 premiumActive=true;
 identity=guest;
 member={...member,phase:'LAYING'};
 assert.equal((await request('viewer','session')).status,403);
 process.env[additionalKey]=guest;
 member={...base,role:'driver'};
 cameraBusy=false;
 assert.equal((await request('camera')).status,200);
 assert.equal((await request('camera',undefined,'check','ops')).body.code,'publisher-unavailable');
 premiumActive=false;
 assert.equal((await request('camera')).status,403);
 process.env[opsKey]=guest;
 process.env[serviceKey]='mock-service-key';
 premiumActive=true;
 assert.equal((await request('camera',undefined,'join','ops')).status,200);
 identity=owner;
 assert.equal((await request('camera',undefined,'join','ops')).status,403);
 assert.equal((await request('viewer',undefined,'join','ops')).status,200);
 identity=guest;
 assert.equal((await request('viewer',undefined,'join','ops')).status,403);
 identity=owner;
 opsClosed=true;
 assert.equal((await request('viewer',undefined,'join','ops')).status,409);
 opsClosed=false;
 opsShared=false;
 assert.equal((await request('viewer',undefined,'join','ops')).status,403);
 opsShared=true;
 opsAllowed=false;
 assert.notEqual((await request('viewer',undefined,'join','ops')).status,200);
});

test('a second named pilot can publish in Coaching while OPS remains scoped to the original pilot',()=>{
 const secondPilotEnv={...env,VERCEL_ENV:'production',PISTE_COACHING_VIDEO_ADDITIONAL_PUBLISHER_ID:guest};
 const coaching=videoPilotConfig(secondPilotEnv,'coaching');
 const ops=videoPilotConfig(secondPilotEnv,'ops');
 const driver={...base,role:'driver'};
 assert.equal(videoPilotAccess(coaching,owner,plan('camera',owner,driver)),true);
 assert.equal(videoPilotAccess(coaching,guest,plan('camera',guest,driver)),true);
 assert.equal(videoPilotAccess(coaching,guest,plan('camera',guest,{...driver,role:'traceur'})),false);
 assert.equal(videoPilotAccess(coaching,id,plan('camera',id,driver)),false);
 assert.equal(videoPilotAccess(ops,guest,plan('camera',guest,driver)),false);
});

test('the drone preview gives the coach setup access and participants a read-only room token',async()=>{
 const {droneVideoAccess,droneIngressDetails,droneRoom,droneViewerToken}=await import('../src/server/coaching-video-pilot.mjs');
 const ready={...base,phase:'SEARCH_READY',role:'coach'};
 const setup={sessionId:id,kind:'drone-setup',projection:ready};
 assert.equal(droneVideoAccess(config,owner,setup),true);
 assert.equal(droneVideoAccess(config,guest,setup),false);
 assert.equal(droneVideoAccess(config,owner,{...setup,projection:{...ready,mode:'full_blind'}}),false);
 for(const role of ['traceur','observer','coach','driver']){
  assert.equal(droneVideoAccess(config,guest,{...setup,kind:'drone-viewer',projection:{...ready,role}}),role!=='driver');
 }
 assert.equal(droneVideoAccess(config,owner,{...setup,projection:{...ready,phase:'DEBRIEF'}}),false);
 const jwt=droneViewerToken(config,{identity:guest,sessionId:id});
 const {video}=JSON.parse(Buffer.from(jwt.split('.')[1],'base64url'));
 assert.equal(video.room,droneRoom(id));
 assert.equal(video.canPublish,false);
 const {room,address}=await droneIngressDetails(config,id,{request:async(url,request)=>{
  assert.equal(url.pathname,'/twirp/livekit.Ingress/ListIngress');
  assert.equal(JSON.parse(request.body).room_name,droneRoom(id));
  return Response.json({items:[
   {room_name:'other-room',url:'rtmp://other.example/live',stream_key:'other-key'},
   {room_name:droneRoom(id),url:'rtmp://example.test/live/',stream_key:'test-key'}
  ]});
 }});
 assert.equal(room,droneRoom(id));
 assert.equal(address,'rtmp://example.test/live/test-key');
 const html=SharedCoachingCockpit({...ready,dog:'QA'}, {},{mediaPremium:true,droneTrial:true});
 assert.match(html,/data-coaching-video="drone-setup"/);
 assert.doesNotMatch(SharedCoachingCockpit({...ready,dog:'QA'}, {},{mediaPremium:true}),/drone-setup/);
});

test('drone setup creates an RTMP input once and reuses its address for the same session',async()=>{
 const {droneIngressDetails,droneRoom}=await import('../src/server/coaching-video-pilot.mjs');
 const room=droneRoom(id);
 let ingress;
 const calls=[];
 const request=async(url,{body})=>{
  calls.push(url.pathname.split('/').at(-1));
  const parameters=JSON.parse(body);
  assert.equal(parameters.room_name,room);
  if(calls.at(-1)==='ListIngress')return Response.json({items:[
   {room_name:room,input_type:'WHIP_INPUT',url:'https://example.test/whip'},
   ...(ingress?[ingress]:[])
  ]});
  assert.equal(calls.at(-1),'CreateIngress');
  assert.equal(parameters.input_type,'RTMP_INPUT');
  assert.equal(parameters.participant_identity,'drone-dji');
  ingress={room_name:room,input_type:'RTMP_INPUT',url:'rtmps://example.test/live/',stream_key:'test-key'};
  return Response.json(ingress);
 };
 const expected={room,address:'rtmps://example.test/live/test-key'};
 const prepare=()=>droneIngressDetails(config,id,{request});
 assert.deepEqual(await Promise.all([prepare(),prepare()]),[expected,expected]);
 assert.deepEqual(await prepare(),expected);
 assert.deepEqual(calls,['ListIngress','CreateIngress','ListIngress']);
});
