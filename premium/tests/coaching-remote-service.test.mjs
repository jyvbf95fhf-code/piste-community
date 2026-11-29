import {test} from 'node:test';import assert from 'node:assert/strict';
const api=await import('../src/server/coaching-service.mjs').catch(()=>({}));
const now=Date.parse('2026-10-15T06:00:00Z');
const actors=[{id:'tracer',name:'Traceur'},{id:'driver',name:'Conducteur'},{id:'coach',name:'Coach'},{id:'observer',name:'Observateur'}];
function setup(mode='normal'){const s=api.createRemoteSession({id:'s1',owner:actors[0],role:'traceur',mode,dogName:'Nox',now});for(const [role,person] of [['driver',actors[1]],['coach',actors[2]],['observer',actors[3]]])api.joinRemoteSession(s,person,role);return s;}
function command(s,userId,type,payload={},time=now){return api.reduceRemoteSession(s,{userId,type,payload,now:time});}
const fix=(time=now,lat=48)=>({timestamp:time,coords:{latitude:lat,longitude:7.1112223,accuracy:5}});
test('session starts without fictitious geometry, rejects unknown role and outsider',()=>{assert.equal(typeof api.createRemoteSession,'function');const s=setup();assert.equal(s.search.phase,'PREPARATION');assert.deepEqual(s.preparation.points,{});assert.throws(()=>command(s,'outsider','start-pose',{fix:fix()}));assert.throws(()=>command(s,'driver','start-pose',{fix:fix()}));assert.throws(()=>api.joinRemoteSession(s,{id:'evil'},'admin'));});
for(const mode of ['normal','simple_blind','full_blind'])test(`${mode}: existing GPS lifecycle, masks and debrief release`,()=>{let s=setup(mode);s=command(s,'tracer','start-pose',{fix:fix()});assert.equal(s.search.phase,'LAYING');s=command(s,'tracer','gps-batch',{kind:'pose',points:[{...fix(now+5000,48.001),segmentId:'one',sequence:1}]},now+5000);s=command(s,'tracer','finish-pose',{},now+6000);s=command(s,'tracer','in-place',{},now+7000);assert.equal(s.search.phase,'SEARCH_READY');if(mode==='full_blind'){
 const coach=api.projectRemoteSession(s,'coach',now+7000);
 assert.ok(coach.pose);
 assert.equal(coach.search,null);
 assert.equal(api.projectRemoteSession(s,'driver',now+7000).pose,null);
} s=command(s,'driver','start-search',{fix:fix(now+8000,48.0002)},now+8000);for(const a of actors){const p=api.projectRemoteSession(s,a.id,now+9000),raw=JSON.stringify(p);const poseAllowed=mode==='normal'||a.id==='tracer'||a.id==='coach'||mode==='simple_blind'&&a.id!=='driver';assert.equal(p.pose!==null,poseAllowed);if(!poseAllowed)assert.doesNotMatch(raw,/48\.001/);if(mode==='full_blind'&&a.id==='observer')assert.equal(p.search,null);}s=command(s,'driver','pause-search',{},now+10000);s=command(s,'driver','gps-batch',{kind:'search',points:[{...fix(now+11000,48.0003),segmentId:'one',sequence:1}]},now+11000);assert.equal(s.search.gpsSearch.segments.flat().at(-1).trackingState,'paused');s=command(s,'driver','resume-search',{},now+12000);s=command(s,'driver','finish-search',{},now+13000);assert.equal(s.search.phase,'DEBRIEF');for(const a of actors)assert.ok(api.projectRemoteSession(s,a.id,now+14000).pose);assert.throws(()=>command(s,'driver','gps-batch',{kind:'search',points:[fix()]}));});
test('batches reject untrusted metrics and preserve acquisition gaps and monotone sequence',()=>{let s=command(setup(),'tracer','start-pose',{fix:fix()});assert.throws(()=>command(s,'tracer','gps-batch',{kind:'pose',points:Array(61).fill(fix())}));assert.throws(()=>command(s,'tracer','gps-batch',{kind:'pose',points:[{...fix(now+1000),sequence:1,segmentId:'x'}],actorId:'driver'}));s=command(s,'tracer','gps-batch',{kind:'pose',points:[{...fix(now+1000),sequence:1,segmentId:'x'}]},now+1000);assert.throws(()=>command(s,'tracer','gps-batch',{kind:'pose',points:[{...fix(now+2000),sequence:1,segmentId:'x'}]},now+2000));s=command(s,'tracer','gps-batch',{kind:'pose',points:[{...fix(now+30000,48.1),sequence:2,segmentId:'new'}]},now+30000);assert.equal(s.tracer.gpsPose.segments.length,3);assert.equal(s.tracer.gpsPose.distanceM,0);});
test('non-recording roles never receive another recorder sequence',()=>{let s=command(setup('full_blind'),'tracer','start-pose',{fix:fix()});s=command(s,'tracer','finish-pose',{},now+1000);s=command(s,'tracer','in-place',{},now+2000);s=command(s,'driver','start-search',{fix:fix(now+3000)},now+3000);s=command(s,'driver','gps-batch',{kind:'search',points:[{...fix(now+4000),sequence:123,segmentId:'x'}]},now+4000);assert.equal(api.projectRemoteSession(s,'driver').recorderSequence,123);for(const id of ['coach','observer'])assert.equal(api.projectRemoteSession(s,id).recorderSequence,0);});
test('start fix stays connected to the first continuous GPS batch',()=>{let s=command(setup(),'tracer','start-pose',{fix:fix(),segmentId:'continuous'});s=command(s,'tracer','gps-batch',{kind:'pose',points:[{...fix(now+1000,48.0001),capturedAt:now+1000,sequence:1,segmentId:'continuous'}]},now+1000);assert.equal(s.tracer.gpsPose.segments.length,1);assert.equal(s.tracer.gpsPose.segments[0].length,2);assert.ok(s.tracer.gpsPose.distanceM>10);});
test('historical weather follows recorder rights and blind visibility',()=>{const weather={source:'Open-Meteo',provenance:'estimated',fetchedAt:now,observedAt:now,temperature_c:10,humidity_pct:80,wind_speed_kmh:12,wind_direction_deg:220};let s=command(setup('full_blind'),'tracer','start-pose',{fix:fix()});assert.throws(()=>command(s,'observer','capture-weather',{kind:'pose',weather}));s=command(s,'tracer','capture-weather',{kind:'pose',weather});assert.equal(api.projectRemoteSession(s,'tracer',now).weatherHistory.length,1);assert.deepEqual(api.projectRemoteSession(s,'driver',now).weatherHistory,[]);assert.deepEqual(api.projectRemoteSession(s,'coach',now).weatherHistory,[]);assert.throws(()=>command(s,'tracer','capture-weather',{kind:'pose',weather:{...weather,observedAt:now-86400000}}));});
test('briefing photos and text remain private to authorized blind roles before debrief',()=>{let s=setup('full_blind');s=command(s,'tracer','save-briefing',{text:'Point confidentiel',photos:['data:image/jpeg;base64,AAAA']});assert.equal(api.projectRemoteSession(s,'tracer',now).briefing.text,'Point confidentiel');assert.equal(api.projectRemoteSession(s,'driver',now).briefing,null);assert.equal(api.projectRemoteSession(s,'coach',now).briefing,null);assert.throws(()=>command(s,'driver','save-briefing',{text:'x',photos:[]}));assert.throws(()=>command(s,'tracer','save-briefing',{text:'x',photos:['data:image/svg+xml;base64,AAAA']}));s=command(s,'tracer','start-pose',{fix:fix()});assert.throws(()=>command(s,'tracer','save-briefing',{text:'late',photos:[]}));});

