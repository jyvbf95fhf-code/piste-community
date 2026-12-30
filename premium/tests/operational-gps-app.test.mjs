import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createContext,runInContext} from 'node:vm';
import {OperationalScreen} from '../src/operational-screen.mjs';import {operationalMissionView} from '../src/operational-views.mjs';
import {createOperationalMissionStore} from '../src/operational-missions.mjs';import {createOperationalGpsController} from '../src/operational-gps-controller.mjs';import {resolveOperationalRoute,previousOperationalDraft} from '../src/operational-views.mjs';
const source=readFileSync(new URL('../src/app.mjs',import.meta.url),'utf8'),start=source.indexOf(" const operationalAction=event.target.closest('[data-operational-action]');"),end=source.indexOf(' const corridorToggle',start),body=source.slice(start,end);
test('actual application commands connect GPS start pause resume stop to the OPS lifecycle',()=>{
 let now=Date.parse('2026-10-13T18:00:00Z'),callback,closed=0,liveClosed=0,renders=0,oldGpsPaused=0;const store=createOperationalMissionStore({idFactory:()=> 'ops',clock:()=>now,ownerId:'u'});store.createDraft({dog:{id:'d',name:'Ninja'},handler:{id:'h',name:'Conducteur'}});
 const current=()=>({user:{user_id:'u'},mission:store.get('ops'),route:{type:'mission',missionId:'ops'}});
 const opsGps=createOperationalGpsController({getContext:current,getStore:()=>store,clock:()=>now,navigator:{geolocation:{watchPosition:cb=>(callback=cb,1),clearWatch:()=>closed++}},document:{visibilityState:'visible',addEventListener(){},removeEventListener(){}},schedule:()=>1,cancel(){}});
 const vm=createContext({auth:{assurance:'mock'},currentUser:{user_id:'u'},approvedOpsDraftStart:null,previousOperationalDraft:mission=>previousOperationalDraft(mission,new Date(now)),operationalStore:store,opsGps,opsLiveRemote:{endBroadcast:async id=>{assert.equal(id,"ops");liveClosed++;},refresh:async()=>{}},operationalGpsContext:current,operationalUI:{},resolveOperationalRoute,location:{pathname:'/operational/missions/ops'},communityLiveStore:{notifySessionStarted(){}},tracerGps:{pause:()=>oldGpsPaused++},driverGps:{pause:()=>oldGpsPaused++},render:()=>renders++,Toast:message=>{throw Error(message);}});
 runInContext('function click(event){'+body+'}',vm);
 const action=(name,id='ops')=>vm.click({target:{closest:selector=>selector==='[data-operational-action]'?{dataset:{operationalAction:name},closest:key=>key==='.ops-review'?null:({dataset:{operationalMissionId:id}})}:null}});
 try{const entry=OperationalScreen({route:current().route,view:operationalMissionView(current().mission),ui:{allowGps:true}});const entryAction=entry.match(/data-operational-action="([^"]+)"[^>]*>Commencer le pistage/)[1];action(entryAction);assert.equal(store.get('ops').status,'Brouillon');assert.equal(store.get('ops').gpsTrack.distanceM,0);const cockpit=OperationalScreen({route:current().route,view:operationalMissionView(current().mission),ui:{gps:opsGps.view()}});assert.match(cockpit,/data-gps-kind="ops"/);assert.match(cockpit,/Démarrer le pistage/);assert.equal(oldGpsPaused,2);assert.ok(store.get('ops').gpsTrack);action('start');callback({timestamp:now,coords:{latitude:48.29,longitude:7.39,accuracy:5}});now+=5000;action('pause');callback({timestamp:now,coords:{latitude:48.29,longitude:7.4,accuracy:5}});assert.equal(store.get('ops').gpsTrack.segments.flat().length,1);action('resume');now+=1000;callback({timestamp:now,coords:{latitude:48.29,longitude:7.3901,accuracy:5}});assert.equal(store.get('ops').gpsTrack.segments.length,2);action('stop');assert.equal(liveClosed,1);assert.equal(store.get('ops').status,'À compléter');assert.equal(store.get('ops').gpsTrack.phase,'finished');assert.ok(closed);action('complete');assert.equal(store.get('ops').status,'Terminée');action('archive');assert.equal(store.get('ops').status,'Archivée');assert.ok(renders>=7);}finally{opsGps.dispose();}
});

test('an old OPS draft requires a choice before any GPS action',()=>{
 const path='/operational/missions/ops';
 const mission={kind:'operational',id:'ops',ownerUserId:'u',status:'Brouillon',createdAt:'2026-11-28T07:00:00Z',places:{interventionCommune:'Schwindratzheim'}};
 let confirmation, enabled=0, started=0;
 const location={pathname:path},currentUser={user_id:'u'};
 const vm=createContext({location,currentUser,approvedOpsDraftStart:null,previousOperationalDraft:row=>previousOperationalDraft(row,new Date('2026-12-04T12:00:00Z')),
  operationalStore:{get:()=>mission,startTracking(){started++;}},operationalGpsContext:()=>({route:{missionId:'ops'},mission,user:currentUser}),
  resolveOperationalRoute,history:{pushState(_state,_title,next){location.pathname=next;}},ConfirmationDialog:options=>{confirmation=options;},
  opsGps:{activate:()=>enabled++},operationalUI:{},tracerGps:{pause(){}},driverGps:{pause(){}},
  communityLiveStore:{notifySessionStarted(){}},render(){},Toast:message=>{throw Error(message);}});
 runInContext('function click(event){'+body+'}',vm);
 const click=name=>vm.click({target:{closest:()=>({dataset:{operationalAction:name},closest:()=>null})}});
 click('gps-enable');
 assert.match(confirmation.description,/28 novembre 2026.*Schwindratzheim/);
 assert.equal(enabled,0);
 confirmation.onCancel();
 assert.equal(location.pathname,'/operational/new');
 assert.equal(enabled,0);
 location.pathname=path;
 click('gps-enable');
 confirmation.onConfirm();
 assert.equal(enabled,1);
 click('start');
 assert.equal(started,1);
});

test('stale paused mission waits for confirmation and ignores a changed account',()=>{
 const mission={id:'ops',ownerUserId:'u',trackingState:'paused',status:'En cours',createdAt:'2026-12-01',trackingPausedAt:Date.now()-7*3600000};
 const currentUser={user_id:'u'},location={pathname:'/operational/ops'};
 let dialog,resumes=0;
 const vm=createContext({location,currentUser,approvedOpsDraftStart:null,previousOperationalDraft,
  operationalStore:{get:()=>mission,resumeTracking(){resumes++;}},operationalGpsContext:()=>({mission,user:currentUser}),
  resolveOperationalRoute,ConfirmationDialog:options=>{dialog=options;},render(){},Toast:m=>{throw Error(m);}});
 runInContext('function click(event){'+body+'}',vm);
 const click=()=>vm.click({target:{closest:()=>({dataset:{operationalAction:'resume'},closest:()=>({dataset:{operationalMissionId:'ops'}})})}});
 click();assert.equal(resumes,0);assert.match(dialog.title,/Reprendre/);
 currentUser.user_id='other';dialog.onConfirm();assert.equal(resumes,0);
 currentUser.user_id='u';click();dialog.onConfirm();assert.equal(resumes,1);
});
