import {gpsDistance,GPS_LIMITS} from './coaching-gps-model.mjs';
import {canineOptions} from './track-canine.mjs';
import {buildAccountJumolfProtocol} from './jumolf-training-plan.mjs';
import {buildAccountJumolfRecommendation,adaptAccountJumolfRecommendations} from './jumolf-recommendations.mjs';

// Editorial choice, not a normative scale. Never increase a user's selected level.
const ranges={initiation:[50,300],consolidation:[300,1000],diversification:[600,2000],operational:[1000,4000]};
const median=values=>{const a=[...values].sort((a,b)=>a-b);return (a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2;};
function lengthOf(trace){
 if(!Array.isArray(trace)||trace.length<2)return null;
 let last,total=0;
 for(const p of trace){
  if(p?.space!=='wgs84'||!Number.isFinite(p.x)||Math.abs(p.x)>180||!Number.isFinite(p.y)||Math.abs(p.y)>90||
   p.breakBefore||p.accuracy>GPS_LIMITS.accuracyM)return null;
  const point={longitude:p.x,latitude:p.y,time:Date.parse(p.timestamp)};
  if(!Number.isFinite(point.time))return null;
  if(last){
   const dt=point.time-last.time;
   if(dt<=0||dt>GPS_LIMITS.gapMs)return null;
   const distance=gpsDistance(last,point);
   if(distance>12*dt/1000+GPS_LIMITS.accuracyM*2)return null;
   total+=distance;
  }
  last=point;
 }
 return total>=49.9&&total<=10000.1?Math.round(total):null;
}
export function pairedTraining(rows,{dogId,consents,level,skill,handlerId,evidence,declarations}){
 if(!consents.dog_history||!consents.session_comparison||!consents.ai_analysis||!consents.gps)return null;
 const eligible=rows.filter(({source:s})=>s.kind==='coaching'&&s.dataOrigin==='account'&&!s.demo&&!s.synthetic&&
  s.handlerId&&s.handlerId!=='unattributed'&&(!handlerId||handlerId===s.handlerId)&&s.id&&s.mode&&
  Number.isFinite(Date.parse(s.startedAt))&&Date.parse(s.startedAt)<=Date.now()&&s.trace?.length>=2);
 if(new Set(eligible.map(r=>r.source.handlerId)).size!==1)return null;
 const seen=new Set(),recent=[];
 for(const r of eligible.sort((a,b)=>Date.parse(b.source.startedAt)-Date.parse(a.source.startedAt))){
  const s=r.source,date=Date.parse(s.startedAt),length=lengthOf(s.referenceTrace);
  if(!length||seen.has(date))continue;
  const age=s.trackAge?.seconds;
  if(age!=null&&(!Number.isFinite(age)||age<0))continue;
  const first=recent[0];
  if(first&&(s.mode!==first.r.source.mode||Math.abs(length-first.length)>first.length*.25||
    (age==null)!=(first.age==null)||age!=null&&Math.abs(age-first.age)>Math.max(300,first.age*.25)))continue;
  recent.push({r,length,age});seen.add(date);
  if(recent.length===8)break;
 }
 if(recent.length<3)return null;
 const marked=recent.filter(({r})=>r.analysis.metrics.ruptures.value>0).length;
 const unknown=recent.filter(({r})=>r.analysis.metrics.ruptures.value==null).length;
 const key=marked>=2?'interruptions':'regularity';
 const focus=key==='interruptions'?'continuity':'regularity';
 if(skill&&skill!==focus)return null;
 const [min,max]=ranges[level],typical=median(recent.map(s=>s.length));
 const target=Math.min(max,Math.max(min,Math.round(typical/10)*10));
 const delay=recent[0].age==null?null:Math.round(median(recent.map(s=>s.age))/60);
 const objective=marked>=2?'Observer les interruptions et les reprises sur un parcours familier.':'Répéter une piste comparable et documenter les interruptions éventuelles.';
 const summary=`Sur ${recent.length} séances du même binôme et du même mode, ${marked} avec rupture signalée et ${unknown} sans information sur les ruptures. Longueur médiane des poses GPS : ${typical} m.`;
 const guidance=`Proposer ${target} m selon le niveau choisi. ${delay===null?'Noter le délai entre la pose et le départ.':'Reprendre si possible le délai médian de '+delay+' min.'} Garder un terrain comparable.`;
 const criterion='Noter chaque rupture et chaque reprise, y compris les aides. Confirmer explicitement une séance sans rupture. Comparer les journaux complets au débrief.';
 const protocol=buildAccountJumolfProtocol(key);
 protocol.preparation.unshift(guidance);
 protocol.criteria.unshift(criterion);
 const rec=buildAccountJumolfRecommendation({dogId,key,title:marked>=2?'Suivre les reprises du binôme':'Répéter une piste de référence',
  objective,protocol,limits:['Distance du téléphone du traceur, sensible au bruit GPS. Un signalement ne permet pas de déduire une cause. Terrain et météo peuvent varier.'],
  evidence:recent.map(({r,length})=>{
   const item=evidence(r,['ruptures','resumptions']);
   item.observations.push({key:'pose_length_m',label:'Longueur GPS de la pose (m)',value:length,provenance:'calculated'});
   return item;
  })});
 const selected=recent[0].r.source.handlerId;
 const [adapted]=adaptAccountJumolfRecommendations([rec],{level,skill,handlerId:selected,declarations});
 adapted.id+=':paired:'+encodeURIComponent(selected)+':'+encodeURIComponent(recent[0].r.source.id);
 adapted.pairSummary=summary;
 adapted.adaptation.why.unshift(summary);
 adapted.adaptation.rule='Médiane de 3 à 8 poses, même conducteur et même mode. Longueur à ±25 % de la dernière pose retenue. Délai voisin ou inconnu pour toutes. Distance arrondie à 10 m et bornée au niveau choisi.';
 adapted.adaptation.generator=canineOptions({...adapted.adaptation.generator,distanceKm:target/1000});
 return adapted;
}
