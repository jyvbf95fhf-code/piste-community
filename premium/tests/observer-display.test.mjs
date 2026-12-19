import test from 'node:test';
import assert from 'node:assert/strict';
import {modeName,observerStats} from '../src/coaching-observer.mjs';
const p={role:'observer',mode:'simple_blind',phase:'SEARCH_RUNNING',pose:{distanceM:1470},trackFinishedAt:'2026-01-01T10:00:00Z',search:{distanceM:430,startedAt:Date.parse('2026-01-01T10:42:00Z')},searchActiveMs:61000,trackingState:'active'};
test('Observer sees separate distances, delay frozen at departure and active clock',()=>{
 const html=observerStats(p,{projectionAt:1000},4000);
 for(const v of ['1,47 km','430 m','00:42:00','00:01:04'])assert.ok(html.includes(v));
 assert.match(observerStats({...p,trackingState:'paused'},{projectionAt:1000},4000),/00:01:01/);
});
test('Waiting delay progresses independently of the search',()=>{
 const html=observerStats({...p,phase:'SEARCH_READY'},{},Date.parse('2026-01-01T10:10:01Z'));
 assert.match(html,/00:10:01/);assert.doesNotMatch(html,/430 m/);
});
test('Restricted or missing observations never invent GPS values',()=>{
 assert.doesNotMatch(observerStats({...p,mode:'full_blind'}),/km|430|42:00/);
 assert.doesNotMatch(observerStats({...p,pose:null,search:null}),/0 m|00:42/);
 assert.equal(observerStats({...p,role:'driver'}),'');
});
test('All four modes are distinguished without exposing assist settings',()=>{
 assert.deepEqual([{mode:'normal'},p,{mode:'full_blind'},{mode:'full_blind',assistedMode:true}].map(modeName),['Normal','Simple aveugle','Double aveugle','Double aveugle assisté']);
});