for(const mode of ['normal','simple_blind','full_blind'])test(`${mode}: owner ends only observer broadcast; recording continues and repeat retains timestamp`,()=>{
 const initial=command(setup(mode),'tracer','start-pose',{fix:fix()});const before=structuredClone(initial);
 for(const id of ['driver','coach','observer','outsider'])assert.throws(()=>command(initial,id,'end-live'),{status:403});
 const ended=command(initial,'tracer','end-live');assert.deepEqual(initial,before);assert.deepEqual(ended,{...before,liveEndedAt:now,version:before.version+1});
 const repeated=command(ended,'tracer','end-live',{},now+1000);assert.deepEqual(repeated,{...ended,version:ended.version+1});assert.throws(()=>command(ended,'driver','end-live'),{status:403});
 const continued=command(ended,'tracer','gps-batch',{kind:'pose',points:[{...fix(now+1000),sequence:1,segmentId:'start'}]},now+1000);assert.equal(continued.search.phase,'LAYING');assert.equal(continued.liveEndedAt,now);assert.equal(continued.tracer.gpsPose.segments.flat().length,2);
});

test('Coach Normal shares only the GPS photo marker with the driver',()=>{
 const photo={id:crypto.randomUUID(),createdAt:now,point:{...fix().coords,timestamp:now},blob:'never stored'};
 assert.throws(()=>command(setup(),'tracer','mark-traceur-photo',photo));
 let state=command(setup(),'tracer','start-pose',{fix:fix()});
 assert.throws(()=>command(state,'driver','mark-traceur-photo',photo),{status:403});
 assert.throws(()=>command(state,'tracer','mark-traceur-photo',{...photo,point:{...photo.point,latitude:91}}));
 state=command(state,'tracer','mark-traceur-photo',photo);
 state=command(state,'tracer','mark-traceur-photo',photo);
 state=command(state,'tracer','finish-pose');
 const [marker,...duplicates]=api.projectRemoteSession(state,'driver').traceurPhotoMarkers;
 assert.deepEqual(marker,{id:photo.id,type:'traceur-photo',createdAt:now,point:{space:'wgs84',...fix().coords}});
 assert.deepEqual(duplicates,[]);
 for(const actor of ['coach','observer'])assert.deepEqual(api.projectRemoteSession(state,actor).traceurPhotoMarkers,[]);
 for(const mode of ['simple_blind','full_blind']){
  const blind=command(setup(mode),'tracer','start-pose',{fix:fix()});
  assert.throws(()=>command(blind,'tracer','mark-traceur-photo',photo));
  blind.traceurPhotoMarkers=[marker];
  assert.deepEqual(api.projectRemoteSession(blind,'driver').traceurPhotoMarkers,[]);
 }
});

