import test from 'node:test';
import assert from 'node:assert/strict';
import {chevrons} from '../src/ultra-traces.mjs';
test('Ultra · direction marks respect gaps, duplicates and per-line limits',()=>{
 const p={x:0,y:0},q={x:70,y:0};
 assert.equal(chevrons([[p,p,q],[p,q]]),'');
 const marks=chevrons([[p,p,{x:4000,y:0}]]);
 assert.equal(marks.split('M').length-1,10);
 assert.ok(marks.startsWith('M88 -5L94 0L88 5'));
});
