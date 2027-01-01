import {breaks} from './ops-departures.mjs';

export function opsBellItems(remote){
 if(!remote)return [];
 const {notifications,sessions}=remote.view(),seen=new Set();
 const active=new Map(sessions.filter(s=>!s.closed&&!s.ended).map(s=>[s.id,s]));
 return notifications.flatMap(item=>{
  const id=item.session_id,s=active.get(id),p=s&&remote.projection(id);
  if(!p||p.isOwner||p.ended||p.missionFinished||p.state==='Fin de piste'||seen.has(id))return [];
  if(s.generation!=null&&item.id!==id+':'+s.generation+':'+item.recipient_user_id)return [];
  seen.add(id);
  return [{...item,owner_display_name:p.handlerName?.trim()||'Un conducteur',opsStatus:p.state==='Pause'?'En pause':p.activity?.label||'Suivi OPS'}];
 });
}

export function opsMapInfo(track,finished){
 const segments=track?.segments||[],count=breaks(track).length+1;
 const last=segments.findLast(s=>s.length)?.at(-1);
 const location=Number.isFinite(last?.latitude)&&Number.isFinite(last?.longitude)
  ? '<span data-live-commune="'+last.latitude.toFixed(3)+','+last.longitude.toFixed(3)+'">Commune en attente</span>':'';
 const attempts=count>1?(finished?count+' départs':'Départ D'+count):'';
 return [attempts,location].filter(Boolean).join(' · ');
}

// Only the rounded last fix goes to the commune service. No persistent location history.
export function createLiveCommune(request=globalThis.fetch,now=Date.now){
 let state;
 return async root=>{
  const node=root.querySelector('[data-live-commune]');
  const session=node?.closest('[data-live-view-session]')?.dataset.liveViewSession;
  if(!session){state=null;return;}
  const key=node.dataset.liveCommune;
  if(state?.session!==session)state={session,at:-Infinity};
  const current=state;
  if(!current.pending&&(!current.name||key!==current.key)&&now()-current.at>=30000){
   current.at=now();
   const [lat,lon]=key.split(',');
   current.pending=(async()=>{
    try{
     const response=await request('https://geo.api.gouv.fr/communes?'+new URLSearchParams({lat,lon,fields:'nom',format:'json'}),{signal:AbortSignal.timeout(5000),credentials:'omit',referrerPolicy:'no-referrer'});
     if(response.ok){
      const name=(await response.json())?.[0]?.nom;
      if(typeof name==='string'&&name.trim()){current.name=name.trim();current.key=key;}
     }
    }catch{/* GPS and status stay usable offline. */}
   })().finally(()=>{current.pending=null;});
  }
  await current.pending;
  if(state===current&&node.isConnected)node.textContent=current.name?(current.key===key?'':'Dernière commune · ')+current.name:'Commune indisponible';
 };
}
