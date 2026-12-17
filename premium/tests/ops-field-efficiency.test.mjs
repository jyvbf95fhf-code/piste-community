import test from 'node:test';
import assert from 'node:assert/strict';
import {opsFieldDiagnostic} from '../src/operational-gps-screen.mjs';
import {createOperationalMissionStore} from '../src/operational-missions.mjs';
import {createOpsLiveRemote} from '../src/ops-live-remote.mjs';

test('Contrôle OPS avant départ : précision, stockage, signal et réseau',()=>{
 const fresh={status:'fresh',running:true,lastFix:{accuracy:6.1}};
 const check=(patch={},options={})=>opsFieldDiagnostic({...fresh,...patch},{preflight:true,...options});
 assert.deepEqual(check(),{level:'ready',text:'Prêt au départ · GPS ± 7 m'});
 assert.equal(check({lastFix:{accuracy:10}}).level,'ready');
 for(const patch of [{running:false},{lastFix:null},{status:'recovering'},{gpsAlert:'Coupure'},{lastFix:{accuracy:24}},{status:'stale'}])
  assert.equal(check(patch).level,'check');
 assert.match(check({lastFix:{accuracy:24}}).text,/Précision/);
 assert.equal(check({warning:'non confirmé'}).level,'risk');
 assert.equal(check({status:'denied'}).level,'risk');
 const warning=check({},{offline:true,low:true});
 assert.equal(warning.level,'check');assert.match(warning.text,/Hors réseau.*Stockage/);
 assert.equal(opsFieldDiagnostic(fresh).text,'Position GPS disponible');
});

test('Vérifier la diffusion locale sans copier les tracés',()=>{
 const ownerId=crypto.randomUUID(),id=crypto.randomUUID();
 const store=createOperationalMissionStore({ownerId,idFactory:()=>id});
 store.createDraft({dog:{name:'QA',id:'d'},handler:{name:'QA',id:ownerId}});
 store.enableGps(id,ownerId);store.startTracking(id);
 const headers=store.liveHeaders();
 assert.equal(headers.length,1);assert.ok(!('gpsTrack' in headers));
 const remote=createOpsLiveRemote({ownerId,storage:{getItem:()=>null},call:async()=>[]});
 assert.ok(remote.hasActiveBroadcast(headers,()=>({share_live:true}),false));
 assert.ok(!remote.hasActiveBroadcast(headers,()=>({share_live:false}),false));
 headers[0].status='Archivée';assert.equal(store.get(id).status,'En cours');
 remote.dispose();
});

test('20 observateurs OPS : lectures incrémentales, fraîcheur et révocation',async()=>{
 const id=crypto.randomUUID(),start=1760000000000;
 let now=start,version=1,generation=1,allowed=true,draws=0,ended=false;
 const calls={list:0,read:0,notifications:0,invitations:0};
 const clients=Array.from({length:20},()=>createOpsLiveRemote({
  ownerId:crypto.randomUUID(),storage:{getItem:()=>null},clock:()=>now,onChange:()=>draws++,
  call:async body=>{
   calls[body.operation]++;
   if(body.operation==='list')return allowed?[{id,generation,version,closed:ended}]:[];
   if(body.operation!=='read')return [];
   const point={segmentId:'one',sequence:version,latitude:48,longitude:7,accuracy:4,capturedAt:new Date(now).toISOString()};
   return {id,generation,version,closed:ended,lastPositionAt:point.capturedAt,lastSequence:version,points:[point]};
  }
 }));
 const tick=()=>Promise.all(clients.map(c=>c.refresh({auxiliaryInterval:30000})));
 await tick();const track=clients[0].projection(id).gpsTrack;
 for(let i=1;i<12;i++){now+=5000;await tick();}
 assert.deepEqual(calls,{list:240,read:20,notifications:40,invitations:40});
 assert.equal(draws,40);
 for(const c of clients){assert.equal(c.hasActiveBroadcast([],()=>null,false),false);assert.equal(c.hasOpenSessions(),true);}
 assert.equal(clients[0].projection(id).gpsTrack,track);
 now=start+65000;await tick();assert.equal(clients[0].projection(id).activity.state,'disconnected');
 version++;now+=5000;await tick();
 for(const c of clients)assert.equal(c.projection(id).gpsTrack.segments[0].length,2);
 generation++;version=1;now+=5000;await tick();
 for(const c of clients)assert.equal(c.projection(id).gpsTrack.segments[0].length,1);
 ended=true;version++;now+=5000;await tick();
 for(const c of clients)assert.ok(c.projection(id).ended);
 allowed=false;now+=5000;await tick();
 for(const c of clients){assert.equal(c.projection(id),null);c.dispose();}
});

test('Le diagnostic remplace le statut avant départ sans bloquer la commande, puis disparaît',async()=>{
 const {OperationalGpsScreen}=await import('../src/operational-gps-screen.mjs');
 const {operationalMissionView}=await import('../src/operational-views.mjs');
 const ownerId=crypto.randomUUID(),id=crypto.randomUUID();
 const store=createOperationalMissionStore({ownerId,idFactory:()=>id});
 store.createDraft({dog:{name:'QA',id:'d'},handler:{name:'QA',id:ownerId}});
 store.enableGps(id,ownerId);
 const screen=()=>OperationalGpsScreen(operationalMissionView(store.get(id)),{running:true,status:'fresh',lastFix:{accuracy:15}});
 const html=screen();
 assert.match(html,/data-ops-preflight data-level="check">Avant le départ · GPS ± 15 m/);
 assert.match(html,/data-operational-action="start"/);
 assert.equal(html.split('data-ops-gps-status').length,2);
 store.startTracking(id);
 assert.doesNotMatch(screen(),/data-ops-preflight/);
});

test('Une projection incrémentale reste identique à une reconstruction après pauses et nouveaux départs',async()=>{
 const {opsLiveProjection}=await import('../src/ops-live-remote.mjs');
 let row={id:'a',generation:1,points:[]},view=opsLiveProjection(row);
 for(const segmentId of ['0','0','1','d2s2','d2s2','d2s3','d3s4','d3s4']){
  const next={...row,points:[...row.points,{segmentId,latitude:48,longitude:7,accuracy:4,capturedAt:new Date().toISOString()}]};
  const prior=structuredClone(view);
  const updated=opsLiveProjection(next,row,view.gpsTrack);
  assert.deepEqual(updated,opsLiveProjection(next));assert.deepEqual(view,prior);
  row=next;view=updated;
 }
 const reread=structuredClone(row);reread.points[0].latitude=47;
 assert.deepEqual(opsLiveProjection(reread,row,view.gpsTrack),opsLiveProjection(reread));
});
