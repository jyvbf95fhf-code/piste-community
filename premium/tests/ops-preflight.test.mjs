import test from 'node:test';
import assert from 'node:assert/strict';
import {capacityRisk,createCapacityMonitor} from '../src/ops-capacity.mjs';
import {previousOperationalDraft} from '../src/operational-views.mjs';
import {matchesOpsCopy} from '../src/persistence-sync.mjs';

test('resume warning considers inactivity, not time since the mission began',()=>{
 const now=new Date('2026-12-13T21:00:00Z'),last=now-6*3600000;
 const row={createdAt:'2026-12-11',trackingStartedAt:last-1000,status:'En cours',trackingState:'active',gpsTrack:{segments:[[{timestamp:last+1}]]}};
 assert.equal(previousOperationalDraft(row,now),null);
 row.gpsTrack.segments[0][0].timestamp=last;
 assert.equal(previousOperationalDraft(row,now).last,last);
 row.trackingState='paused';row.trackingPausedAt=last+50;
 assert.equal(previousOperationalDraft(row,now),null);
 row.trackingPausedAt=last;assert.equal(previousOperationalDraft(row,now).resume,true);
 row.status='Terminée';assert.equal(previousOperationalDraft(row,now),null);
});
test('capacity estimates are throttled, recover, and never require a trial write',async()=>{
 let time=0,calls=0;
 const check=createCapacityMonitor({estimate:async()=>{calls++;if(calls===2)throw Error();return {quota:1e9,usage:9e8};},clock:()=>time});
 assert.deepEqual(await Promise.all([check(0),check(0)]),[true,true]);
 time=59999;assert.ok(await check(0));assert.equal(calls,1);
 time++;assert.equal(await check(0),false);assert.equal(calls,2);
 assert.ok(await check(2097152));assert.equal(capacityRisk({quota:0,usage:0},0),false);
 assert.ok(capacityRisk({quota:2e7,usage:1e7},0));
});
test('closed OPS compares point order, breaks, duration and events across JSON key order',()=>{
 const local={id:'a',kind:'operational',status:'Terminée',trackingState:'stopped',trackingElapsedMs:5,gpsTrack:{segments:[[{timestamp:1,x:0}],[{timestamp:2,x:1}]]},events:[{name:'test'}]};
 const remote=structuredClone(local);remote.gpsTrack.segments[0][0]={x:0,timestamp:1};
 assert.ok(matchesOpsCopy(local,remote));
 for(const update of [r=>r.gpsTrack.segments.reverse(),r=>r.gpsTrack.segments=[r.gpsTrack.segments.flat()],r=>r.trackingElapsedMs++,r=>r.events.pop()]){
  const altered=structuredClone(remote);update(altered);assert.equal(matchesOpsCopy(local,altered),false);
 }
});
