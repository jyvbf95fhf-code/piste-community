import {plannedRoute} from './coaching-planned-overlay.mjs';
import {attemptSummary} from './ops-departures.mjs';
import {modeName} from './coaching-observer.mjs';
import {gpsJournal} from './gps-continuity.mjs';
import {coachingCorridorReview} from './coaching-corridor-review.mjs';
import {DataExportsPanel} from './data-exports-client.mjs';
import {formatTrackAge} from './coaching-time.mjs';
import {DebriefScreen} from './coaching-debrief-screen.mjs';
import {escapeHTML as e} from './components.mjs';
const roles={driver:'Conducteur',traceur:'Traceur',coach:'Coach',observer:'Observateur'};
const modes={normal:'Normal',simple_blind:'Simple aveugle',full_blind:'Double aveugle'};
const measure=value=>({value:value??null,status:value==null?'indisponible':'GPS réel'});
const iso=ms=>Number.isFinite(ms)?new Date(ms).toISOString():null;
// Display adapter only: consume the shared projection without reconstructing a
// simulated session. Missing server fields stay unavailable in the report.
import {assistSummary} from './coaching-assistance-ui.mjs';
export function SharedCoachingDebrief(p,{tab='summary',profile={},drafts={},busy=false,notice=''}={}){
 if(!['DEBRIEF','ARCHIVED'].includes(p.phase))return '';
 const pose=p.pose,search=p.search,poseSeconds=pose?Math.floor(pose.elapsedMs/1000):null,active=p.searchActiveMs==null?null:Math.floor(p.searchActiveMs/1000),duration=search?Math.floor(search.elapsedMs/1000):null;
 const temporal={trackFinishedAt:p.trackFinishedAt||iso(pose?.endedAt),searchStartedAt:iso(search?.startedAt),searchFinishedAt:iso(search?.endedAt),trackAgeAtSearchStart:pose?.endedAt!=null&&search?.startedAt!=null?Math.max(0,Math.floor((search.startedAt-pose.endedAt)/1000)):null,trackAgeAtSearchEnd:pose?.endedAt!=null&&search?.endedAt!=null?Math.max(0,Math.floor((search.endedAt-pose.endedAt)/1000)):null,searchDuration:duration,searchActiveDuration:active,searchPausedDuration:duration!=null&&active!=null?Math.max(0,duration-active):null,searchPauseCount:null};
 const own=p.notes?.find(n=>n.authorParticipantId===profile.id),canEdit=p.phase==='DEBRIEF'&&['driver','coach'].includes(p.role);
 const noteEditor=canEdit?`<form class="profile-form" data-remote-form="note"><input type="hidden" name="expectedRevision" value="${drafts.noteRevision??own?.revision??0}"><label class="dog-form-field">Votre note · facultative<textarea name="text" maxlength="2000" rows="5">${e(drafts.note??own?.text??'')}</textarea></label><button class="button button-gold" ${busy?'disabled':''}>Enregistrer ma note</button>${notice?`<p role="status">${e(notice)}</p>`:''}</form>`:'';
 // Use the same recorded pose time and weather selection as the map controller.
 const {allowed:corridorAllowed,weather:archived,available:historicalReady,status:historicalStatus}=coachingCorridorReview(p);
 const unavailable='Indisponible',v={role:p.role,mode:p.mode,modeLabel:modeName(p)||modes[p.mode]||p.mode,temporal,summary:{dog:{name:p.dog},status:p.phase==='ARCHIVED'?'Session archivée':'Débrief en cours',hasGps:!!(pose||search),traceLabel:({gpx:'GPX importé',prepared:'Tracé créé',direct:'Terrain direct'})[p.traceType]||'Terrain direct',layingSeconds:poseSeconds??'Tracé de pose indisponible',searchSeconds:active,totalSeconds:poseSeconds!=null&&active!=null?poseSeconds+active:null,layingProvenance:'gps',searchProvenance:'gps',layingDistance:pose?.distanceM??'Tracé de pose indisponible',searchDistance:search?.distanceM??unavailable,participants:(p.team||[]).map(a=>({name:a.name,role:roles[a.role],status:a.left?'Participation arrêtée':'Participant'}))},map:{geographicRoute:plannedRoute(p),gpsPose:pose,gpsSearch:search?.departures?.length?{...search,activeMs:p.searchActiveMs}:search,poseUnavailable:!pose,mode:p.mode,modeLabel:modeName(p)||modes[p.mode]},science:{layingDuration:measure(poseSeconds),layingDistance:measure(pose?.distanceM),trackAge:{value:temporal.trackAgeAtSearchStart==null?null:formatTrackAge(temporal.trackAgeAtSearchStart),status:temporal.trackAgeAtSearchStart==null?'indisponible':'Horodatages enregistrés'},search:{duration:measure(active),distance:measure(search?.distanceM),provenance:search?'GPS réel':'Indisponible'},weather:{provenance:archived?'Météo historique enregistrée · Open-Meteo.':'Conditions météo non conservées dans ce dossier partagé.'},corridor:{value:historicalReady?'Couloir historique estimé':'Couloir olfactif indisponible'}},observations:{canEdit:false,items:(p.notes||[]).map(n=>`${n.authorName||roles[p.role]} · ${n.text}`)},events:(p.events||[]).map(x=>({...x,source:x.source||'Indisponible'})),archivePermission:{},canArchive:false};
 let html=DebriefScreen({phase:p.phase},null,null,{tab},{view:v,readOnly:true,noteEditor,mediaId:['driver','traceur'].includes(p.role)?p.id:null});
 html=html.replaceAll('data-debrief-tab=','data-shared-debrief-tab=').replace('NOTES DE SESSION · MOCK','NOTES DE SESSION · PARTAGÉES').replace('Conservation locale pendant cette visite.','Notes enregistrées dans la session partagée.').replaceAll('HORLOGE LOCALE','HORODATAGES ENREGISTRÉS').replace('horodatages locaux','horodatages enregistrés').replace('Horodatages locaux','Horodatages enregistrés').replace('enregistrées sur ce téléphone','enregistrées pendant cette session');
 // The server's role-filtered projection is the only source of pose GPS.
 // A blind participant must not recover a hidden route from the scent layer.

 const replayPoints=corridorAllowed?pose.segments.flat().filter(point=>Number.isFinite(point?.timestamp)&&point.timestamp>1e12&&Number.isFinite(point?.latitude)&&Number.isFinite(point?.longitude)):[];
 const replayControls=replayPoints.length>=2?`<div class="coaching-scent-replay"><label>Relecture progressive de la pose <input type="range" data-scent-replay min="2" max="${replayPoints.length}" value="${replayPoints.length}" step="1" aria-label="Progression de la pose GPS"></label><output data-scent-replay-label>${replayPoints.length} / ${replayPoints.length} points GPS</output><p>Relecture de la géométrie enregistrée. ${historicalReady?'Le couloir estimé utilise le vent historique enregistré pour cette pose.':'Le couloir olfactif exige un relevé météo historique fiable, indisponible pour cette pose.'}</p></div>`:'';
 // Reuse the canonical two-track map. The replay slider edits the recorded
 // pose reference, leaving the driver's recorded search unchanged.
 if(corridorAllowed&&tab==='map'){
  const marker='class="real-map-reader"',at=html.indexOf(marker);
  if(at!==-1){
   html=html.replace(marker,`class="real-map-reader coaching-scent-review" data-gps-session-id="${e(p.id)}" data-gps-corridor-allowed="true" data-gps-corridor-basis="coaching-pose" data-gps-corridor-review="true" data-gps-corridor-history="${e(JSON.stringify(p.weatherHistory||[]))}" data-gps-corridor-weather="${e(JSON.stringify(p.weatherSnapshot||null))}" data-scent-replay-target="${search?'reference':'pose'}"`);
   const end=html.indexOf('</section>',at);
   const controls=`<h2>Couloir olfactif · débriefing</h2><p>${e(historicalStatus)}</p>${replayControls}<div class="remote-scent-controls"><button type="button" data-corridor-toggle aria-pressed="false" ${historicalReady?'':'disabled'}>${historicalReady?'Masquer le couloir':'Météo historique indisponible'}</button><small data-corridor-status>${e(historicalStatus)}</small></div>`;
   html=html.slice(0,end)+controls+html.slice(end);
  }
 }

 const action=(id,label)=>`<button type="button" class="button button-${id==='archive'?'gold debrief-archive':'dark'}" data-remote="${id}" ${busy?'disabled':''}>${label}</button>`;
 const permission=p.archivePermission||{};
 const archive=p.phase==='DEBRIEF'?(permission.canManageArchive?action(permission.status==='active'?'revoke-archive':'grant-archive',permission.status==='active'?'Retirer l’autorisation d’archiver au Coach':'Autoriser le Coach à archiver'):'')+(permission.canArchive?action('archive','Archiver la session'):''):'';
 return html+(p.assistSummary&&tab==='summary'?'<aside class="card"><strong>Double aveugle assisté</strong><p>'+(p.driverChoice?'Choix du conducteur':'Réglages imposés')+'</p>'+assistSummary(p.assistSummary)+'</aside>':'')+(tab!=='map'&&search?.departures?.length?attemptSummary({...search,activeMs:p.searchActiveMs}).replace(/<input[^>]*>/g,'').replace('Cochez les tracés à comparer. ',''):'')+(Number.isInteger(p.assistPeriods)?'<aside class="card">Double aveugle assisté · Périodes de précision GPS insuffisante détectées : '+p.assistPeriods+'</aside>':'')+gpsJournal(pose,"pose")+gpsJournal(search,"search")+DataExportsPanel({user:{user_id:profile?.id},domain:'coaching'})+`<div class="coaching-shared-debrief-actions">${archive}${action('home','Retour aux sessions')}</div>`;
}
