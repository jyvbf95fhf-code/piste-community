import {createTrackDraft} from './track-editor.mjs';

// One local recovery copy per account and editing context. Never sync unfinished geometry.
export function trackRecovery(storage,owner,route){
 const key='piste:track-draft:v1:'+JSON.stringify([owner,route]);
 const enabled=!!owner&&!!route;
 function clear(){if(enabled)storage.removeItem(key);}
 function save(d){
  if(!enabled||!storage||d?.coordinateSpace!=='wgs84')return false;
  if(!d.points.length||!d.dirty){clear();return false;}
  const {name,description,notes,dogId,category,difficulty,source,provenance,fileName,points,activeMode}=d;
  storage.setItem(key,JSON.stringify({name,description,notes,dogId,category,difficulty,source,provenance,fileName,points,activeMode}));
  return true;
 }
 function restore(base){
  if(!enabled||!storage)return null;
  const raw=storage.getItem(key);
  if(!raw)return null;
  const saved=JSON.parse(raw);
  if(!saved.points?.length||!saved.points.every(p=>p.space==='wgs84'))throw Error('Brouillon illisible');
  const clean=createTrackDraft({track:{...saved,geometry:{points:saved.points}}});
  // New identifiers avoid collisions with the editor counter after a page reload.
  const points=clean.points.map(p=>({...p,id:crypto.randomUUID()}));
  return {...clean,id:base.id,sourceId:base.sourceId,baseline:base.baseline,dirty:true,points,
   activeMode:saved.activeMode==='follow'?'follow':'free'};
 }
 return {save,restore,clear};
}
