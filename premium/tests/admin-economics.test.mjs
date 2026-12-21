import test from 'node:test';
import assert from 'node:assert/strict';
import {videoStats,budgetSummary,simulate,video} from '../src/admin-economics.mjs';
test('watching never consumes broadcast allowance and extra time changes only the reference',()=>{
 const stats=videoStats({weekly:30,sent:30,watched:500,bonus:60,audience:120});
 assert.equal(stats.remaining,90);
 assert.ok(Math.abs(stats.cost-.1344)<.00001);
 assert.equal(videoStats({weekly:600,unlimited:true}).ratio,0);
});
test('fixed fees counted once, missing reports distinct from zero',()=>{
 const h={sampled:'2026-04-15T10:00:00Z',budget:[{updated:'2026-04-10',provider:'LiveKit',spend:60,fixed:50,ceiling:70}]};
 const b=budgetSummary(h);assert.equal(b.count,1);assert.equal(b.total,80);assert.equal(b.rows[2].status,'Alerte 85 %');
});
test('paid subscriptions only, rounded break-even, loss-making price',()=>{
 const p={price:6,paid:3,tax:20,fees:0,flat:.25,cost:10,fx:1};
 assert.equal(simulate(p).minimum,3);assert.equal(simulate(p).balance,4.25);
 assert.equal(simulate({...p,price:0}).minimum,null);
});
test('distinguish unavailable tracking from zero use',()=>{
 assert.match(video({hub:{}}),/attente/);
});

test('weekly alert counts only broadcasting and resets independently of monthly reporting',()=>{
 assert.equal(videoStats({weekly:60,watched:600}).ratio,1);
 assert.equal(videoStats({weekly:75}).remaining,0);
 assert.equal(videoStats({sent:200,watched:300}).remaining,60);
 assert.equal(videoStats({weekly:60,bonus:30}).remaining,30);
});
