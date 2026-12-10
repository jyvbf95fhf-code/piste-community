import {geographicDistance} from './track-geographic.mjs';
import {createTrackDraft} from './track-editor.mjs';
import {routeSegmentKey} from './track-route-segments.mjs';
import {trackGeometry} from './track-canine.mjs';
import {SMART_OBJECTIVES,SMART_LENGTH_TARGETS} from './track-smart-options.mjs';
import {areaLookup} from './track-smart-areas.mjs';
const highways=new Set(['residential','living_street','pedestrian','service','unclassified','tertiary','tertiary_link','footway','path','track','cycleway','steps']);
const rural=new Set(['path','track','cycleway']);
const surfaces=new Map([
 ...['asphalt','concrete','concrete:plates','concrete:lanes','paved','paving_stones','sett','cobblestone','unhewn_cobblestone','metal','wood'].map(x=>[x,x]),
 ...['grass','ground','dirt','earth','mud','sand','gravel','fine_gravel','compacted','pebblestone','unpaved','rock'].map(x=>[x,x])
]);
export const surfaceLabel=value=>({asphalt:'Bitume',concrete:'Béton','concrete:plates':'Dalles de béton','concrete:lanes':'Bandes de béton',paved:'Revêtement dur',paving_stones:'Pavés',sett:'Pavés',cobblestone:'Pavés',unhewn_cobblestone:'Pavés',metal:'Métal',wood:'Bois',grass:'Herbe',ground:'Sol naturel',dirt:'Terre',earth:'Terre',mud:'Boue',sand:'Sable',gravel:'Gravier',fine_gravel:'Gravier fin',compacted:'Sol compacté',pebblestone:'Galets',unpaved:'Non revêtu',rock:'Roche'})[value]||'Surface inconnue';
const canonicalSurface=value=>surfaces.get(value)||null;
const coord=n=>[n.lon,n.lat];
const meters=(a,b)=>geographicDistance({x:a[0],y:a[1]},{x:b[0],y:b[1]});
const validNode=n=>Number.isSafeInteger(n?.id)&&Number.isFinite(n.lon)&&Math.abs(n.lon)<=180&&Number.isFinite(n.lat)&&Math.abs(n.lat)<=90;
const blocked=t=>['no','private','customers','permit','discouraged'].includes(t?.access)||['no','private','discouraged','use_sidepath'].includes(t?.foot)||t?.construction||t?.highway==='construction'||t?.area==='yes';
export function validateSmartOptions({commune,distanceKm,terrain,transitions,geometry,startPoint,objective,length,boundary,pathPreference='any',allowOverlap=false}={}){
 if(!commune||!/^(?:\d{5}|2[AB]\d{3})$/.test(commune.code)||!Array.isArray(commune.center)||!validNode({id:1,lon:commune.center[0],lat:commune.center[1]}))throw Error('Sélectionnez une commune de France.');
 if(geometry&&(!Number.isInteger(geometry.maxTurns)||geometry.maxTurns<0||geometry.maxTurns>30||!Number.isFinite(geometry.minAngle)||geometry.minAngle<30||geometry.minAngle>150))throw Error('Critères géométriques invalides.');
 const km=Number(distanceKm);if(!Number.isFinite(km)||km<(geometry||objective ? .05 : .5)||km>10)throw Error(geometry||objective?'Choisissez une distance entre 0,05 et 10 km.':'Choisissez une distance entre 0,5 et 10 km.');
 if(!['any','prefer'].includes(pathPreference)||!['urban','nature','mixed','any'].includes(terrain)||!['any','few','several'].includes(transitions))throw Error('Critères de parcours invalides.');
 if(objective&&(!SMART_OBJECTIVES.some(([key])=>key===objective&&key!=='free')||!Object.hasOwn(SMART_LENGTH_TARGETS,length)))throw Error('Objectif ou longueur invalide.');
 const start=Array.isArray(startPoint)&&validNode({id:1,lon:startPoint[0],lat:startPoint[1]})?startPoint:null;
 return {commune,distanceKm:km,terrain,transitions,...start?{startPoint:start}:{},objective,length,boundary,pathPreference,allowOverlap,...geometry?{geometry:{...geometry}}:{}};
}
function networkGraph(data,options){
 if(!Array.isArray(data?.elements)||data.elements.length>150000||data.remark)throw Error('Données cartographiques incomplètes. Réessayez plus tard.');
 const nodes=new Map(data.elements.filter(e=>e.type==='node'&&validNode(e)&&!blocked(e.tags)&&!['wall','fence'].includes(e.tags?.barrier)).map(e=>[e.id,e]));
 const inForest=areaLookup(options.objective==='forest'?data.forests||[]:[]);
 const inCommune=options.objective==='urban'&&options.boundary?areaLookup(options.boundary):null;
 const adj=new Map(),add=e=>{if(!adj.has(e.from))adj.set(e.from,[]);adj.get(e.from).push(e);};
 for(const way of data.elements){if(way.type!=='way'||!highways.has(way.tags?.highway)||blocked(way.tags)||!Array.isArray(way.nodes)||way.nodes.length>20000)continue;
  for(let i=1;i<way.nodes.length;i++){const a=nodes.get(way.nodes[i-1]),b=nodes.get(way.nodes[i]);if(!a||!b||a.id===b.id)continue;const distanceM=meters(coord(a),coord(b));if(distanceM<=0||distanceM>2000)continue;
   const start=coord(a),end=coord(b),middle=[(start[0]+end[0])/2,(start[1]+end[1])/2];
   if(inCommune&&(!inCommune(start)||!inCommune(middle)||!inCommune(end)))continue;
   const edge={forest:inForest(middle),country:['track','path'].includes(way.tags.highway),from:a.id,to:b.id,key:`${way.id}:${i}`,nodeIds:[a.id,b.id],coordinates:[coord(a),coord(b)],distanceM,surface:canonicalSurface(way.tags.surface),terrain:rural.has(way.tags.highway)?'nature':'urban'};
   if(way.tags['oneway:foot']!=='-1')add(edge);
   if(way.tags['oneway:foot']!=='yes')add({...edge,from:b.id,to:a.id,nodeIds:[b.id,a.id],coordinates:[coord(b),coord(a)]});
  }
 }
 // Preserve junctions, access direction and every mapped surface transition.
 const junction=id=>{const rows=adj.get(id)||[];return rows.length!==2||new Set(rows.map(e=>`${e.surface}:${e.terrain}:${e.forest}:${e.country}`)).size!==1;};
 const compressed=new Map();
 for(const [id,rows] of adj){if(!junction(id))continue;const out=[];for(const first of rows){let edge={...first,nodeIds:[...first.nodeIds],coordinates:[...first.coordinates]},seen=new Set(edge.nodeIds);while(!junction(edge.to)){const next=adj.get(edge.to)?.find(e=>e.to!==edge.nodeIds.at(-2));if(!next||seen.has(next.to))break;edge={...edge,to:next.to,nodeIds:[...edge.nodeIds,next.to],coordinates:[...edge.coordinates,...next.coordinates.slice(1)],distanceM:edge.distanceM+next.distanceM};seen.add(next.to);}if(edge.to!==id)out.push(edge);}compressed.set(id,out);}
 // An isolated ring has no junction. It cannot produce our open, junction-based proposals.
 return {nodes,adj:compressed,degree:id=>new Set((adj.get(id)||[]).map(edge=>edge.to)).size};
}
function trimmedEdge(edge,length){if(length>=edge.distanceM)return edge;const coordinates=[edge.coordinates[0]];let sum=0;for(let i=1;i<edge.coordinates.length;i++){const a=edge.coordinates[i-1],b=edge.coordinates[i],d=meters(a,b);if(sum+d>=length){const f=(length-sum)/d;coordinates.push([a[0]+f*(b[0]-a[0]),a[1]+f*(b[1]-a[1])]);break;}coordinates.push(b);sum+=d;}return {...edge,coordinates,distanceM:length};}
const hard=new Set(['asphalt','concrete','concrete:plates','concrete:lanes','paved','paving_stones','sett','cobblestone','unhewn_cobblestone','wood','metal']);
const sameMaterial=(a,b)=>a===b||[a,b].every(x=>['ground','dirt','earth'].includes(x))||[a,b].every(x=>['paving_stones','sett','cobblestone','unhewn_cobblestone'].includes(x));
const confirmedTransition=(a,b)=>a&&b&&!sameMaterial(a,b)&&!([a,b].includes('paved')&&hard.has(a)&&hard.has(b))&&!([a,b].includes('unpaved')&&!hard.has(a)&&!hard.has(b));
export function smartSurfaceTransitions(proposal){let last=null,distanceM=0;const rows=[];for(const edge of proposal?.edges||[]){if(confirmedTransition(last,edge.surface))rows.push({kind:'transition',coordinate:edge.coordinates[0],distanceM,label:surfaceLabel(last)+' → '+surfaceLabel(edge.surface)});last=edge.surface;distanceM+=edge.distanceM;}return rows;}
function statistics(edges){
 let distanceM=0,known=0,urban=0,nature=0,forest=0,country=0,continuousPaths=0,longestPath=0,transitions=0,last=null;
 const surfaceDistances={};
 for(const edge of edges){
  distanceM+=edge.distanceM;
  if(edge.surface){
   known+=edge.distanceM;
   surfaceDistances[edge.surface]=(surfaceDistances[edge.surface]||0)+edge.distanceM;
   if(confirmedTransition(last,edge.surface))transitions++;
  }
  last=edge.surface;
  if(edge.terrain==='urban')urban+=edge.distanceM;
  else nature+=edge.distanceM;
  if(edge.forest)forest+=edge.distanceM;
  if(edge.country){
   country+=edge.distanceM;
   continuousPaths+=edge.distanceM;
   longestPath=Math.max(longestPath,continuousPaths);
  }else continuousPaths=0;
 }
 return {distanceM,knownSurfaceRatio:known/distanceM,urbanRatio:urban/distanceM,natureRatio:nature/distanceM,
  forestRatio:forest/distanceM,countryRatio:country/distanceM,continuousPathRatio:longestPath/distanceM,transitions,surfaceDistances};
}
const pathBonus=(stats,options)=>options.pathPreference==='prefer'?3*stats.countryRatio+2*stats.continuousPathRatio:0;
const transitionSatisfied=(stats,wanted)=>wanted==='any'||wanted==='few'&&stats.transitions<=1||wanted==='several'&&stats.transitions>=2;
function score(stats,options){const terrain=options.terrain==='urban'?stats.urbanRatio:options.terrain==='nature'?stats.natureRatio:1-Math.abs(stats.urbanRatio-.5);const transition=options.transitions==='few'?-Math.min(stats.transitions,10)*.15:options.transitions==='several'?Math.min(stats.transitions,4)*.3:0;return terrain*3+stats.knownSurfaceRatio+transition;}
function junctionTurn(previous, edge, degree) {
 if (!previous || degree(edge.from) < 3) return null;
 const a=previous.coordinates.at(-2), b=edge.coordinates[0], c=edge.coordinates[1];
 if(!c) return null;
 const scale=Math.cos(b[1]*Math.PI/180);
 const u=[(b[0]-a[0])*scale,b[1]-a[1]], v=[(c[0]-b[0])*scale,c[1]-b[1]];
 const norm=Math.hypot(...u)*Math.hypot(...v);
 if(!norm) return null;
 const angle=Math.acos(Math.max(-1,Math.min(1,(u[0]*v[0]+u[1]*v[1])/norm)))*180/Math.PI;
 return angle>=45?{angle:Math.round(angle),coordinate:b}:null;
}

