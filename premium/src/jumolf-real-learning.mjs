import {pairedTraining} from './jumolf-paired-training.mjs';
import {readSearchOutcome} from './search-outcome.mjs';
import {isLoboDemoSource} from './lobo-demo-data.mjs';
// Lot B consumes only current authorized projections. No journal/cloud writes.
import {analyzeRealJumolfSnapshot,buildRealJumolfProfile,analyzeJumolfDemoSnapshot,buildJumolfDemoProfile} from './jumolf-real-science.mjs';
import {applyJumolfSourceConsents} from './jumolf-consent.mjs';
import {buildAccountJumolfRecommendation,adaptAccountJumolfRecommendations} from './jumolf-recommendations.mjs';
import {buildAccountJumolfProtocol} from './jumolf-training-plan.mjs';
import {buildAccountJumolfProgress,buildAccountLongitudinalProgress,summarizeAccountJumolfProgress} from './jumolf-progress-tracker.mjs';
const finite=n=>Number.isFinite(n)&&n>=0;
export const realLearningMetricLabels={ruptures:'Signalements de rupture',resumptions:'Signalements de reprise',reference_point_mean_m:'Écart moyen au tracé GPS de référence',reference_point_max_m:'Écart maximal au tracé GPS de référence',average_lateral_offset_m:'Écart latéral moyen fourni',max_lateral_offset_m:'Écart latéral maximal fourni',traveled_distance_m:'Distance de recherche',duration_seconds:'Durée active de recherche',track_age:'Âge de piste'};
const limits=['Proposition par règle descriptive, pas un diagnostic olfactif ni une prescription validée.','Les signalements sont des observations enregistrées ; leurs causes restent inconnues.','Les données GPS décrivent le téléphone, avec leurs erreurs et coupures.','Une séance suggérée ou préparée ne vaut pas exercice réalisé.','Aucun effet de l’exercice sur le chien n’est démontré.'];
export function buildRealJumolfLearning(dogId,sources=[],options={}){
 return buildDocumentedLearning(dogId,sources,options);
}
// Fictional history has a separate constrained entry point; account sources are never relabeled.
export function buildJumolfDemoLearning(dogId,sources=[],options={}){
 const permitted=sources.filter(s=>isLoboDemoSource(s)||s?.dataOrigin==='demo'&&s.synthetic===true&&s.demo===true&&String(s.id).startsWith('rex-demo:history:')&&s.kind==='coaching'&&s.status==='ARCHIVED');
 const result=buildDocumentedLearning(dogId,permitted,options,true);
 result.dataOrigin='demo';result.synthetic=true;
 result.reason=result.history.length?'Observations calculées sur un historique entièrement fictif ; exercices suggérés, sans réalisation implicite.':'Données fictives insuffisantes pour personnaliser une proposition.';
 for(const rec of result.recommendations){rec.id=rec.id.startsWith('demo:')?rec.id:'demo:'+rec.id;rec.dataOrigin='demo';rec.synthetic=true;rec.linkedSessions=[];}
 if(result.longitudinal){result.longitudinal.storage='demo-memory';result.longitudinal.worked=[];result.longitudinal.limits=['Séries descriptives sur un historique fictif, sans performance canine ni causalité.','Les contextes différents ou incomplets limitent les comparaisons.','Aucun exercice réalisé ni objectif de compte n’est importé.'];}
 return result;
}
function buildDocumentedLearning(dogId,sources=[],{consents={},links=[],handlerId=null,memories=[],level='initiation',skill='',declarations=[]}={},demo=false){
 const analyze=demo?analyzeJumolfDemoSnapshot:analyzeRealJumolfSnapshot,buildProfile=demo?buildJumolfDemoProfile:buildRealJumolfProfile;
 const hidden={longitudinal:null,dogId:null,history:[],recommendations:[],progress:{comparable:[],incomparable:[],stable:[],examine:[],provisional:[]},profile:null,reason:'Autorisez l’historique du chien pour accéder à ses exercices et à sa progression.'};
 if(!consents.dog_history||!dogId)return hidden;
 const permitted=applyJumolfSourceConsents({dogs:[],sessions:sources,tracks:[],operational:[]},consents).sessions;
 const rows=[...new Map(permitted.filter(s=>(s.dogId||s.dog?.id)===dogId&&(!handlerId||(handlerId==='unattributed'?!s.handlerId:s.handlerId===handlerId))).map(s=>[s.id,s])).values()].map(source=>({source,analysis:analyze(source,{consents})})).filter(r=>r.analysis);
 for(const row of rows){const planned=consents.gps&&row.source.plannedReferenceTrace?.length?analyze({...row.source,referenceTrace:row.source.plannedReferenceTrace},{consents}):null;row.analysis.metrics.planned_reference_point_mean_m=planned?.metrics.reference_point_mean_m||{value:null,status:'indisponible',provenance:null};}
 const evidence=(row,keys)=>({sessionId:row.source.id,title:row.source.title||'Séance enregistrée',date:row.source.startedAt||null,kind:row.source.kind,observations:keys.flatMap(key=>{const m=row.analysis.metrics[key];return finite(m?.value)?[{key,label:realLearningMetricLabels[key]||key,value:m.value,provenance:m.provenance,method:m.method||'recorded-input',events:m.evidence||[]}]:[]}),context:{terrain:row.source.terrain??null,trackAge:row.source.trackAge??null,weather:row.source.weather??null,wind:row.source.wind??null}});
 const profile=buildProfile(dogId,rows.map(r=>r.source),{consents});
 const history=rows.map(r=>({searchOutcome:readSearchOutcome(r.source.searchOutcome),id:r.source.id,title:r.source.title||'Séance enregistrée',date:r.source.startedAt||null,kind:r.source.kind,handlerId:r.source.handlerId||null,metrics:r.analysis.metrics,observations:(r.analysis.real_science||r.analysis.demo_science).observations,context:evidence(r,[]).context})).sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')));
 const definitions=[
  {key:'interruptions',title:'Observer les ruptures et les reprises',objective:'Documenter les interruptions signalées et les conditions de reprise, sans présumer leur cause.',keys:['ruptures','resumptions'],match:r=>r.analysis.metrics.ruptures.value>0||r.analysis.metrics.resumptions.value>0},
  {key:'reference',title:'Relire la recherche et sa référence',objective:'Distinguer les écarts au tracé enregistré, les limites GPS et les observations terrain.',keys:['reference_point_mean_m','reference_point_max_m','average_lateral_offset_m'],match:r=>['reference_point_mean_m','average_lateral_offset_m'].some(k=>finite(r.analysis.metrics[k]?.value))},
  {key:'regularity',title:'Observer la régularité entre séances',objective:'Répéter une observation dans des conditions documentées et examiner les variations de durée et distance.',keys:['duration_seconds','traveled_distance_m'],match:r=>consents.session_comparison&&rows.length>=2&&['duration_seconds','traveled_distance_m'].some(k=>finite(r.analysis.metrics[k]?.value))},
  {key:'track-age',title:'Documenter le délai de piste',objective:'Examiner les observations avec un âge de piste connu, sans attribuer les variations à son seul vieillissement.',keys:['track_age'],match:r=>finite(r.analysis.metrics.track_age?.value)},
  {key:'conditions',title:'Observer dans un contexte documenté',objective:'Conserver terrain et conditions disponibles pour distinguer les situations comparées.',keys:[],match:r=>!!(r.source.terrain||r.source.weather||r.source.wind)}
 ];
 const recommendations=consents.ai_analysis?definitions.flatMap(d=>{const matching=rows.filter(d.match);if(!matching.length||d.key==='regularity'&&matching.length<2)return [];const observations=matching.map(r=>evidence(r,d.keys)).map(e=>d.key==='conditions'?{...e,observations:[{key:'context',label:'Contexte disponible',value:e.context.terrain||'Conditions documentées',provenance:'recorded-input'}]}:e);return [buildAccountJumolfRecommendation({dogId,...d,evidence:observations,protocol:buildAccountJumolfProtocol(d.key),limits})];}):[];
 if(!recommendations.length)recommendations.push(buildAccountJumolfRecommendation({dogId,key:'general',title:'Séance exploratoire générale',objective:'Constituer des observations factuelles avant de personnaliser le travail.',evidence:[],protocol:buildAccountJumolfProtocol('general'),limits:[...limits,!consents.ai_analysis?'Personnalisation désactivée par le consentement aux interprétations.':'Données insuffisantes pour une proposition personnalisée.'],personalized:false}));
 for(const rec of recommendations)rec.linkedSessions=history.filter(s=>links.some(l=>l.dogId===dogId&&l.recommendationId===rec.id&&l.sessionId===s.id)).map(s=>({id:s.id,title:s.title,date:s.date,status:'Séance terminée liée dans cette visite ; réalisation du protocole non vérifiée'}));
 let progress;
 if(demo){
  const groups=new Map();for(const r of rows){const s=r.source,key=JSON.stringify([s.kind,s.mode,s.terrain,s.trackAge,s.weather,s.wind,s.handlerId]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(s);}
  const trends=[...groups.values()].filter(g=>g.length>=2).flatMap(g=>buildJumolfDemoProfile(dogId,g,{consents}).trends);
  progress={...summarizeAccountJumolfProgress(trends),incomparable:profile.trends.filter(t=>t.comparison.status!=='comparable')};
 }else progress=buildAccountJumolfProgress({dogId,rows:rows.map(r=>r.source),profile,consents});
 if(demo)for(const rec of recommendations){rec.id='demo:'+rec.id;rec.dataOrigin='demo';rec.synthetic=true;}
 const adapted=adaptAccountJumolfRecommendations(recommendations,{level,skill,declarations,handlerId});
 const paired=!demo&&pairedTraining(rows,{dogId,consents,level,skill,handlerId,evidence,declarations});
 if(paired){
  paired.linkedSessions=history.filter(s=>links.some(l=>l.dogId===dogId&&l.recommendationId===paired.id&&l.sessionId===s.id)).map(s=>({id:s.id,title:s.title,date:s.date,status:'Séance liée, réalisation non vérifiée'}));
 }
 return {dogId,handlerId,history,recommendations:paired?[paired,...adapted.filter(r=>r.key!==paired.key&&r.key!=='general')]:adapted,progress,profile,longitudinal:buildAccountLongitudinalProgress({dogId,handlerId,rows,memories,progress,consents,declarations}),...(demo?{dataOrigin:'demo',synthetic:true}:{}),reason:rows.length?'Observations des séances terminées autorisées ; exercices suggérés, sans réalisation implicite.':'Données insuffisantes : aucune séance réelle terminée exploitable pour ce chien.'};
}
