import {test} from 'node:test';
import assert from 'node:assert/strict';
import {opsSpeedPauses,opsSpeedSections} from '../src/ops-track-speed.mjs';
import {OperationalMap} from '../src/operational-map.mjs';

const fix=(timestamp,meters)=>({timestamp,latitude:48+meters/111195,longitude:7,accuracy:4});

test('OPS speed uses elapsed time across short windows and leaves GPS gaps open',()=>{
 const segments=[
  [fix(0,0),fix(2000,2),fix(5000,5),fix(10000,14),fix(15000,29)],
  [fix(40000,80),fix(45000,95),fix(65000,120),fix(70000,125)],
  [fix(80000,130),fix(82000,132),fix(83000,230),fix(88000,235)]
 ];
 const sections=opsSpeedSections(segments);
 assert.deepEqual(sections.map(item=>item.speed===null?null:Math.round(item.speed*10)/10),[3.6,6.5,10.8,10.8,3.6,null,3.6]);
 assert.deepEqual(sections[3].points,segments[1].slice(0,2).map(p=>[p.latitude,p.longitude]));
 assert.deepEqual(sections[4].points,segments[1].slice(2).map(p=>[p.latitude,p.longitude]));
 assert.deepEqual(opsSpeedPauses(segments,[{at:16000,duration:5000},{at:35000,duration:5000}]),[
  {point:[segments[0][4].latitude,7],duration:5000}
 ]);
});

test('only stopped OPS GPS routes with geometry offer the speed toggle',()=>{
 const gpsTrack={provenance:'device-geolocation',sessionId:'ops:test',phase:'finished',segments:[[fix(0,0),fix(5000,10)]]};
 const view={id:'test',trackingState:'stopped',gpsTrack,pauseObservations:[
  {classification:'manual_pause',detectedAt:6000,duration:9000},
  {classification:'signal_loss',detectedAt:18000,duration:10000}
 ]};
 const html=OperationalMap(view);
 assert.match(html,/data-gps-speed="[^"]*6000[^"]*" aria-pressed="false">Vitesse/);
 assert.doesNotMatch(html,/18000/);
 assert.doesNotMatch(OperationalMap({...view,trackingState:'active'}),/data-gps-speed/);
 assert.doesNotMatch(OperationalMap({...view,gpsTrack:{...gpsTrack,segments:[[fix(0,0)]]}}),/data-gps-speed/);
});
