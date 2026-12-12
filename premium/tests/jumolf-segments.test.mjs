import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeRealJumolfSnapshot} from '../src/jumolf-real-science.mjs';
import {buildRealJumolfLearning} from '../src/jumolf-real-learning.mjs';
import {buildRexDemo} from '../src/jumolf-rex-data.mjs';

const p=(north,east=0)=>({space:'wgs84',x:7+east/(111195*Math.cos(48*Math.PI/180)),y:48+north/111195});
const line=(n,east=0)=>Array.from({length:n},(_,i)=>p(100*i/(n-1),east));
const consents={gps:true,dog_history:true,ai_analysis:true,session_comparison:true};
const session={id:'s',dogId:'d',handlerId:'h',startedAt:'2026-01-01T10:00:00Z',events:[],kind:'coaching',status:'DEBRIEF',dataOrigin:'account'};
function metrics(trace,referenceTrace,gps=true){
 return analyzeRealJumolfSnapshot({...session,trace,referenceTrace},{consents:{...consents,gps}}).metrics;
}
const mean=(...args)=>metrics(...args).reference_point_mean_m?.value;
const close=(v,n)=>assert.ok(Number.isFinite(v)&&Math.abs(v-n)<.005,String(v)+' vs '+n);

test('Même trajet et parallèle à 5 m, quatre densités de référence',()=>{
 for(const size of [2,6,11,101]) for(const d of [0,5]){
  const m=metrics(line(101,d),line(size));
  close(m.reference_point_mean_m.value,d);
  close(m.reference_point_max_m.value,d);
 }
});
test('Bornes, virage, doublon et ordre inverse',()=>{
 close(mean([p(-5)],line(2)),5);
 close(mean([p(50,50)],[p(0),p(100),p(100,100)]),50);
 close(mean(line(101),[p(100),p(100),p(0)]),0);
});
test('Pas de segment artificiel sur pause, trou temporel ou référence insuffisante',()=>{
 const resume={...p(90),breakBefore:true};
 close(mean([p(50)],[p(0),p(10),resume,p(100)]),40);
 assert.equal(mean([p(50)],[p(0),resume]),null);
 assert.equal(mean([p(50)],[p(0)]),null);
 assert.equal(mean([p(50)],[p(0),p(0)]),null);
 const timed=s=>({...p(s),timestamp:new Date(1760000000000+s*1000).toISOString()});
 assert.equal(mean([p(10)],[timed(0),timed(16)]),null);
 close(mean([p(10)],[timed(0),timed(15)]),0);
});
test('Les grandes séances dépassent le précédent plafond de 250 000 paires',()=>{
 close(mean(line(501),line(500)),0);
 close(mean(line(3001,5),line(3000)),5);
});
test('Confidentialité, données invalides et référence préparée',()=>{
 assert.equal(mean(line(3),line(2),false),null);
 assert.equal(mean([p(10)],[p(0),{...p(15),y:99},p(20)]),null);
 const r=buildRealJumolfLearning('d',[{...session,trace:line(101),plannedReferenceTrace:line(2)}],{consents});
 close(r.longitudinal.series.plannedOffset[0].value,0);
 assert.equal(r.longitudinal.series.plannedOffset[0].method,'nearest-segment-v1');
 assert.ok(buildRexDemo().series.every(s=>Number.isFinite(s.reference_point_mean_m)));
});

import {buildAccountAnalysisSources} from '../src/account-analysis-sources.mjs';
test('Import compte : une coordonnée écartée interrompt aussi la référence préparée',()=>{
 const segments=[[{latitude:48,longitude:7},{latitude:91,longitude:7},{latitude:48.001,longitude:7}]];
 const pose={segments,provenance:'device-geolocation'};
 const sharedSessions=[{id:'one',phase:'DEBRIEF',pose,search:pose,reference:{geometry:{segments,provenance:'prepared-geographic'}}}];
 const [s]=buildAccountAnalysisSources({ownerId:'owner',sharedOwnerId:'owner',sharedSessions}).sessions;
 for(const ref of [s.referenceTrace,s.plannedReferenceTrace]){
  assert.equal(ref[1].breakBefore,true);
  assert.equal(mean([p(50)],ref),null);
 }
});
test('Boucles et croisements : index et parcours exhaustif des segments concordent',()=>{
 const ref=Array.from({length:45},(_,i)=>p(80*Math.sin(i/4),120*Math.sin(i/2)));
 for(let j=0;j<20;j++){
  const q=[p(6*j-50,10*j-100)];
  const exhaustive=Math.min(...ref.slice(1).map((b,i)=>mean(q,[ref[i],b])));
  close(mean(q,ref),exhaustive);
 }
});