function objectiveScore(stats, corners, options) {
 switch(options.objective) {
  case 'angles': return corners.length;
  case 'surfaces': return stats.transitions;
  case 'urban': return stats.urbanRatio;
  case 'country': return stats.countryRatio;
  case 'forest': return stats.forestRatio;
  case 'random': return 0;
  default: return score(stats,options);
 }
}

function collectCandidates({nodes,adj,degree},options,target) {
 const pool=[...adj.keys()].filter(id=>!['urban','nature'].includes(options.terrain)||(adj.get(id)||[]).some(e=>e.terrain===options.terrain));
 const origin=options.startPoint||options.commune.center;
 const nearest=pool.sort((a,b)=>meters(coord(nodes.get(a)),origin)-meters(coord(nodes.get(b)),origin));
 const starts=[];
 for(const id of nearest){
  if(options.startPoint){
   if(meters(coord(nodes.get(id)),origin)>120)break;
  }else if(starts.some(other=>meters(coord(nodes.get(id)),coord(nodes.get(other)))<=Math.max(180,target*.25)))continue;
  starts.push(id);
  if(starts.length===(options.startPoint?1:12))break;
 }
 let beam=starts.map(id=>({node:id,ids:new Set([id]),edges:[],corners:[],length:0,start:coord(nodes.get(id))}));
 const candidates=[];
 let expanded=0;
 for(let step=0;beam.length&&step<250&&expanded<30000&&candidates.length<500;step++){
  const groups=new Map();
  for(const s of beam)for(const e of adj.get(s.node)||[]){
   if(expanded++>=30000)break;
   if(e.nodeIds.slice(1).some(id=>s.ids.has(id)))continue;
   const edge=trimmedEdge(e,target-s.length),edges=[...s.edges,edge],length=s.length+edge.distanceM;
   const ids=new Set([...s.ids,...e.nodeIds]);
   const corner=options.objective==='angles'?junctionTurn(s.edges.at(-1),edge,degree):null;
   const corners=corner?[...s.corners,corner]:s.corners;
   const stats=statistics(edges),rank=objectiveScore(stats,corners,options);
   if(length>=target-.01){
    const coordinates=edges.flatMap((e,i)=>i?e.coordinates.slice(1):e.coordinates),end=coordinates.at(-1);
    if(meters(s.start,end)<Math.max(options.geometry||options.objective?20:80,target*.15))continue;
    if(options.terrain==='urban'&&stats.urbanRatio<.75||options.terrain==='nature'&&stats.natureRatio<.75||options.terrain==='mixed'&&(stats.urbanRatio<.15||stats.natureRatio<.15))continue;
    if(options.objective&&options.objective!=='random'&&!rank)continue;
    const geometry=options.objective==='angles'?{turns:corners.length,corners}:options.geometry?trackGeometry(coordinates,options.geometry):null;
    const signature=new Set(edges.flatMap(e=>e.nodeIds.slice(1,e.coordinates.length).map((id,i)=>[id,e.nodeIds[i]].sort((a,b)=>a-b).join(':'))));
    candidates.push({...(geometry?{geometry}:{}),edges,coordinates,nodeIds:[...ids],...stats,
     transitionsSatisfied:transitionSatisfied(stats,options.transitions),requested:{...options,boundary:undefined,distanceKm:target/1000},rank:rank+pathBonus(stats,options),signature});
   }else{
    const key=s.edges[0]?.from??edge.from,rows=groups.get(key)||[];
    rows.push({node:e.to,ids,edges,corners,length,start:s.start,rank:rank+pathBonus(stats,options)+length/target*.3});
    groups.set(key,rows);
   }
  }
  beam=[...groups.values()].flatMap(rows=>rows.sort((a,b)=>b.rank-a.rank).slice(0,12));
 }
 return candidates;
}

