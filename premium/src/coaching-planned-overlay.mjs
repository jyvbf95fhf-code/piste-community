// Local display only. Never put this geometry into a publication or GPS metrics.
export function plannedSegments(p){
 if(!p||(p.referenceStatus&&p.referenceStatus!=='available')||p.mode!=='normal'||!['DEBRIEF','ARCHIVED'].includes(p.phase)||p.qa||p.demo||p.synthetic)return [];
 const g=p.reference?.geometry;
 if(g?.provenance!=='prepared-geographic'||!Array.isArray(g.segments))return [];
 const lines=[];
 for(const segment of g.segments){
  if(!Array.isArray(segment))return [];
  if(segment.length<2)continue;
  if(!segment.every(q=>Number.isFinite(q?.latitude)&&Math.abs(q.latitude)<=90&&Number.isFinite(q?.longitude)&&Math.abs(q.longitude)<=180))return [];
  lines.push(segment.map(({latitude,longitude})=>({latitude,longitude,planned:true})));
 }
 return lines;
}
export function plannedRoute(p){
 return plannedSegments(p).flatMap((line,i)=>line.map(({latitude,longitude},j)=>({
  space:'wgs84',x:longitude,y:latitude,...(i&&j===0?{breakBefore:true}:{})
 })));
}
export function communityOverlay(attachment,index,viewer){
 const fields=attachment.fields;
 if(!viewer||index?.ownerId!==viewer||index.error?.()||attachment.type!=='session'||!attachment.sourceId?.startsWith('coaching:')||
    fields.map?.coordinateSpace!=='wgs84'||!(fields.map.segments?.length||fields.map.poseSegments?.length))return fields;
 const id=attachment.sourceId.slice('coaching:'.length);
 const p=index.get(id);
 if(!id||p?.id!==id)return fields;
 const plannedSegmentsXY=plannedSegments(p).map(s=>s.map(q=>({x:q.longitude,y:q.latitude})));
 return plannedSegmentsXY.length?{...fields,map:{...fields.map,plannedSegments:plannedSegmentsXY}}:fields;
}
export const comparisonLegend='<small class="coaching-comparison">🟢 Parcours prévu · 🔵 Conducteur GPS</small>';
