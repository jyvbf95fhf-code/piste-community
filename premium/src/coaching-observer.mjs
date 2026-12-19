import {formatElapsed} from './coaching-time.mjs';

const modes={normal:'Normal',simple_blind:'Simple aveugle',full_blind:'Double aveugle'};
export function modeName(p){
 if(!Object.hasOwn(modes,p.mode))return '';
 const assisted=p.mode==='full_blind'&&(p.assistedMode===true||!!p.assistance||Number.isFinite(p.assistPeriods));
 return assisted?'Double aveugle assisté':modes[p.mode];
}
export function modeBadge(p){
 if(!modeName(p))return '';
 return `<span class="session-mode" data-session-mode="${p.mode}">${modeName(p)}</span>`;
}
const stamp=t=>typeof t==='number'?t:Date.parse(t||'');
const distance=t=>Number.isFinite(t?.distanceM)&&t.distanceM>=0?
 (t.distanceM<1000?Math.round(t.distanceM)+' m':(t.distanceM/1000).toFixed(2).replace('.',',')+' km'):'—';

export function observerStats(p,state={},now=Date.now()){
 if(p.role!=='observer')return '';
 if(p.poseStatus==='hidden'||(p.mode==='full_blind'&&!['DEBRIEF','ARCHIVED'].includes(p.phase)))return '<span class="observer-hidden">Données de piste masquées</span>';
 const finished=stamp(p.trackFinishedAt);
 const started=stamp(p.searchStartedAt??p.search?.startedAt);
 const waiting=['TRACK_FINISHED','LAYING_WAIT','SEARCH_READY'].includes(p.phase);
 const running=['SEARCH_RUNNING','SEARCH_FINISHED','DEBRIEF','ARCHIVED'].includes(p.phase);
 const end=waiting?now:started;
 const age=running&&Number.isFinite(p.trackAgeAtSearchStart)?p.trackAgeAtSearchStart:
  (waiting||running)&&Number.isFinite(finished)&&end>=finished?Math.floor((end-finished)/1000):null;
 const active=p.phase==='SEARCH_RUNNING'&&p.trackingState==='active'&&Number.isFinite(state.projectionAt);
 const elapsed=Number.isFinite(p.searchActiveMs)?p.searchActiveMs+(active?Math.max(0,now-state.projectionAt):0):null;
 const laying=p.phase==='LAYING';
 const poseTime=laying&&Number.isFinite(p.pose?.startedAt)?Math.max(0,now-p.pose.startedAt):p.pose?.elapsedMs;
 const clock=ms=>Number.isFinite(ms)&&ms>=0?formatElapsed(ms/1000):'—';
 const cell=(label,value)=>`<span><small>${label}</small><b>${value}</b></span>`;
 return cell('Tracé posé',distance(p.pose))+cell(waiting?'Délai en cours':'Délai au départ',clock(age===null?null:age*1000))+
  cell('Conducteur',running?distance(p.search):'—')+cell(running?'Temps actif':'Durée de pose',clock(running?elapsed:poseTime));
}
export function updateObserver(root,p,state,now=Date.now()){
 const node=root.querySelector('[data-observer-stats]');
 if(!node||p.role!=='observer'||node.dataset.observerStats!==p.id)return;
 const html=observerStats(p,state,now);
 if(node.innerHTML!==html)node.innerHTML=html;
}
