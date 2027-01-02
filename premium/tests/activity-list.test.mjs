import test from 'node:test';
import assert from 'node:assert/strict';
import {activityKeys,activityKey} from '../src/activity-list.mjs';
import {SessionListScreen} from '../src/sessions-screen.mjs';
import {BottomNavigation} from '../src/components.mjs';
test('activity keys distinguish OPS and coaching, exclude drafts and closed sessions and respect shared closure',()=>{
 const keys=activityKeys([{id:'a',phase:'SEARCH_RUNNING'},{id:'b',phase:'LAYING'}],[{id:'a',phase:'LAYING_WAIT'},{id:'b',phase:'DEBRIEF'},{id:'c',phase:'LEFT'},{id:'d',phase:'ARCHIVED'}],[{id:'a',status:'En cours'},{id:'b',status:'Brouillon'},{id:'c',status:'Terminée'},{id:'d',status:'À compléter'}]);
 assert.deepEqual([...keys],['coaching:a','ops:a','ops:d']);
 assert.ok(keys.has(activityKey({kind:'operational',id:'a'})));
});
test('current tab links to dog history without old history filters',()=>{
 const html=SessionListScreen([],{activeOnly:true,dogId:'one',dogName:'Test'});
 assert.match(html,/href="\/tracks\?dogId=one"/);
 assert.doesNotMatch(html,/data-session-filter=/);
 assert.match(BottomNavigation('/sessions'),/En cours/);
 assert.match(SessionListScreen([],{activeOnly:true}),/Aucune activité en cours/);
});
