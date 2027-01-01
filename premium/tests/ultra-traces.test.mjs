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

import {normalizeTraceStyle,traceStyle} from '../src/ultra-traces.mjs';
test('HD by default, respecting explicit choices and unavailable storage',()=>{
 assert.equal(traceStyle(),'hd');
 for(const value of [null,undefined,'','other'])assert.equal(normalizeTraceStyle(value),'hd');
 for(const value of ['classic','hd','ultra'])assert.equal(normalizeTraceStyle(value),value);
});
