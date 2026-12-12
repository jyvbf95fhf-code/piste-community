import test from 'node:test';
import assert from 'node:assert/strict';
import {buildGpsCorridor} from '../src/coaching-corridor-model.mjs';

const now = 1760000000000;
const north = 111195, east = north * Math.cos(48 * Math.PI / 180);
const xy = p => [(p.lon-7)*east, (p.lat-48)*north];
const line = [[0,0],[0,100]];
function compute(angle, speed, segments = [line]) {
  const pose = {segments: segments.map(path => path.map(([x,y],i) => ({
    latitude:48+y/north, longitude:7+x/east, accuracy:4, timestamp:now-3600000+i*1000
  })))};
  return buildGpsCorridor({pose, now, allowed:true, weather:{
    wind_direction_deg:angle, wind_speed_kmh:speed, observedAt:now
  }}).features;
}
function area(poly) {
  const pts=poly.map(xy);
  return Math.abs(pts.reduce((a,[x,y],i)=>{
    const [u,v]=pts[(i+1)%pts.length];
    return a+x*v-y*u;
  },0))/2;
}

test('Calme et vent traversier : surface conservée pour toutes les directions',()=>{
  for (const speed of [0,10]) for(let angle=0;angle<=360;angle+=5){
    const [f]=compute(angle,speed);
    assert.equal(f.geometry.driftM,speed*19);
    for(const side of ['inner','outer']){
      const poly=f[side+'Boundary'];
      const expected=100*(f[side+'WidthsM'][0]+f[side+'WidthsM'][1]);
      assert.ok(Math.abs(area(poly)-expected)<expected*.001, angle+'° '+speed+' km/h');
      assert.deepEqual(poly,f.geometry[side+'Boundary']);
    }
    if(!speed) assert.deepEqual(f.outerBoundary,compute(0,0)[0].outerBoundary);
  }
  assert.ok(Math.abs(xy(compute(90,10)[0].centerline[0])[0]+190)<.01);
});

test('Rotation de la piste, angle droit et reprise après arrêt GPS',()=>{
  for(const path of [[[0,0],[100,0]],[[0,0],[60,80]],[[0,0],[0,100],[100,100]],[[0,0],[0,0],[0,100],[0,100]]]){
    const [f]=compute(90,0,[path]);
    const length=path.length===3?200:100;
    assert.ok(Math.abs(area(f.outerBoundary)/length-25.864)<.05);
    assert.equal(f.outerBoundary.length%2,0);
  }
});
test('Demi-tour : extrémité couverte et raccord borné',()=>{
  for(const x of [0,1,-1]){
    const [f]=compute(90,0,[[...line,[x,0]]]);
    const pts=f.outerBoundary.map(xy);
    assert.ok(pts.every(([a,b])=>Math.abs(a)<16 && b<115));
    assert.ok(pts.some(([,b])=>b>110));
    assert.ok(area(f.outerBoundary)>4800);
  }
});
test('Deux segments séparés restent indépendants',()=>{
  const features=compute(0,0,[line,[[500,0],[500,100]]]);
  assert.equal(features.length,2);
  features.forEach((f,i)=>assert.ok(f.outerBoundary.every(p=>Math.abs(xy(p)[0]-500*i)<14)));
});
