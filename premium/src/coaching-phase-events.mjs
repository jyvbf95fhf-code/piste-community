// Shared phase transitions must not import either view or search actions.
import {isCollectivelyClosed} from './coaching-session-control.mjs';
import {timestampFrom} from './coaching-time.mjs';

const definitions={LAYING_STARTED:['LAYING','Le traceur réalise la piste','traceur'],LAYING_FINISHED:['TRACK_FINISHED','La piste est terminée','traceur'],TRACEUR_IN_POSITION:['LAYING_WAIT','Le traceur est en place','traceur'],SEARCH_READY:['SEARCH_READY','La recherche est prête','session'],SEARCH_STARTED:['SEARCH_RUNNING','La relève a commencé','driver'],SEARCH_PAUSED:['SEARCH_RUNNING','La recherche est en pause','driver'],SEARCH_RESUMED:['SEARCH_RUNNING','La recherche a repris','driver'],SEARCH_FINISHED:['SEARCH_FINISHED','Recherche terminée','driver'],DEBRIEF_ENTERED:['DEBRIEF','Le débrief est accessible en lecture seule','session'],SESSION_ARCHIVED:['ARCHIVED','Session archivée','session']};
export function emit(s,type,at=null){const [phase,text,source]=definitions[type],events=s.events||[];return {...s,phase,events:[...events,{id:events.length+1,type,phase,text,source,...(at?{at}:{})}]};}
export function syncSession(s,p,t,{now=Date.now}={}){
 // DEV phase selection is deliberately isolated from the actual terrain flow.
 if(s.simulatedPhase||isCollectivelyClosed(s.phase)||p?.session?.control?.closure)return s;
 let next={...s,...(t?.startPointMissing?{layingStartMissing:true}:{}),scenario:p?.productScenario||s.scenario||'connected_traceur',layingSegments:structuredClone(t?.segments||[])};
 if(['external_traceur','external_driver_recorded'].includes(next.scenario)&&p?.phase==='external_ready'&&!['SEARCH_READY','SEARCH_RUNNING','SEARCH_FINISHED','DEBRIEF','ARCHIVED'].includes(next.phase)){
  if(next.phase==='PREPARATION'||next.phase==='TRACK_FINISHED')next=emit(next,'TRACEUR_IN_POSITION');
  if(next.phase==='LAYING_WAIT')next=emit(next,'SEARCH_READY');
  return next;
 }
 if(['SEARCH_READY','SEARCH_RUNNING','SEARCH_FINISHED','DEBRIEF','ARCHIVED'].includes(s.phase))return next;
 const target=t?.phase==='active'?1:t?.phase==='finished'?2:t?.phase==='in_place'?3:0;
 if(target>=1&&next.phase==='PREPARATION')next=emit(next,'LAYING_STARTED');
 if(target>=2&&next.phase==='LAYING'){
  next=emit(next,'LAYING_FINISHED');
  if(next.scenario!=='external_traceur'&&t?.phase==='finished')next={...next,track_finished_at:timestampFrom(now)};
 }
 if(target>=3&&next.phase==='TRACK_FINISHED')next=emit(next,'TRACEUR_IN_POSITION');
 if(next.phase==='LAYING_WAIT'&&next.scenario==='self_trace'&&t?.returnedToStart)next=emit(next,'SEARCH_READY');
 if(next.phase==='LAYING_WAIT'&&target>=3&&next.scenario!=='self_trace')next=emit(next,'SEARCH_READY');
 // External readiness retains its existing explicit simulator declaration; no invented trace.
 if(p.traceurKind==='external'&&p.phase==='external_ready'&&next.phase==='PREPARATION')next={...next,phase:'LAYING_WAIT'};
 return next;
}