test('pending preparation shows the route only to eligible roles and gives the blind driver just the departure',()=>{
 for(const mode of ['normal','simple_blind','full_blind']){
  const s=setup(mode);
  s.session.traceType='prepared';
  s.referenceProposal={authorId:'tracer',reference:{name:'Secret',geometry:{points:[{x:7,y:48},{x:7.321,y:48.432}]}}};
  const d=api.projectRemoteSession(s,'driver');
  const c=api.projectRemoteSession(s,'coach');
  assert.equal(Boolean(d.referenceProposal),mode==='normal');
  assert.equal(Boolean(c.referenceProposal),mode!=='full_blind');
  assert.deepEqual(d.referenceStart,mode==='simple_blind'?{latitude:48,longitude:7}:null);
  if(mode!=='normal')assert.doesNotMatch(JSON.stringify(d),/7\.321|48\.432|Secret/);
 }
});

test('all Coaching participants receive only the shared departure locator in blind mode',()=>{
 let state=setup('full_blind');
 state=command(state,'coach','set-rendezvous',{latitude:47.9,longitude:7.1});
 assert.throws(()=>command(state,'driver','set-rendezvous',{latitude:48,longitude:7}));
 for(const {id} of actors)assert.deepEqual(api.projectRemoteSession(state,id).departure,{latitude:47.9,longitude:7.1,kind:'rendezvous'});
 state=command(state,'tracer','start-pose',{fix:fix()});
 const driver=api.projectRemoteSession(state,'driver');
 assert.equal(driver.pose,null);
 assert.deepEqual(driver.departure,{latitude:48,longitude:7.1112223,kind:'departure'});
});