export function generateSmartTracks(data,input,random=Math.random){
 const options=validateSmartOptions(input), graph=networkGraph(data,options);
 if(!graph.adj.size)return [];
 const targets=options.objective?SMART_LENGTH_TARGETS[options.length]:[options.distanceKm];
 const candidates=targets.flatMap(km=>collectCandidates(graph,options,km*1000));
 if(options.objective==='random'){
  for(let i=candidates.length-1;i>0;i--){
   const j=Math.floor(random()*(i+1));
   [candidates[i],candidates[j]]=[candidates[j],candidates[i]];
  }
  if(options.pathPreference==='prefer')candidates.sort((a,b)=>b.rank-a.rank);
 }else candidates.sort((a,b)=>Number(b.geometry?.satisfied??true)-Number(a.geometry?.satisfied??true)
  ||Number(b.transitionsSatisfied)-Number(a.transitionsSatisfied)||b.rank-a.rank||b.knownSurfaceRatio-a.knownSurfaceRatio);
 const selected=[];
 for(const c of candidates){
  const tooSimilar=selected.some(p=>{
   let overlap=0;
   for(const key of c.signature)if(p.signature.has(key))overlap++;
   return options.objective||options.allowOverlap?overlap>=Math.min(c.signature.size,p.signature.size)*.55:overlap>0;
  });
  if(tooSimilar)continue;
  selected.push(c);
  if(selected.length===3)break;
 }
 return selected.map(({signature,rank,...p},i)=>({...p,id:`proposal-${i+1}`,title:`Proposition ${i+1}`}));
}
export function smartTrackDraft(proposal,commune){
 if(!proposal?.edges?.length||!proposal.coordinates?.length)throw Error('Proposition indisponible.');
 const points=[{id:'smart-start',x:proposal.coordinates[0][0],y:proposal.coordinates[0][1],space:'wgs84',kind:'start',incomingMode:null}];
 for(const [i,edge] of proposal.edges.entries()){const end=edge.coordinates.at(-1),a=points.at(-1),b={id:`smart-${i+1}`,x:end[0],y:end[1],space:'wgs84',kind:i===proposal.edges.length-1?'arrival':'via',incomingMode:'follow'};b.route={key:routeSegmentKey(a,b),provider:'OSM',coordinates:edge.coordinates};points.push(b);}
 const name=`${commune.name} · ${(proposal.distanceM/1000).toFixed(1).replace('.',',')} km`.slice(0,80);
 const notes=`Proposition initiale OpenStreetMap : ${proposal.transitions} transitions renseignées ; ${Math.round(proposal.knownSurfaceRatio*100)} % des surfaces connues. ${Object.keys(proposal.surfaceDistances).map(surfaceLabel).join(', ')||'Surfaces inconnues'}. Critères ${proposal.transitionsSatisfied?'atteints':'partiellement atteints'}. Accès et surfaces à vérifier sur le terrain. L’édition peut modifier ces caractéristiques.`;
 const draft=createTrackDraft({track:{name,source:'draw',provenance:'smart-osm',notes,description:'Parcours proposé sur les rues et chemins cartographiés autour de '+commune.name,geometry:{points}}});return {...draft,baseline:null,dirty:true,activeMode:'follow'};
}
