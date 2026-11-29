import test from 'node:test';import assert from 'node:assert/strict';
import {sharedCoachingEntry} from '../src/coaching-shared-entry.mjs';
import {SharedCoachingCockpit} from '../src/coaching-shared-cockpit.mjs';
const points=[{space:'wgs84',x:7.3,y:48.2},{space:'wgs84',x:7.31,y:48.21,incomingMode:'free'}];
const proposal={name:'Parcours organisateur',geometry:{points}};
const p={id:'session',role:'traceur',poseRecorder:'traceur',phase:'PREPARATION',traceType:'prepared',referenceStatus:'required',referenceProposal:{reference:proposal},dog:'Nox',searchActiveMs:null,pose:null,search:null};
test('a Traceur immediately sees the authorized proposal as a planned reference, never as recorded GPS',()=>{const v=sharedCoachingEntry(p);assert.equal(v.reference.name,'Parcours organisateur');assert.equal(v.action,'accept-reference');assert.equal(v.planned.provenance,'prepared-geographic');assert.equal(v.status,'proposed');const html=SharedCoachingCockpit(p,{});assert.match(html,/Parcours organisateur/);assert.match(html,/à valider/);assert.match(html,/data-gps-planned=/);assert.doesNotMatch(html,/data-gps-reference=/);});
test('existing accepted geometry is reused; no selection or mutation is required',()=>{const geometry={provenance:'prepared-geographic',segments:[[{latitude:48.2,longitude:7.3},{latitude:48.21,longitude:7.31}]]};const v=sharedCoachingEntry({...p,reference:{name:'Parcours validé',geometry},referenceStatus:'available',approachPhase:'ready'});assert.equal(v.reference.name,'Parcours validé');assert.equal(v.action,'start-pose');assert.deepEqual(v.planned,geometry);});
test('direct terrain stays ready, missing prepared data stays blocked, other roles never gain proposal geometry',()=>{assert.equal(sharedCoachingEntry({...p,traceType:'direct',referenceStatus:'none',referenceProposal:null}).action,'start-pose');assert.equal(sharedCoachingEntry({...p,referenceProposal:null}).action,'open-session');for(const role of ['driver','coach','observer']){const v=sharedCoachingEntry({...p,role});assert.equal(v.planned,null);assert.notEqual(v.action,'accept-reference');}assert.equal(sharedCoachingEntry({...p,referenceProposal:{reference:{name:'Invalid',geometry:{points:[]}}}}).planned,null);});
test('prepared reference exposes a single departure confirmation before the explicit GPS start',()=>{
 for(const approachPhase of ['needed','approaching','arrived']){
  const v=sharedCoachingEntry({...p,referenceProposal:null,reference:{name:'Validé',geometry:{segments:[]}},referenceStatus:'available',approachPhase});
  assert.equal(v.action,'confirm-departure');assert.match(v.label,/au départ/);
 }
});

test('the waiting map distinguishes a planned route from a masked route',()=>{
 const coach=SharedCoachingCockpit({...p,role:'coach',mode:'simple_blind'});
 assert.match(coach,/Parcours organisateur/);
 assert.match(coach,/data-gps-waiting="En attente du début de la pose"/);
 assert.match(coach,/gps-hud" hidden/);
 const driver=SharedCoachingCockpit({...p,role:'driver',mode:'simple_blind',referenceProposal:null,referenceStart:{latitude:48.2,longitude:7.3}});
 assert.match(driver,/data-gps-waiting="Tracé masqué pendant l’exercice"/);
 assert.match(driver,/departure-only/);
 assert.doesNotMatch(driver,/48\.21|Parcours organisateur/);
});
