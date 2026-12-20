import assert from 'node:assert/strict';
import test from 'node:test';
import {rehearsal} from '../src/terrain-trial.mjs';
import {ranges} from '../src/ops-departures.mjs';
for(const offset of [0,180])test('Coaching D2 à '+offset+' m',()=>{
 const {view,corridor,retry}=rehearsal(offset);
 assert.equal(view.search.segments.length,2);
 assert.equal(view.restartAvailable,false);
 assert.equal(view.searchActiveMs,120000);
 assert.equal(Math.round(view.search.distanceM),208);
 assert.deepEqual(ranges({...view.search,activeMs:view.searchActiveMs}).map(p=>Math.round(p.distance)),[108,100]);
 assert.throws(retry,/Deuxième départ indisponible/);
 assert.equal(corridor.state,'available');
});
