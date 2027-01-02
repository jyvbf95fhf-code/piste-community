// Shared projections take precedence over a local copy with the same id.
const closed=new Set(['DEBRIEF','ARCHIVED','CANCELLED','INTERRUPTED','LEFT']);
export const activityKey=row=>(row.kind==='operational'?'ops:':'coaching:')+row.id;
export function activityKeys(local,shared,missions){
 const keys=new Set();
 for(const {id,phase} of [...local,...shared]){
  if(closed.has(phase))keys.delete('coaching:'+id);
  else keys.add('coaching:'+id);
 }
 for(const {id,status} of missions){
  if(['En cours','En pause','En préparation','À reprendre','À compléter'].includes(status))keys.add('ops:'+id);
 }
 return keys;
}
export function activityBadge(root,count){
 const link=root.querySelector('.bottom-nav a[href="/sessions"]');
 if(!link)return;
 link.querySelector('[data-activity-count]')?.remove();
 link.setAttribute('aria-label',count?'En cours, '+count+' activité'+(count>1?'s':''):'En cours');
 if(!count)return;
 const badge=root.createElement('span');
 badge.className='live-nav-badge';badge.dataset.activityCount='';
 badge.textContent=String(count);link.append(badge);
}
