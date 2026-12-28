import {modeBadge,observerStats} from './coaching-observer.mjs';
import {coachingGpsAlert} from './gps-continuity.mjs';
import {unreadTeamMessages} from './coaching-team-messages.mjs';
import {fieldMediaControls,fieldMediaPremiumLink} from './field-media.mjs';
import {coachingVideoSlot} from './coaching-video-pilot.mjs';
import {poseHandoffStatus} from './coaching-pose-handoff.mjs';
import {sharedCoachingEntry} from './coaching-shared-entry.mjs';
import {DriverGpsScreen} from './coaching-driver-gps-screen.mjs';
import {TracerGpsScreen} from './coaching-gps-screen.mjs';
import {GpsButton,GpsTouchLockMarkup} from './coaching-gps-ui.mjs';
import {escapeHTML as e} from './components.mjs';
const labels={PREPARATION:'Préparation de la pose',LAYING:'Pose en cours',TRACK_FINISHED:'Pose terminée',LAYING_WAIT:'Retour au départ attendu',SEARCH_READY:'Recherche prête',SEARCH_RUNNING:'Recherche en cours'};
const role={traceur:'TRACEUR',driver:'CONDUCTEUR',coach:'COACH',observer:'OBSERVATEUR'};
const empty=id=>({sessionId:id,segments:[],distanceM:0,elapsedMs:0,phase:'before'});
export function sharedCockpitClock(p,state={},now=Date.now()){
 const pose=p.role===p.poseRecorder&&['PREPARATION','LAYING','TRACK_FINISHED','LAYING_WAIT'].includes(p.phase);
 let ms=pose?p.pose?.elapsedMs||0:p.searchActiveMs;
 if(ms===null||ms===undefined)return '—';
 if(pose&&p.phase==='LAYING'&&Number.isFinite(p.pose?.startedAt))ms=Math.max(ms,now-p.pose.startedAt);
 if(!pose&&p.phase==='SEARCH_RUNNING'&&p.trackingState==='active'&&Number.isFinite(state.projectionAt))ms+=Math.max(0,now-state.projectionAt);
 const seconds=Math.floor(Math.max(0,ms)/1000);return `${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;
}
// This adapter consumes the authorized server projection only. It never loads
// the local simulated session or restores geometry filtered out by the server.
export function SharedCoachingCockpit(p,state={},ui={}){
 const poseView=p.role===p.poseRecorder&&['PREPARATION','LAYING','TRACK_FINISHED','LAYING_WAIT'].includes(p.phase);
 const primary=(poseView?p.pose:p.search)||empty(p.id);
 const entry=sharedCoachingEntry(p),planned=entry.planned;
 const simpleDriver=p.mode==='simple_blind'&&p.role==='driver';
 const scentAllowed=(!!p.pose||!!planned?.segments?.some(s=>s.length>1))&&(p.mode==='normal'||p.mode==='simple_blind'&&['coach','traceur'].includes(p.role));
 const status={running:state.gpsRunning,gpsBanner:coachingGpsAlert(p,state,ui.now)};
 const cameraInMap=['driver','coach','observer'].includes(p.role);
 const activeLive=p.phase==='SEARCH_RUNNING'&&!p.liveEnded;
 const canWatch=activeLive&&['traceur','coach','observer'].includes(p.role);
 const video=ui.mediaPremium&&activeLive
  ?canWatch?coachingVideoSlot(p.id,'viewer','coaching',p.id,p.role==='traceur'?'session':'coach')
   :p.role==='driver'?coachingVideoSlot(p.id,'camera'):''
  :'';

 let html=poseView?TracerGpsScreen({phase:p.phase==='LAYING'?'active':p.phase==='TRACK_FINISHED'?'finished':p.phase==='LAYING_WAIT'?'in_place':'before',gpsPose:primary},status,{plannedReference:planned}):DriverGpsScreen({phase:p.phase,gpsSearch:primary,searchTrackingState:p.trackingState,search_started_at:new Date(0).toISOString(),searchPausedAt:new Date(p.searchActiveMs||0).toISOString(),searchTotalPausedMs:0},status,{now:p.searchActiveMs||0,videoControl:video,pose:p.pose,photoMarkers:p.traceurPhotoMarkers,corridorAllowed:!!p.pose,scentAllowed,showTracerMarker:p.role==='coach'&&p.mode==='full_blind'&&!!p.pose,plannedReference:planned});
 html=html.replace(/data-gps-clock>[^<]*/,`data-gps-clock>${sharedCockpitClock(p,state,ui.now)}`);
 const waiting=['PREPARATION','LAYING','TRACK_FINISHED','LAYING_WAIT','SEARCH_READY'].includes(p.phase)&&!poseView;
 const masked=simpleDriver;
 if(poseView&&p.mode==='full_blind')html=html.replace('data-gps-corridor-allowed="true"','data-gps-corridor-allowed="false"');
 if(masked)html=html.replace('data-gps-live','data-gps-live data-shared-corridor-restricted');
 if(waiting){
  const message=masked?'Tracé masqué pendant l’exercice':p.phase==='PREPARATION'?'En attente du début de la pose':p.phase==='LAYING'?'Pose en cours':'En attente du départ du conducteur';
  html=html.replace('data-gps-map data-gps-context',`data-gps-map data-gps-waiting="${e(message)}" data-gps-context`);
  html=html.replace('class="card tracer-hud gps-hud"','class="card tracer-hud gps-hud" hidden');
 }
 if(p.role==='observer'){
  html=html.replace(/<section class="card tracer-hud gps-hud"[^>]*>[\s\S]*?<\/section>/,`<section class="observer-stats" aria-label="Suivi de la piste" data-observer-stats="${e(p.id)}">${observerStats(p,state,ui.now)}</section>`);
 }
 if(p.phase==='SEARCH_RUNNING'&&p.search?.departures?.length)html=html.replace('class="card tracer-hud gps-hud">','class="card tracer-hud gps-hud"><span class="second-run">D2 · cumul D1 + D2</span>');
 const heading=`<header class="coaching-heading"><span class="eyebrow">COACHING · ${role[p.role]||''}</span><h1>${poseView?'Pose GPS':p.role==='driver'?'Recherche GPS':'Suivi de la session'} · ${e(p.dog)}</h1>${modeBadge(p)}<p class="remote-phase">${e(poseHandoffStatus(p)||labels[p.phase]||p.phase)}${p.trackingState==='paused'?' · En pause':''}</p>${waiting&&masked?'<p>Tracé masqué pendant l’exercice</p>':''}<button type="button" class="button button-dark shared-session-menu" data-remote="open-session">Session ▾</button></header>`;
 html=html.replace(/<header class="coaching-heading">[\s\S]*?<\/header>/,heading+(entry.reference?`<p class="shared-reference-status" data-shared-reference="${entry.status}">${entry.status==='proposed'?`Tracé proposé · ${e(entry.reference.name)} · à valider`:`Tracé intégré · ${e(entry.reference.name)}`}</p>`:''));
 html=html.replace(/<details class="gps-details">[\s\S]*?<\/details>/,`<details class="gps-details"><summary>Informations GPS</summary><p>${e(state.status||'Données GPS synchronisées avec la session.')}</p></details>`);
 let actions=ui.actions;
 if(actions===undefined){const button=(id,label)=>GpsButton('remote',id,label);actions=p.phase==='SEARCH_RUNNING'&&['driver','coach'].includes(p.role)?button(p.trackingState==='paused'?'resume-search':'pause-search',p.trackingState==='paused'?'Reprendre':'Pause')+(p.role==='driver'?button('finish-search','Terminer la recherche'):''):'';}
 if(!actions.includes('data-remote="open-messages"')&&p.role!=='observer')actions+=GpsButton('remote','open-messages','Messages','',unreadTeamMessages(p).filter(message=>!ui.seenMessages?.has(String(message.id))).length);
 if(p.phase==='SEARCH_RUNNING'&&p.role==='driver'&&p.restartAvailable&&p.trackingState==='paused'&&!p.search?.departures?.length&&p.search?.segments?.length){
  actions+=GpsButton('remote','restart-search','Nouveau départ');
 }
 const driverSearching=p.role==='driver'&&p.phase==='SEARCH_RUNNING';
 const tracerLaying=p.role==='traceur'&&p.phase==='LAYING'&&poseView;
 const canPublish=activeLive&&['driver','coach','observer'].includes(p.role);
 const capture=ui.mediaPremium?(driverSearching?fieldMediaControls(p.id,'coaching'):tracerLaying?fieldMediaControls(p.id,'coaching',{photoOnly:true}):''):'';

 const premiumLink=!ui.mediaPremium&&(driverSearching||tracerLaying||canPublish||canWatch)?fieldMediaPremiumLink():'';
 const start=html.indexOf('<div class="gps-actions">');
 html=html.slice(0,start)+`<div class="gps-actions">${actions}${ui.mediaPremium&&canPublish&&!cameraInMap?coachingVideoSlot(p.id,'camera'):''}${capture}${premiumLink}${(ui.notice||((state.pending||!state.gpsRunning)&&state.status))?`<p class="gps-start-status" role="status">${e(ui.notice||state.status)}</p>`:''}</div><details class="gps-tools"><summary>Options terrain</summary>${poseView&&p.phase==='PREPARATION'&&p.canProposeReference?`<button type="button" class="button button-dark" data-remote="open-session">${entry.reference?'Modifier le tracé':'Choisir un tracé'}</button>`:''}<p role="status" data-remote-status>${e(ui.notice||state.status||'Session partagée · GPS réel')}</p><button type="button" class="button button-dark" data-remote="open-session">Équipe et options de session</button></details>${GpsTouchLockMarkup()}</section>`;
 return html;
}
