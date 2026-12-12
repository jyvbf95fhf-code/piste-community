import test from 'node:test';
import assert from 'node:assert/strict';
import {buildRealJumolfLearning} from '../src/jumolf-real-learning.mjs';
import {JumolfRealLearningScreen} from '../src/jumolf-real-learning-screen.mjs';
import {createSmartTrackController} from '../src/track-smart-controller.mjs';
import {generateSmartTracks} from '../src/track-smart-engine.mjs';
const consents={dog_history:true,gps:true,session_comparison:true,ai_analysis:true};
function session(n,length=800){
 const iso=i=>new Date(Date.UTC(2026,0,n,12,0,i*5)).toISOString();
 const path=Array.from({length:101},(_,i)=>({x:7,y:48+length*i/100/111195,timestamp:iso(i),space:'wgs84',accuracy:5}));
 return {id:'s'+n,dogId:'d',handlerId:'h',dataOrigin:'account',kind:'coaching',mode:'normal',status:'ARCHIVED',startedAt:iso(0),title:'Exercice '+n,
 referenceTrace:path,trace:path,trackAge:{seconds:2700},events:n===1?[]:[{type:'Rupture',timestamp:iso(30)}],metrics:{distanceM:length,durationSeconds:500}};
}
const three=[session(1,750),session(2),session(3,840)];
const report=(s=three,options={})=>buildRealJumolfLearning('d',s,{consents,level:'consolidation',...options});
const first=(...args)=>report(...args).recommendations[0];
test('Exercice traçable et délai médian, aucune assimilation de journal vide à zéro',()=>{
 const r=first();
 assert.match(r.pairSummary,/2 avec rupture signalée et 1 sans information/);
 assert.equal(r.adaptation.generator.distanceKm,.8);
 assert.equal(r.adaptation.generator.skill,'continuity');
 assert.match(r.protocol.preparation[0],/45 min/);
 assert.deepEqual(r.evidence.map(e=>e.sessionId),['s3','s2','s1']);
 assert.equal(first(three,{level:'initiation'}).adaptation.generator.distanceKm,.3);
 const page=JumolfRealLearningScreen({route:{type:'exercises'},dogs:[{id:'d',name:'Test'}],dog:{id:'d',name:'Test'},report:report(),canPrepare:true});
 assert.match(page,/Priorité du binôme/);
 assert.match(page,/800 m/);
 assert.match(page,/prepare-next-training/);
});
test('Aucune généralisation entre équipes, modes, délais, doublons, OPS ou démonstrations',()=>{
 for(const patch of [{handlerId:'x'},{handlerId:null},{mode:'simple_blind'},{kind:'operational'},{demo:true},{synthetic:true},{dogId:'z'},{trackAge:{seconds:600}},{id:'s2'},{startedAt:three[1].startedAt},{referenceTrace:session(4,200).referenceTrace}]){
  assert.ok(!first([...three.slice(0,2),{...three[2],...patch}])?.pairSummary);
 }
 const four=[...three,{...session(4),handlerId:'x'}];
 assert.ok(!first(four).pairSummary);
 assert.ok(first(four,{handlerId:'h'}).pairSummary);
});
test('Permissions réévaluées et ruptures de trace respectées',()=>{
 for(const k of Object.keys(consents))assert.ok(!first(three,{consents:{...consents,[k]:false}})?.pairSummary);
 const sessions=structuredClone(three);
 sessions[1].referenceTrace[30].breakBefore=true;
 assert.ok(!first(sessions).pairSummary);
});
test('Générateur Premium : le profil précédent ne doit pas écraser la distance personnalisée',()=>{
 const ctrl=createSmartTrackController({});
 ctrl.setOptions({objective:'urban'});
 ctrl.setOptions(first().adaptation.generator);
 assert.equal(ctrl.view().objective,'free');
 assert.equal(ctrl.view().distanceKm,.8);
 const nodes=Array.from({length:21},(_,i)=>({type:'node',id:i+1,lat:48+i*50/111195,lon:7}));
 const ways=[{type:'way',id:42,tags:{highway:'path',surface:'grass'},nodes:nodes.map(n=>n.id)}];
 const proposals=generateSmartTracks({elements:[...nodes,...ways]},{...first().adaptation.generator,commune:{code:'68066',center:[7,48],name:'Test'}});
 assert.ok(proposals.length>0);
 assert.ok(proposals[0].coordinates.length>=2);
});
test('Régularité quand les signalements sont insuffisants, pas de diagnostic',()=>{
 const sessions=three.map(s=>({...s,events:[]}));
 assert.equal(first(sessions).adaptation.generator.skill,'regularity');
 assert.ok(!first(three,{skill:'surfaces'}).pairSummary);
});
