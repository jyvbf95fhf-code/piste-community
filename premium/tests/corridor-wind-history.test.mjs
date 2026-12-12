import test from 'node:test';
import assert from 'node:assert/strict';
import {buildGpsCorridor} from '../src/coaching-corridor-model.mjs';
import {selectCorridorWeather} from '../src/session-weather-history.mjs';
import {coachingCorridorReview} from '../src/coaching-corridor-review.mjs';
import {createGpsCorridorController} from '../src/coaching-corridor-controller.mjs';
const start=1760000000000, at=m=>start+m*60000;
const point=m=>({latitude:48+m/60000,longitude:7,accuracy:4,timestamp:at(m)});
const pose={segments:[[point(0),point(60)]]};
const wind=(m,dir,speed=10)=>({source:'Open-Meteo',provenance:'estimated',observedAt:at(m),
 capturedAt:at(m),wind_speed_kmh:speed,wind_direction_deg:dir});
const rows=(...winds)=>winds.map(weather=>({kind:'pose',actorId:'private',weather}));
function calc(history,extra={}){
 const weather=selectCorridorWeather(history,at(60));
 return buildGpsCorridor({pose,weather,now:at(60),allowed:true,...extra});
}
const opposing=rows(wind(0,90),wind(30,270));
test('Un vent stable conserve exactement le calcul existant',()=>{
 const single=calc(rows(wind(30,90))), steady=calc(rows(wind(0,90),wind(30,90)));
 assert.deepEqual(steady.features[0].outerBoundary,single.features[0].outerBoundary);
 assert.equal(steady.features[0].windSummary.samples,2);
});
test('Vents inverses : dérive nette nulle, largeur conservée',()=>{
 const f=calc(opposing).features[0];
 assert.equal(f.geometry.driftM,0);
 assert.equal(f.outerWidthsM[0],25.7);
 assert.equal(f.windSummary.directionDeg,null);
});
test('Moyenne circulaire, durées et vitesses',()=>{
 const north=calc(rows(wind(0,350),wind(30,10))).features[0];
 assert.equal(north.geometry.driftM,187.11);
 assert.ok(Math.abs(north.geometry.downwindBearingDeg-180)<1e-6);
 const weighted=calc(rows(wind(0,90,20),wind(15,270),wind(40,270))).features[0];
 assert.equal(weighted.geometry.driftM,47.5);
 assert.ok(Math.abs(weighted.geometry.downwindBearingDeg-90)<1e-8);
});
test('Pas de comblement des trous, de mélange manuel ou de relevé futur',()=>{
 for(const h of [rows(wind(0,90),wind(31,270)),rows(wind(20,90),wind(40,270)),rows(wind(40,270))]){
  assert.equal(calc(h).features[0].windSummary,null);
 }
 const future=calc([...opposing,...rows(wind(61,90,70))]);
 assert.equal(future.features[0].geometry.driftM,0);
 const manual=calc(opposing,{weather:{...wind(60,0),manual:true,source:'Correction manuelle',windHistory:opposing.map(r=>r.weather)}});
 assert.equal(manual.features[0].geometry.driftM,190);
 assert.equal(manual.features[0].windSummary,null);
 assert.equal(calc(opposing,{allowed:false}).state,'hidden');
});
test('Chaque segment tient compte de son heure de pose',()=>{
 const r=calc(opposing,{pose:{segments:[...pose.segments,[point(30),point(60)]]}});
 assert.equal(r.features[0].geometry.driftM,0);
 assert.equal(r.features[1].geometry.driftM,169.5);
});
test('Débrief autorisé sans identifiant de participant et mode aveugle préservé',()=>{
 const review=mode=>coachingCorridorReview({pose,mode,role:'conducteur',weatherHistory:opposing});
 assert.equal(review('double_blind').weather,null);
 const {weather}=review('normal');
 assert.equal(weather.windHistory.length,2);
 assert.ok(!JSON.stringify(weather).includes('private'));
});
test('La seconde de marge du lecteur ne prolonge pas un vent archivé',()=>{
 const f=calc(opposing,{now:at(60)+1000}).features[0];
 assert.equal(f.geometry.driftM,0);
});
test('Live : historique en mémoire uniquement, correction manuelle prioritaire',async()=>{
 let time=at(1),calls=0;
 const status={},plots=[];
 const root={dataset:{gpsSessionId:'one',gpsCorridorAllowed:'true'},querySelector:q=>q==='[data-corridor-status]'?status:null};
 const L={layerGroup:()=>({addTo(){return this;},clearLayers(){plots.length=0;}}),
  polygon:coords=>({addTo(){plots.push(coords);}})};
 const controller=createGpsCorridorController({root,map:{},L,storage:null,clock:()=>time,
  getSource:()=>({segments:[[point(0),point(1)]]}),automaticAuthorized:true,
  schedule:()=>0,cancel:()=>{},weatherService:{async get(){
   calls++;
   return time<at(30)?wind(0,90):wind(30,270);
  }}});
 for(const m of [1,30,60]){time=at(m);await controller.update();}
 assert.equal(calls,3);
 assert.match(status.textContent,/Vents pondérés/);
 const center=()=>plots[0].reduce((sum,p)=>sum+p[1],0)/plots[0].length;
 assert.ok(Math.abs(center()-7)<.00001);
 controller.correct({wind_direction_deg:90});
 assert.ok(center()<6.999);
 assert.match(status.textContent,/Correction manuelle/);
 controller.dispose();
});
test('Débrief et Live sur les mêmes relevés, sans requête réseau du lecteur',async()=>{
 const status={};
 const root={dataset:{gpsSessionId:'one',gpsCorridorAllowed:'true',gpsCorridorReview:'true',gpsCorridorHistory:JSON.stringify(opposing)},querySelector:q=>q==='[data-corridor-status]'?status:null};
 const L={layerGroup:()=>({addTo(){return this;},clearLayers(){}}),polygon:()=>({addTo(){}})};
 let calls=0;
 const c=createGpsCorridorController({root,map:{},L,storage:null,clock:()=>at(90),getSource:()=>pose,
  automaticAuthorized:true,schedule:()=>0,cancel:()=>{},weatherService:{get(){calls++;}}});
 await c.update();
 assert.equal(calls,0);
 assert.match(status.textContent,/Vents pondérés/);
 c.dispose();
});
