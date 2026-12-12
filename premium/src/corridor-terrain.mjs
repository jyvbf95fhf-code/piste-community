import {gpsDistance} from './coaching-gps-model.mjs';

export const covers=new Map([['unknown','Inconnu'],['open','Champ / ouvert'],['forest','Forêt'],['urban','Bâti / urbain'],['mixed','Végétation mixte']]);
export const surfaces=new Map([['unknown','Non renseigné'],['grass','Herbe'],['earth','Terre'],['gravel','Gravier'],['hard','Sol dur']]);
// Existing illustrative factors. Neither altitude nor surface observations
// imply a calibrated change in dispersion.
export const factors=Object.freeze({open:1,mixed:.9,forest:.7,urban:.8,unknown:1});

export function terrainProfile(rows,length){
 if(!Number.isFinite(length)||length<0||!Array.isArray(rows)||rows.length>256)throw Error('Profil trop long ou invalide.');
 let start=0;
 return rows.map(({end,cover,surface='unknown',rise=null})=>{
  if(!covers.has(cover)||!surfaces.has(surface))throw Error('Milieu ou sol inconnu.');
  if(!Number.isInteger(end)||end<=start||end>Math.round(length))throw Error('Vérifie la distance de fin de portion.');
  const span=end-start;
  if(rise!==null&&(!Number.isFinite(rise)||Math.abs(rise)>span))throw Error('Dénivelé incompatible avec la longueur.');
  const row={start,end,cover,surface,rise,grade:rise===null?null:100*rise/span};
  start=end;
  return row;
 });
}
export function terrainLength(pose){
 let length=0;
 for(const run of pose?.segments||[]){
  for(let i=1;i<run.length;i++)length+=gpsDistance(run[i-1],run[i]);
 }
 return length;
}
export function alongTrack(segments,profile){
 let distance=0,index=0;
 return segments.map(run=>{
  let previous;
  return run.map(p=>{
   const point={latitude:p.lat,longitude:p.lon};
   if(previous)distance+=gpsDistance(previous,point);
   previous=point;
   while(index<profile.length&&distance>profile[index].end+.5)index++;
   return {distance,cover:profile[index]?.cover??'unknown'};
  });
 });
}

// Geometric guard, not a physical coefficient. Limit changes in displacement
// to half the distance travelled so a boundary cannot reverse the path.
export function terrainDrift(samples,base){
 const values=samples.map(p=>base*factors[p.cover]);
 for(let i=1;i<values.length;i++)
  values[i]=Math.max(values[i],values[i-1]-(samples[i].distance-samples[i-1].distance)/2);
 for(let i=values.length-2;i>=0;i--)
  values[i]=Math.max(values[i],values[i+1]-(samples[i+1].distance-samples[i].distance)/2);
 return values;
}
