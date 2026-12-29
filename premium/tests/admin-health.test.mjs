import test from 'node:test';
import assert from 'node:assert/strict';
import {report,diagnosis,example,trend} from '../src/admin-health.mjs';
import handler,{summarize} from '../api/admin-health.mjs';

const end=Date.UTC(2026,11,22,10);
const row=(n,min=1,pid='test',fn='ops_live_commit')=>({ts:end/1000-min*60,n,pid,fn});
test('Conflicts require two consecutive minutes on same function and process',()=>{
 assert.ok(summarize([row(10,2),row(10)],end).loop);
 assert.ok(!summarize([row(11,3),row(10)],end).loop);
 assert.ok(!summarize([row(11,2,'other'),row(10)],end).loop);
 assert.ok(!summarize([row(11,2,'test','ops_live_read'),row(10)],end).loop);
 assert.equal(summarize([row(120,14)],end).recent,0);
 assert.equal(summarize(null,end),null);
});
test('An isolated conflict stays green, hundred recent events require action',()=>{
 const h=example('ok');h.at=end;h.sampled=new Date(end).toISOString();
 for(const x of Object.values(h.providers))x.at=end;
 h.conflicts=summarize([row(1),row(150,12)],end);
 assert.equal(report(h,end).level,'ok');
 h.conflicts=summarize([row(100)],end);
 assert.equal(report(h,end).level,'bad');
 assert.doesNotMatch(diagnosis(report(h,end)),/test|@|Bearer/);
});
test('Missing readings, stale checks and provider warnings have distinct states',()=>{
 const h=example('ok');assert.equal(report(h).level,'ok');
 h.conflicts=null;assert.equal(report(h).level,'unknown');
 assert.equal(report(h,h.at+120001).level,'unknown');
 assert.equal(report(example('warn')).level,'warn');
 assert.equal(report(example('bad')).level,'bad');
 assert.equal(report(null).level,'unknown');
});
test('No forecast without enough history',()=>{
 const h={bytes:300e6,at:end,limit:500};
 trend(h,[]);assert.equal(h.days,undefined);
 trend(h,[[end-3*86400000,270e6],[end-86400000,290e6]]);assert.equal(h.days,20);
});
test('Unauthenticated requests are denied before any probes',async()=>{
 const res={setHeader(){},status(code){this.code=code;return this;},json(){}};
 await handler({method:'GET',headers:{}},res);assert.equal(res.code,401);
});


import {gpsMetrics} from '../api/admin-health.mjs';
test('GPS health isolates phase, reports backlogs and omits coordinates',()=>{
 const row={captured:end-40000,server_received_at:new Date(end).toISOString(),kind:'pose',pending:'18',errors:'2',coords:{latitude:7}};
 const gps=gpsMetrics([row,{...row,captured:end-1000,pending:'0'}]);
 assert.equal(gps[0].avg,20500);assert.equal(gps[0].max,40000);assert.equal(gps[0].pending,0);
 assert.equal(gps[0].errors,2);assert.ok(!JSON.stringify(gps).includes('latitude'));
 const h=example('ok');
 h.gps=gps.map(g=>({...g,at:h.at,active:true}));
 assert.equal(report(h).level,'ok');
 assert.equal(report(h).history[0].level,'past');
 h.gps[0].lastLag=40000;
 assert.equal(report(h).level,'bad');
 h.gps[0].at-=130000;
 assert.equal(report(h).level,'unknown');
 h.gps[0].active=false;
 assert.equal(report(h).level,'ok');
 assert.match(diagnosis(report(h)),/Incident passé/);
});

import {dailyCredits} from '../api/admin-health.mjs';
test('Daily budgets distinguish an empty UTC day from missing data',()=>{
 assert.equal(dailyCredits(null),null);
 assert.deepEqual(dailyCredits([]).map(x=>[x.used,x.quota_limit]),[[0,3000],[0,2000]]);
 assert.equal(dailyCredits([{provider:'ors',quota_limit:2000,used:142}])[1].used,142);
});
test('Completed pose with a 164 second peak never masks a new incident',()=>{
 const h=example('ok');
 assert.equal(report(h).level,'ok');
 h.conflicts={reason:'missing'};
 assert.equal(report(h).level,'unknown');
 h.home.status=503;
 assert.equal(report(h).level,'bad');
 assert.match(report(h).body,/accueil/i);
});
