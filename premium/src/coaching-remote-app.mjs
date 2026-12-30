import {portrait,friend,tier} from './field-identity.mjs';
import {modeBadge,observerStats,updateObserver} from './coaching-observer.mjs';
import {driverDialog,driverPreferences,assistSummary,createAssistAudio,editAssist,testButton,advice} from './coaching-assistance-ui.mjs';
import {gpsJournal,coachingGpsAlert} from './gps-continuity.mjs';
import {TeamMessageCard,TeamMessageHeading,unreadTeamMessages} from './coaching-team-messages.mjs';
import {DepartureNavigation} from './operational-intake.mjs';
import {CoachingHeadingButton} from './coaching-map-heading.mjs';
import {mountFieldMedia} from './field-media.mjs';
import {resolvePremiumAccess} from './premium-access-policy.mjs';
import {liveCameraTrack,syncCoachingVideo} from './coaching-video-pilot.mjs';
import {createCoachingGuestDemoControls} from './coaching-guest-demo-controls.mjs';
import {TraceurSourceActions,TraceurPreparationSheet,SharedCoachingClosed,SharedReviewFrame} from './coaching-shared-review.mjs';
import {performPoseHandoff,poseHandoffStatus} from './coaching-pose-handoff.mjs';
import {requestCoachingLiveEnd,flushCoachingLiveEnds} from './coaching-live-exit.mjs';
import {canJoinCoaching} from './coaching-invitation-policy.mjs';
import {briefingPhotos} from './coaching-briefing.mjs';
import {createCorridorWeatherService} from './coaching-corridor-weather.mjs';
import {sharedCoachingEntry} from './coaching-shared-entry.mjs';
import {createDataExportController} from './data-exports-client.mjs';
import {SharedCoachingDebrief} from './coaching-shared-debrief.mjs';
import {SharedCoachingCockpit,sharedCockpitClock} from './coaching-shared-cockpit.mjs';
import {createSharedCoachingWizard} from './coaching-shared-wizard.mjs';
import {readTrackGpxFile} from './track-gpx-import.mjs';
import {remoteCompletionPanels} from './coaching-remote-panels.mjs';
import {createTrackLibrary} from './track-library.mjs';
import {remoteGpxInput,remotePreparedInput} from './coaching-remote-reference.mjs';
import {createClient} from './vendor/supabase-client.mjs';
import {COACHING_REMOTE as config} from './coaching-remote-config.mjs';
import {createCoachingRemoteAuth} from './coaching-remote-auth.mjs';
import {bindRemotePageLifecycle,remoteIdentityInvalidated} from './coaching-remote-lifecycle.mjs';
import {createCoachingRemoteController} from './coaching-remote-controller.mjs';
import {escapeHTML as e} from './components.mjs';
import {paintProgress} from './coaching-local-progress.mjs';
import {GpsMapMarkup,mountGpsMaps,destroyGpsMaps,mountedGpsMap} from './coaching-gps-screen.mjs';
import {GpsMapStage,GpsButton,GpsTouchLockMarkup} from './coaching-gps-ui.mjs';
export function mountRemoteCoaching({root,client=createClient(config.url,config.publishableKey),preferList=false,embedded=false,dogs=[],getTracks=null,primaryDogId=null,resumeStoredSession=true,entry='create',sessionId=null,openMessages=false,initialTab='summary',initialWizardState=null,onWizardChange=()=>{},onProjection=()=>{},onSessions=()=>{},onCreated=()=>{},onDogLink=()=>{},associationMarkup=()=>'',resolveJumolfPreparation=p=>p}={}){
const auth=createCoachingRemoteAuth({client,allowedProjectRef:config.projectRef});
let disposed=false,pointerActive=false,deferredRender=false;const cleanups=[];const drafts={};
function listen(target,type,fn){target.addEventListener(type,fn);cleanups.push(()=>target.removeEventListener(type,fn));}
const tracks=(allSources=false)=>profile?(getTracks?getTracks(profile.id):createTrackLibrary({storage:localStorage,ownerId:profile.id}).list()).filter(t=>t.ownerId==='self'&&t.geometry?.points?.every(p=>p.space==='wgs84')&&(allSources||state.projection?.traceType!=='gpx'||t.source==='gpx')):[];
const roleLabel={traceur:'Traceur',driver:'Conducteur',coach:'Coach',observer:'Observateur'},phaseLabel={PREPARATION:'Session créée · participants attendus',LAYING:'Pose en cours',TRACK_FINISHED:'Pose terminée',SEARCH_READY:'Recherche prête',SEARCH_RUNNING:'Recherche en cours',DEBRIEF:'Débrief partagé',LAYING_WAIT:'Retour au départ attendu',ARCHIVED:'Session archivée',CANCELLED:'Session annulée',INTERRUPTED:'Session interrompue',LEFT:'Participation arrêtée'};
const audioAssist=createAssistAudio(syncAssistStatus);
let assistTimer,assistDialog,selectedAssist,shownAssist;
function chooseAssist(p){
 const key=profile.id+':'+p.id;
 shownAssist=key;
 assistDialog=driverDialog({id:profile.id,value:selectedAssist?.key===key?selectedAssist.config:driverPreferences(profile.id,p.assistance),audio:audioAssist,confirm:config=>{
  if(state.projection?.id!==p.id||!state.projection.driverChoice)return;
  selectedAssist={key,config};render();
 }});
}
function syncAssistStatus(){
 clearTimeout(assistTimer);
 const p=state.projection;
 const host=root.querySelector('.shared-terrain')||root.querySelector('[data-remote-session-id]');
 if(!host)return;
 let box=host.querySelector('[data-assist-live]');
 const info=audioAssist.visual();
 if(p?.role==='driver'&&p.assistance&&p.phase==='SEARCH_RUNNING'&&p.trackingState==='active'){
  const now=Date.now();
  const expiries=[p.assistSignal?.time,p.search?.segments?.at(-1)?.at(-1)?.timestamp]
   .filter(t=>Number.isFinite(t)&&Math.abs(now-t)<=10000);
  if(expiries.length)assistTimer=setTimeout(syncAssistStatus,Math.min(...expiries)+10001-now);
 }
 if(!info||!p?.assistance||p.role!=='driver'||sharedSheet){box?.remove();return;}
 if(!box){
  box=document.createElement('aside');box.dataset.assistLive='';
  box.innerHTML='<span role="alert"></span><button type="button" data-assist-retry hidden></button>';
  host.append(box);
 }
 const message=box.firstElementChild,button=box.lastElementChild;
 if(message.textContent!==info.message)message.textContent=info.message;
 button.hidden=!info.button;
 if(info.button){
  button.textContent=info.button;

 }
}
let wizard=null,teamCatalogue=null,teamRefresh=null,sharedSheet=null,sharedDebriefTab=initialTab;
let opening=(sessionId||(resumeStoredSession&&!preferList&&sessionStorage.getItem('piste.remote.session')))?{id:sessionId||sessionStorage.getItem('piste.remote.session'),error:''}:null;
let initializing=true;
const seenMessages=new Set();
let messageSession=null,firstUnread=null,messageObserver=null,receipt=null,attemptedVersion=null;
let messageScroll=null;
function updateMessageViewport(){
 const sheet=root.querySelector('.shared-message-sheet:not([hidden])');
 const viewport=window.visualViewport;
 if(!sheet||!viewport)return;
 sheet.style.setProperty('--message-viewport-height',viewport.height+'px');
 sheet.style.setProperty('--message-viewport-top',viewport.offsetTop+'px');
}
function updateMessageBadge(p){
 const button=root.querySelector('[data-remote="open-messages"]');
 if(!button)return;
 const unread=unreadTeamMessages(p).filter(message=>!seenMessages.has(String(message.id))).length;
 const badge=button.querySelector('[data-coaching-message-badge]');
 if(!badge)return;
 badge.hidden=!unread;
 badge.textContent=unread?String(unread):'';
 button.setAttribute('aria-label',unread?`Messages, ${unread} non lu${unread>1?'s':''}`:'Messages');
}
function syncVisibleMessages(p){
 const unread=unreadTeamMessages(p);
 if(receipt||p?.version===attemptedVersion||!unread.length||unread.some(message=>!seenMessages.has(String(message.id))))return;
 attemptedVersion=p.version;
 receipt=controller.markVisibleMessages(p.id,new Set(seenMessages)).catch(()=>{}).finally(()=>{
  receipt=null;
  if(!disposed&&state.projection&&(state.projection.id!==p.id||state.projection.version!==p.version))syncVisibleMessages(state.projection);
 });
}
function watchMessages(p,{restoreScroll=true}={}){
 messageObserver?.disconnect();
 const list=root.querySelector('.shared-message-sheet [data-remote-messages], .remote-shell [data-remote-messages]');
 if(!p||!list||!list.getClientRects().length||document.visibilityState==='hidden'||typeof IntersectionObserver!=='function')return;
 updateMessageViewport();
 if(restoreScroll&&messageScroll)list.scrollTop=messageScroll.bottom?list.scrollHeight:messageScroll.top;
 else if(restoreScroll&&sharedSheet==='messages'){
  const divider=list.querySelector('[data-team-new-messages]');
  list.scrollTop=divider?divider.offsetTop: list.scrollHeight;
 }
 messageObserver=new IntersectionObserver(entries=>{
  if(disposed||state.projection?.id!==p.id||!list.isConnected||!list.getClientRects().length||document.visibilityState==='hidden')return;
  for(const entry of entries){
   if(entry.intersectionRatio<.8)continue;
   seenMessages.add(entry.target.dataset.teamUnread);
   entry.target.removeAttribute('data-team-unread');
   messageObserver.unobserve(entry.target);
  }
  updateMessageBadge(state.projection);
  syncVisibleMessages(state.projection);
 },{root:null,threshold:.8});
 for(const item of list.querySelectorAll('[data-team-unread]'))messageObserver.observe(item);
 syncVisibleMessages(p);
}

let profile=null,state={projection:null,status:'',pending:false,gpsRunning:false},sessions=[],invitation=null,notice='',busy=false,rendering=false;
function paintLocal(){
 if(disposed||!state?.projection)return;
 const cockpit=root.querySelector('.shared-terrain[data-coaching-heading="active"]');
 if(!cockpit||cockpit.dataset.gpsSessionId!==state.projection.id)return;
 const row=mountedGpsMap(cockpit.querySelector('[data-gps-map]'));
 paintProgress(row,controller.localFrame(),state.gpsRunning);
}
const controller=createCoachingRemoteController({client,onLocal:paintLocal,weatherService:createCorridorWeatherService(),onWalkingFix:(sessionId,fix,heading,speed)=>{
 const cockpit=root.querySelector('.shared-terrain[data-coaching-heading="active"]');
 if(cockpit?.dataset.gpsSessionId===sessionId)mountedGpsMap(cockpit.querySelector('[data-gps-map]'))?.heading?.onFix(fix,heading,speed);
},onChange:view=>{audioAssist.update(view.projection);onProjection(view.projection,state?.projection?.id);state={...view,projectionAt:view.projection?.version===state.projection?.version?state.projectionAt:Date.now()};const editing=!busy&&root.contains(document.activeElement)&&document.activeElement.closest('[data-remote-form]');if(pointerActive||editing)deferredRender=true;else if(!rendering)render();}});
const button=(id,label)=>GpsButton('remote',id,label,busy||state.pending?'disabled':'');
const cockpitKey=p=>p&&[profile?.id,p.id,p.role,p.mode,p.poseRecorder,p.role===p.poseRecorder&&['PREPARATION','LAYING','TRACK_FINISHED','LAYING_WAIT'].includes(p.phase)?'pose':'search'].join(':');
function reuseCockpit(previous,next){
 // Keep Leaflet, its camera, controls and touch guard alive. Only the authorized
 // projection and surrounding HUD change; a GPS status is not a new map.
 const before=previous.querySelector('[data-gps-map]'),after=next.querySelector('[data-gps-map]');
 for(const name of ['gpsPose','gpsReference','gpsPlanned','gpsEvents','gpsContext','gpsWaiting']){
  if(after.dataset[name]===undefined)delete before.dataset[name];else before.dataset[name]=after.dataset[name];
 }
 const stage=previous.querySelector('.gps-map-stage'),lock=previous.querySelector('.gps-touch-lock-panel');
 const oldCamera=stage.querySelector('.gps-map-controls>[data-coaching-video]');
 const nextCamera=next.querySelector('.gps-map-controls>[data-coaching-video]');
 if(oldCamera&&!nextCamera)oldCamera.remove();
 if(!oldCamera&&nextCamera)stage.querySelector('.gps-map-controls').append(nextCamera);
 const children=[...next.childNodes].map(node=>node.matches?.('.gps-map-stage')?stage:node.matches?.('.gps-touch-lock-panel')?lock:node);
 previous.className=next.className;
 for(const name of Object.keys(previous.dataset))if(!(name in next.dataset))delete previous.dataset[name];
 Object.assign(previous.dataset,next.dataset);previous.replaceChildren(...children);return previous;
}
async function videoAccessToken(){
 const {data}=await client.auth.getSession();
 return data?.session?.access_token||null;
}
const guestDemo=createCoachingGuestDemoControls({getAccessToken:videoAccessToken});
function render(){
 if(disposed)return;
 renderCockpit();paintLocal();
 const assist=state.projection;
 if(!assist?.driverChoice||!profile||opening||shownAssist!==profile.id+':'+assist.id)assistDialog?.close();
 if(assist?.driverChoice&&assist.role==='driver'&&profile&&!opening&&shownAssist!==profile.id+':'+assist.id)chooseAssist(assist);
 if(!assist){shownAssist=null;selectedAssist=null}
 syncAssistStatus();
 if(embedded&&root.isConnected)guestDemo.mount(root.querySelector('.shared-session-sheet[data-panel="session"]:not([hidden])'),profile,state.projection);
 if(embedded&&root.isConnected){
  syncCoachingVideo(root,{ownerId:profile?.id,getAccessToken:videoAccessToken});
  mountFieldMedia(root,profile?.id,liveCameraTrack,controller.localMediaFix,async(sessionId,photo)=>{
   const p=state.projection;
   if(p?.id!==sessionId||p.role!=='traceur'||p.mode!=='normal'||p.phase!=='LAYING')return false;
   await controller.command('mark-traceur-photo',photo);
   return true;
  });
 }
}
function renderCockpit(){if(root.querySelector('.gps-touch-lock-panel:not([hidden])')){deferredRender=true;return;}deferredRender=false;const inviteRole=root.querySelector('[data-remote-form=invite] [name=role]')?.value;const focused=root.contains(document.activeElement)?{name:document.activeElement.name,form:document.activeElement.closest('[data-remote-form]')?.dataset.remoteForm,start:document.activeElement.selectionStart,end:document.activeElement.selectionEnd}:null;root.setAttribute('aria-busy',String(busy||Boolean(opening&&!opening.error)));rendering=true;const p=state.projection;
 const previousMessages=root.querySelector('.shared-message-sheet [data-remote-messages]');
 messageScroll=previousMessages?{top:previousMessages.scrollTop,bottom:previousMessages.scrollHeight-previousMessages.clientHeight-previousMessages.scrollTop<12}:null;
 if(messageSession!==p?.id){
  delete drafts.message;delete drafts.note;delete drafts.noteRevision;
  messageSession=p?.id;seenMessages.clear();firstUnread=null;attemptedVersion=null;messageScroll=null;}
 messageObserver?.disconnect();
 const previous=root.querySelector('.shared-terrain'),retainedCockpit=embedded&&!opening&&['PREPARATION','LAYING','TRACK_FINISHED','LAYING_WAIT','SEARCH_READY','SEARCH_RUNNING'].includes(p?.phase)&&previous?.dataset.remoteViewKey===cockpitKey(p)?previous:null;if(!retainedCockpit)destroyGpsMaps({preserveView:embedded});root.classList.toggle('remote-shell',!embedded||Boolean(p)&&!retainedCockpit);
 const head=`<div class="remote-topbar"><a href="/" class="back-link">← PISTE</a>${profile&&!embedded?'<button type="button" class="button button-dark" data-remote="logout">Se déconnecter</button>':''}</div><header><span class="eyebrow">PISTE · COACHING PARTAGÉ</span><h1>${p?'Vous et '+e(p.dog):embedded?(entry==='list'?'Mes sessions Coaching':'Préparer une session'):'Une session, plusieurs téléphones.'}</h1><p>${profile?e(profile.name):'Accès privé V2 · comptes autorisés uniquement'}</p>${profile?.qa?'<p class="badge cyan">Compte de test · données QA séparées</p>':''}</header><p class="remote-notice" role="status" data-remote-status>${e(notice||state.status||(profile?'Votre espace Coaching est prêt.':'Connectez-vous pour rejoindre une session.'))}</p>`;
 if(opening&&(initializing||profile||opening.error)){root.innerHTML=`<section class="card" data-remote-opening role="status" aria-live="polite"><span class="eyebrow">COACHING PARTAGÉ</span><h1>${opening.error?'Ouverture de la session impossible':'Ouverture de votre session…'}</h1><p>${e(opening.error||'Chargement de la carte et de votre rôle autorisé.')}</p>${opening.error?'<button type="button" class="button button-dark" data-remote="retry-open">Réessayer l’ouverture</button>':''}<a class="button button-dark" href="/sessions">Retour aux sessions</a></section>`;rendering=false;return;}
 if(!profile&&embedded){root.innerHTML=`<p class="remote-notice" role="status">${e(notice||'Chargement de votre espace Coaching…')}</p>`;rendering=false;return;}
 if(!profile){root.innerHTML=head+`<section class="card"><h2>Connexion privée</h2><form data-remote-form="login"><label>E-mail<input name="email" type="email" autocomplete="username" required></label><label>Mot de passe<input name="password" type="password" autocomplete="current-password" required></label><button class="button button-gold" ${busy?'disabled':''}>Se connecter</button></form><p><a href="/auth/forgot">Mot de passe oublié</a> · <a href="/auth/signup">Créer un compte PISTE</a></p><p>Les comptes de démonstration de l’application ne donnent pas accès à cet espace.</p></section>`;rendering=false;return;}
 if(!p&&embedded){
  if(!wizard){wizard=createSharedCoachingWizard({profile,dogs,primaryDogId,initialState:initialWizardState,resolveJumolfPreparation,onChange:onWizardChange,getTracks:tracks});if(teamCatalogue)wizard.setTeamCatalogue(teamCatalogue);}
  const list=`<section class="card"><h2>Mes sessions</h2>${sessions.length?sessions.map(s=>`<p><button class="button button-dark" data-remote-session="${e(s.id)}">${e(s.dog)} · ${e(phaseLabel[s.phase]||s.phase)}</button></p>`).join(''):'<p>Aucune session partagée pour le moment.</p>'}<button class="button button-dark" data-remote="refresh-list">Actualiser les sessions</button></section>`;
  const join=`<details class="card"><summary>Rejoindre une session avec une invitation</summary><form data-remote-form="join"><label>Code d’invitation<textarea name="invitation" required rows="3"></textarea></label><button class="button button-gold">Rejoindre la session</button></form></details>`;
  root.innerHTML=entry==='list'?head+`<a class="button button-gold" href="/new-session">Nouvelle session Coaching</a>`+list+join:wizard.render(notice,busy)+(profile.coaching_team_version===1&&!teamCatalogue?'<button class="button button-dark" data-remote="refresh-team">Réessayer le chargement des amis</button>':'');
  rendering=false;return;
 }
 if(!p){root.innerHTML=head+`<section class="card"><h2>Créer une session Coaching</h2><p>Terrain direct, tracé créé ou GPX · GPS partagé.</p><form data-remote-form="create"><label>Chien<input name="dogName" placeholder="Chien du Conducteur · facultatif pour le Traceur" maxlength="80"></label><label>Mode<select name="mode"><option value="normal">Normal</option><option value="simple_blind">Simple aveugle</option><option value="full_blind">Double aveugle</option></select></label><label>Type de tracé<select name="traceType"><option value="direct">Terrain direct</option><option value="prepared">Tracé créé · bibliothèque personnelle</option><option value="gpx">GPX importé · Traceur avec application</option></select></label><label>Parcours de pose<select name="scenario"><option value="connected_traceur">Traceur avec application</option><option value="self_trace">Solo · je pose puis je recherche</option><option value="external_traceur">Traceur externe · sans pose enregistrée</option><option value="external_driver_recorded">Traceur externe · pose enregistrée par le Conducteur</option></select></label><p data-external-note hidden>Le Traceur externe n’a aucune position GPS partagée. L’enregistrement de pose par le Conducteur est réservé au mode Normal.</p><label>Votre fonction<select name="role"><option value="traceur">Traceur</option><option value="driver">Conducteur</option></select></label><button class="button button-gold" ${busy?'disabled':''}>Créer la session partagée</button></form></section><section class="card"><h2>Rejoindre une session</h2><form data-remote-form="join"><label>Code d’invitation<textarea name="invitation" required rows="3" placeholder="Collez le code transmis par le créateur"></textarea></label><button class="button button-dark" ${busy?'disabled':''}>Rejoindre la session</button></form></section><section class="card"><h2>Mes sessions</h2><button class="button button-dark" data-remote="refresh-list">Actualiser les sessions</button>${sessions.map(s=>`<p><button class="button button-dark" data-remote-session="${e(s.id)}">${e(s.dog)} · ${e(phaseLabel[s.phase]||s.phase)}</button></p>`).join('')}</section>`;rendering=false;return;}
 if(embedded&&['DEBRIEF','ARCHIVED'].includes(p.phase)){
  root.classList.remove('remote-shell');
  root.innerHTML=`<section data-remote-session-id="${e(p.id)}" data-remote-phase="${e(p.phase)}" data-remote-version="${p.version}">${SharedReviewFrame(SharedCoachingDebrief(p,{tab:sharedDebriefTab,profile,drafts,busy:busy||state.pending,notice})+associationMarkup(p))}</section>`;
  mountGpsMaps({document,L:globalThis.L});
  if(focused?.name){const input=root.querySelector(`[data-remote-form="${focused.form}"] [name="${focused.name}"]`);input?.focus({preventScroll:true});if(input?.setSelectionRange&&focused.start!==null)try{input.setSelectionRange(focused.start,focused.end);}catch{}}
  rendering=false;return;
 }
 if(embedded&&['CANCELLED','INTERRUPTED','LEFT'].includes(p.phase)){
  root.classList.remove('remote-shell');
  root.innerHTML=`<section data-remote-session-id="${e(p.id)}" data-remote-phase="${e(p.phase)}" data-remote-version="${p.version}">${SharedReviewFrame(SharedCoachingClosed(p,{notice}))}</section>`;
  mountGpsMaps({document,L:globalThis.L});rendering=false;return;
 }
 let actions='';const poseRecorder=p.poseRecorder??(p.scenario==='external_traceur'?null:'traceur');
 if(p.role===poseRecorder){if(p.phase==='PREPARATION'){const entryView=sharedCoachingEntry(p);if(entryView.action)actions=button(entryView.action,entryView.label);}if(p.phase==='LAYING')actions=button('finish-pose','Terminer la pose de la piste');if(p.phase==='TRACK_FINISHED')actions=button('in-place',poseRecorder==='driver'&&p.scenario!=='self_trace'?'Le traceur est en place':'Je suis en place')+button('return-later','Revenir plus tard');}if(p.scenario==='external_traceur'&&p.phase==='PREPARATION'&&(p.role==='driver'||p.role==='coach'&&p.ownerId===profile.id))actions=button('external-ready','Le traceur est en place');if(p.role==='driver'){if(p.scenario==='self_trace'&&p.phase==='LAYING_WAIT')actions=button('return-start','Je suis revenu au départ');if(p.phase==='SEARCH_READY')actions=button('start-search','Démarrer la recherche');if(p.phase==='SEARCH_RUNNING')actions=button(p.trackingState==='paused'?'resume-search':'pause-search',p.trackingState==='paused'?'Reprendre':'Pause')+button('finish-search','Terminer la recherche');}if(p.role==='coach'&&p.phase==='SEARCH_RUNNING')actions=button(p.trackingState==='paused'?'resume-search':'pause-search',p.trackingState==='paused'?'Reprendre':'Pause');
 if(p.assistance&&p.role==='driver'){
  if(p.driverChoice)actions+=button('driver-assist','Mon assistance');
  else if(p.phase==='SEARCH_READY')actions+=testButton+'<small data-assist-feedback role="status">Réglages imposés · '+assistSummary(p.assistance)+'</small>';
 }
 actions+=TraceurSourceActions(p,{busy:busy||state.pending});
 if(!state.gpsRunning&&(p.role===poseRecorder&&p.phase==='LAYING'||p.role==='driver'&&p.phase==='SEARCH_RUNNING'))actions+=button('resume-gps','Reprendre le GPS');
 if(state.gpsRunning)actions+=GpsButton('gps','touch-lock','Verrouiller l’écran tactile');
 if(notice&&['TRACK_FINISHED','SEARCH_READY','LAYING_WAIT'].includes(p.phase))actions+=`<p class="pose-handoff-notice" role="status">${e(notice)}</p>`;
 const recordingPose=p.role===poseRecorder&&['PREPARATION','LAYING','TRACK_FINISHED'].includes(p.phase);
 // Never derive blind-mode permission from the existence of a visible map alone.
 const scentAuthorized=!!p.pose&&Array.isArray(p.pose.segments)&&(p.mode==='normal'||(p.mode==='simple_blind'&&['traceur','coach'].includes(p.role)));
 const scentMarkup=scentAuthorized?`<div class="remote-scent-controls"><button type="button" data-corridor-toggle aria-pressed="false" title="Afficher ou masquer le couloir olfactif">☁ Odeurs</button><small data-corridor-status>Couloir estimé · météo indicative</small></div>`:'';
 const primary=(recordingPose?p.pose:p.search)||p.search||p.pose||{phase:'before',segments:[],distanceM:0,elapsedMs:0},reference=primary===p.pose?p.search:p.pose,planned=p.reference?.geometry||(p.referenceStart?{provenance:'departure-only',phase:'before',segments:[[p.referenceStart]],showArrival:false}:null),poseDistance=p.pose?(p.pose.distanceM/1000).toFixed(2)+' km':p.poseStatus==='unavailable'?'Tracé de pose indisponible':p.poseStatus==='pending'?'Pose non démarrée':'Masquée ou indisponible',searchDistance=p.search?(p.search.distanceM/1000).toFixed(2)+' km':p.phase==='PREPARATION'?'Recherche non démarrée':'Masquée ou indisponible',seconds=p.searchActiveMs===null?'—':Math.floor(p.searchActiveMs/1000)+' s';
 root.innerHTML=head+`<section data-remote-session-id="${e(p.id)}" data-remote-phase="${e(p.phase)}" data-remote-version="${p.version}"><div class="remote-row"><span class="badge cyan">${e(roleLabel[p.role])}</span>${modeBadge(p)}<button class="button button-dark" data-remote="refresh">Actualiser</button></div>${p.scenario&&p.scenario.startsWith('external_')?`<p data-remote-external>Traceur externe · sans application · aucune position GPS du Traceur.${p.poseRecorder==='driver'?' Pose enregistrée par le Conducteur.':''}</p>`:''}${p.traceType==='gpx'?`<section class="card" data-remote-gpx><h2>Référence GPX</h2><p data-remote-reference-status>${p.reference?e(p.reference.name)+' · référence préparée, distincte du GPS réel':p.referenceStatus==='hidden'?'Référence masquée pour votre fonction.':'En attente de l’import par le Traceur.'}</p>${p.role===poseRecorder&&p.phase==='PREPARATION'?`<form data-remote-form="gpx"><label>Fichier GPX<input name="gpxFile" type="file" accept=".gpx,application/gpx+xml" required></label><button class="button button-dark" ${busy?'disabled':''}>${p.reference?'Remplacer le GPX':'Importer le GPX'}</button></form><p>Le fichier prépare le parcours. L’approche n’enregistre ni pose GPS, ni distance, ni chrono.</p>`:''}</section>`:''}<p class="remote-phase">${e(poseHandoffStatus(p)||phaseLabel[p.phase])}${p.trackingState==='paused'?' · En pause':''}</p><section class="tracer-gps" data-gps-live data-gps-kind="${recordingPose?'pose':'search'}" data-gps-session-id="${e(p.id)}" data-gps-corridor-allowed="${scentAuthorized}" data-gps-corridor-basis="coaching-pose" ${p.role==='coach'&&p.mode==='full_blind'&&p.pose?`data-gps-tracer-marker="${primary===p.pose?'primary':'reference'}"`:''}>${GpsMapStage(GpsMapMarkup(primary,reference,p.traceurPhotoMarkers,planned))}${GpsTouchLockMarkup()}${scentMarkup}<div class="gps-actions">${actions}${state.pending?`<p class="gps-start-status" role="status">${e(state.status||'Acquisition GPS en cours…')}</p>`:''}</div></section>${p.role==='observer'?'<div class="observer-stats">'+observerStats(p,state)+'</div>':`<div class="remote-grid card" data-session-progress><div>Pose<strong data-remote-pose-distance>${e(poseDistance)}</strong></div><div>Recherche<strong data-remote-search-distance>${e(searchDistance)}</strong></div>${p.searchActiveMs>0||p.phase==='SEARCH_RUNNING'?`<div>Temps actif<strong>${e(seconds)}</strong></div>`:''}</div>`}${['DEBRIEF','ARCHIVED'].includes(p.phase)?`<section class="card"><h2>Débrief partagé</h2><p>${p.poseStatus==='unavailable'?'Tracé de pose indisponible. La recherche cyan reste consultable.':'La pose rouge et la recherche cyan sont consultables ensemble.'} Les données terrain sont figées.</p></section>`:''}<section class="card" data-session-team><h2>L’équipe</h2>${p.team.map(a=>`<p>${p.mode==='full_blind'&&a.role==='traceur'?e(a.name):friend(a.id,a.name)} · ${e(roleLabel[a.role])}${a.left?' · Participation arrêtée':''}</p>`).join('')}${(p.pendingTeam||[]).filter(a=>a.status==='pending').map(a=>profile.coaching_invitations_version===1?`<p>${e(teamCatalogue?.contacts.find(c=>c.id===a.recipientId)?.name||'Participant sélectionné')} · ${e(roleLabel[a.role])} · Réponse à l’invitation attendue sur son accueil.</p>`:`<p><button class="button button-dark" data-remote-invite-person="${e(a.recipientId)}" data-role="${e(a.role)}">Préparer l’invitation · ${e(teamCatalogue?.contacts.find(c=>c.id===a.recipientId)?.name||'Participant sélectionné')} · ${e(roleLabel[a.role])}</button></p>`).join('')}${embedded&&invitation&&!busy?`<label>Code à transmettre<textarea class="remote-invite" data-remote-invitation readonly rows="4">${e(invitation)}</textarea></label><p>À transmettre uniquement au participant prévu. Valable une fois, pendant 24 heures.</p>`:''}</section>${!embedded&&p.ownerId===profile.id&&canJoinCoaching(p.phase)?`<section class="card"><h2>Inviter un participant</h2><form data-remote-form="invite"><label>Fonction<select name="role">${(p.scenario==='external_traceur'?['driver','coach','observer']:p.scenario&&p.scenario!=='connected_traceur'?['coach','observer']:['driver','traceur','coach','observer']).filter(r=>r==='observer'||!p.team.some(m=>m.role===r)&&!(p.pendingTeam||[]).some(a=>a.role===r&&a.status==='pending')).map(r=>`<option value="${r}">${roleLabel[r]}</option>`).join('')}</select></label><button class="button button-dark">Créer un code privé</button></form>${invitation&&!busy?`<label>Code à transmettre<textarea class="remote-invite" data-remote-invitation readonly rows="4">${e(invitation)}</textarea></label><p>À transmettre uniquement au participant prévu. Valable une fois, pendant 24 heures.</p>`:''}</section>`:''}${p.ownerId===profile.id&&p.liveEnded&&['LAYING','TRACK_FINISHED','LAYING_WAIT','SEARCH_READY','SEARCH_RUNNING'].includes(p.phase)?`<section class="card"><p>La diffusion est arrêtée. La séance reste enregistrée.</p><button type="button" class="button button-gold" data-remote="start-live" ${busy?'disabled':''}>Reprendre le Live</button></section>`:''}${remoteCompletionPanels(p,{profile,busy:busy||state.pending,drafts,tracks:tracks(),includeMessages:!embedded,seenMessages})}<button class="button button-dark" data-remote="home">Retour aux sessions</button></section>`;
 if(embedded&&['PREPARATION','LAYING','TRACK_FINISHED','LAYING_WAIT','SEARCH_READY','SEARCH_RUNNING'].includes(p.phase)){
  root.classList.remove('remote-shell');
  const session=root.querySelector('[data-remote-session-id]');
  if(associationMarkup(p))session.insertAdjacentHTML('beforeend',associationMarkup(p));
  const previousScroll=root.querySelector('.shared-session-sheet[data-panel="session"]')?.scrollTop||0;
  const panels=[...session.children].filter(el=>!el.matches('.remote-row,.remote-phase,[data-remote-external],.tracer-gps'));
  const mediaPremium=profile.permissions?.premium===true&&resolvePremiumAccess({
   adminRole:profile.admin_role,premiumEntitlement:profile.premium_entitlement
  }).premium;
  const wrapper=document.createElement('div');wrapper.innerHTML=SharedCoachingCockpit(p,state,{actions,notice,mediaPremium,seenMessages});
  let cockpit=wrapper.firstElementChild;cockpit.classList.add('shared-terrain');cockpit.dataset.atlasPremium=String(mediaPremium);cockpit.dataset.remoteViewKey=cockpitKey(p);
  if(p.role==='driver'||p.role==='traceur'&&p.role===poseRecorder){
   const active=p.phase==='LAYING'&&p.role===poseRecorder||p.phase==='SEARCH_RUNNING'&&p.role==='driver';
   cockpit.dataset.coachingHeading=active?'active':'standby';
   cockpit.querySelector('[data-gps-center]')?.insertAdjacentHTML('afterend',CoachingHeadingButton);
  }
  if(mediaPremium&&p.role==='traceur'&&p.role===poseRecorder&&['LAYING','TRACK_FINISHED','LAYING_WAIT'].includes(p.phase)){
   const stage=(retainedCockpit||cockpit).querySelector('.gps-map-stage');
   if(stage)Object.assign(stage.dataset,{fieldMap:'',fieldLive:'',fieldSession:p.id,fieldType:'coaching'});
  }
  const panel=document.createElement('section');panel.className='tracer-sheet shared-session-sheet remote-shell';panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label',sharedSheet==='messages'?'Messages de la session':'Options de la session');panel.classList.toggle('shared-message-sheet',sharedSheet==='messages');panel.hidden=!sharedSheet;
  panel.innerHTML='<button type="button" class="button button-dark shared-close" data-remote="close-session">Fermer</button>';
  if(sharedSheet==='session'){
   panel.dataset.panel='session';
   panel.innerHTML='<header class="session-panel-heading"><h2>Session</h2><button type="button" class="button button-dark" data-remote="close-session">Fermer</button></header>';
   panel.insertAdjacentHTML('beforeend',DepartureNavigation(p.departure,p.departure?.kind==='rendezvous'?'Rejoindre le rendez-vous':'Rejoindre le départ',{inline:true})||'<p>Point de départ en attente</p>');
   if(p.role==='coach'&&p.phase==='PREPARATION'&&p.traceType==='direct')panel.insertAdjacentHTML('beforeend',`<details><summary>Placer un rendez-vous</summary><form data-remote-form="rendezvous"><label>Latitude<input name="latitude" type="number" step="any" min="-90" max="90" required value="${e(p.departure?.latitude??'')}"></label><label>Longitude<input name="longitude" type="number" step="any" min="-180" max="180" required value="${e(p.departure?.longitude??'')}"></label><button class="button button-dark">Enregistrer le rendez-vous</button></form></details>`);
  }
  if(sharedSheet==='messages')panel.innerHTML=
   TeamMessageHeading('data-remote="close-session"')+
   (notice?`<p class="team-message-feedback" role="status">${e(notice)}</p>`:'')+
   TeamMessageCard(p,{drafts,busy:busy||state.pending,seen:seenMessages,firstUnread});
  if(sharedSheet==='preparation')panel.insertAdjacentHTML('beforeend',TraceurPreparationSheet(p,tracks(true),{busy:busy||state.pending}));
  if(sharedSheet==='session'){
   for(const selector of ['[data-session-progress]','[data-session-team]','[data-session-reference-proposal]']){
    const index=panels.findIndex(element=>element.matches(selector));
    if(index>=0)panel.append(panels.splice(index,1)[0]);
   }
  }
  for(const el of panels){if(sharedSheet==='preparation')continue;if(sharedSheet==='messages')continue;panel.append(el);}
  if(sharedSheet==='session')panel.insertAdjacentHTML('beforeend',gpsJournal(p.pose,'pose')+gpsJournal(p.search,'search')+'<p>Gardez PISTE visible pendant le suivi. Au retour, PISTE tente de reprendre un enregistrement actif après vérification de la séance. Si la connexion manque, vérifiez la position et utilisez « Reprendre le GPS » si nécessaire. Le verrouillage tactile garde la carte ouverte.</p><button type="button" class="button button-dark" data-remote="refresh">Actualiser la session</button>');
  const shade=document.createElement('div');shade.className='tracer-shade';shade.hidden=!sharedSheet;shade.dataset.remote='close-session';
  cockpit.append(shade,panel);if(retainedCockpit&&retainedCockpit.dataset.atlasPremium===cockpit.dataset.atlasPremium)cockpit=reuseCockpit(retainedCockpit,cockpit);session.replaceChildren(cockpit);root.replaceChildren(session);
  if(panel.dataset.panel==='session')panel.scrollTop=previousScroll;
 }
 const inviteSelect=root.querySelector('[data-remote-form=invite] [name=role]');if(inviteRole&&inviteSelect?.querySelector(`[value="${inviteRole}"]`))inviteSelect.value=inviteRole;mountGpsMaps({document,L:globalThis.L});if(focused?.name){const input=root.querySelector(`[data-remote-form="${focused.form}"] [name="${focused.name}"]`);input?.focus({preventScroll:true});if(input?.setSelectionRange&&focused.start!==null)try{input.setSelectionRange(focused.start,focused.end);}catch{}}watchMessages(p);rendering=false;
}
async function refreshTeam(){
 if(disposed||!profile||profile.coaching_team_version!==1||state.projection)return;
 if(teamRefresh)return teamRefresh;
 teamRefresh=(async()=>{try{const value=await controller.teamContacts();if(disposed)return;teamCatalogue=value;wizard?.setTeamCatalogue(value);}
 catch(error){if(!disposed){teamCatalogue=null;wizard?.invalidateTeamCatalogue();notice=error.message;}}
 finally{teamRefresh=null;if(!disposed)render();}})();return teamRefresh;
}
async function run(fn){if(busy||disposed)return;busy=true;notice='';render();try{await fn();}catch(error){notice=error.message;if(opening)opening={...opening,error:error.message};}finally{busy=false;render();}}
async function enter(id,token=null,retry=false){opening={id,token,error:''};render();try{if(!profile){if(!await auth.getUser())throw Error('Connexion requise pour ouvrir la session.');profile=await controller.profile();}if(token&&retry){try{await controller.connect(id);}catch(error){if(error.status!==403)throw error;await controller.joinSession(id,token);}}else if(token)await controller.joinSession(id,token);else await controller.connect(id);if(disposed)return;sessionStorage.setItem('piste.remote.session',id);if(openMessages&&id===sessionId){sharedSheet='messages';firstUnread=unreadTeamMessages(state.projection)[0]?.id??null;openMessages=false;}opening=null;}catch(error){if(!disposed)opening={id,token,error:error.message};throw error;}finally{if(!disposed)render();}}
listen(root,'gps-touch-unlocked',()=>{if(deferredRender)queueMicrotask(()=>render());});
const hudTimer=embedded?setInterval(()=>{
 paintLocal();
 const warning=root.querySelector('[data-gps-continuity]');
 if(warning&&state.projection){
  const text=coachingGpsAlert(state.projection,{lastGpsAt:controller.lastGpsAt()});
  if(warning.textContent!==text)warning.textContent=text;
  warning.hidden=!text;
 }
 if(state.projection?.role==='observer')updateObserver(root,state.projection,state);
 const clock=root.querySelector('.shared-terrain [data-gps-clock]');if(clock&&state.projection)clock.textContent=sharedCockpitClock(state.projection,state);},1000):null;cleanups.push(()=>{if(hudTimer)clearInterval(hudTimer);});
listen(root,'pointerdown',()=>{pointerActive=true;});
listen(root,'focusout',()=>setTimeout(()=>{
 if(!disposed&&deferredRender&&!busy&&!pointerActive&&!document.activeElement?.closest('[data-remote-form]'))render();
},0));
const releasePointer=()=>setTimeout(()=>{pointerActive=false;if(deferredRender&&!busy&&!(root.contains(document.activeElement)&&document.activeElement.closest('[data-remote-form]')))render();},0);listen(window,'pointerup',releasePointer);listen(window,'pointercancel',releasePointer);
listen(root,'change',event=>{const form=event.target.closest('[data-remote-form="create"]');if(!form)return;const scenario=form.elements.scenario,mode=form.elements.mode,role=form.elements.role;const external=scenario.value.startsWith('external_'),solo=scenario.value==='self_trace',single=external||solo;const traceType=form.elements.traceType;if(external)traceType.value='direct';for(const option of traceType.options)option.disabled=external&&option.value!=='direct';if(single)role.value='driver';role.querySelector('[value=traceur]').disabled=single;if(solo||scenario.value==='external_driver_recorded')mode.value='normal';for(const option of mode.options)option.disabled=(solo||scenario.value==='external_driver_recorded')&&option.value!=='normal';form.querySelector('[data-external-note]').hidden=!external;});
const exportController=createDataExportController({call:body=>controller.exportData(body),getUser:()=>profile?{user_id:profile.id}:null});
listen(root,'submit',event=>{if(exportController.handleSubmit(event))event.stopPropagation();});
listen(root,'change',event=>{
 if(!embedded||!profile||state.projection)return;
 const role=event.target.closest('[data-coaching-role]'),observer=event.target.closest('[data-coaching-observer]');if(!role&&!observer)return;
 event.stopPropagation();
 try{if(role)wizard.dispatch({field:'teamRole',value:{role:role.dataset.coachingRole,person:role.value}});
 else{const selected=new Set(wizard.snapshot().draft.roles.observers);if(observer.checked)selected.add(observer.dataset.coachingObserver);else selected.delete(observer.dataset.coachingObserver);wizard.dispatch({field:'teamObservers',value:[...selected]});}notice='';}catch(error){notice=error.message;}render();
});
listen(root,'submit',event=>{const form=event.target.closest('[data-shared-gpx]');if(!form)return;event.preventDefault();event.stopPropagation();const file=form.elements.gpxFile.files[0];void run(async()=>{wizard.setGpx(await readTrackGpxFile(file));notice='GPX importé. Confirmez votre préparation.';});});
listen(root,'submit',event=>{const form=event.target.closest('[data-remote-form]');if(!form)return;event.preventDefault();const fields=Object.fromEntries(new FormData(form)),gpxFile=form.elements.gpxFile?.files?.[0];void run(async()=>{const type=form.dataset.remoteForm;if(type==='rendezvous'){await controller.command('set-rendezvous',{latitude:Number(fields.latitude),longitude:Number(fields.longitude)});}if(type==='briefing'){const photos=fields.removePhotos?[]:form.elements.briefingPhotos.files.length?await briefingPhotos([...form.elements.briefingPhotos.files]):state.projection.briefing?.photos||[];await controller.command('save-briefing',{text:fields.text,photos});notice='Briefing enregistré.';}if(type==='dog-link'){await onDogLink(state.projection.id,fields.dogId);notice='Association enregistrée pour votre historique.';}if(type==='login'){await auth.signIn(fields);profile=await controller.profile();sessions=await controller.listSessions();notice='Connecté à l’espace privé.';}if(type==='message'){const destination=state.projection?.id;
 await controller.command('send-message',{text:fields.text});
 if(state.projection?.id===destination&&drafts.message===fields.text)delete drafts.message;}if(type==='note'){await controller.command('save-note',{text:fields.text,expectedRevision:Number(fields.expectedRevision)});delete drafts.note;delete drafts.noteRevision;}if(type==='prepared'){const track=tracks(true).find(t=>t.id===fields.trackId);if(!track)throw Error('Tracé indisponible.');await controller.command(state.projection.role===state.projection.poseRecorder?(state.projection.scenario!=='connected_traceur'&&state.projection.traceType==='gpx'?'set-gpx-reference':'set-prepared-reference'):'propose-reference',{reference:remotePreparedInput(track)});sharedSheet=null;notice='Tracé sélectionné. Confirmez votre présence au départ avant la pose.';}if(type==='gpx'){const parsed=await readTrackGpxFile(gpxFile);await controller.command('set-gpx-reference',{reference:remoteGpxInput(parsed)});sharedSheet=null;notice='GPX importé. Rejoignez le départ avant de tracer.';}if(type==='create'){const p=await controller.createSession({...fields,...(fields.role==='traceur'&&!fields.dogName?.trim()?{dogName:undefined}:{})});sessionStorage.setItem('piste.remote.session',p.id);notice=p.scenario==='connected_traceur'?'Session créée. Invitez le second participant avant la pose.':'Session créée. Vous pouvez inviter un Coach et des Observateurs avant de commencer.';}if(type==='invite'){invitation=null;const i=await controller.invite(fields.role);invitation=JSON.stringify({sessionId:i.sessionId,token:i.token});notice='Code privé créé.';}if(type==='join'){let i;try{i=JSON.parse(fields.invitation);}catch{throw Error('Code d’invitation invalide.');}await enter(i.sessionId,i.token);notice='Vous avez rejoint la session.';}});});
listen(root,'input',event=>{
 if(wizard&&!state.projection&&event.target.matches('[data-assist]'))wizard.setAssistance(editAssist(event.target));
});
listen(root,'click',event=>{
 if(event.target.closest('[data-remote="driver-assist"],[data-remote="start-search"]')&&state.projection?.driverChoice&&(event.target.closest('[data-remote="driver-assist"]')||selectedAssist?.key!==profile.id+':'+state.projection.id)){
  event.preventDefault();event.stopPropagation();chooseAssist(state.projection);return;
 }
 if(event.target.closest('[data-assist-retry]')){
  event.preventDefault();event.stopPropagation();audioAssist.retry();return;
 }
 const test=event.target.closest('[data-assist-test]');
 if(test){
  event.preventDefault();event.stopPropagation();
  const config=test.closest('[data-assist-panel]')?editAssist(test):state.projection?.assistance;
  if(config)audioAssist.play(config,test.dataset.assistTest||'out',(test.closest('[data-assist-panel]')||test.parentElement).querySelector('[data-assist-feedback]'));
  return;
 }
 if(state.projection?.assistance&&event.target.closest('[data-remote="start-search"],[data-remote="restart-search"],[data-remote="resume-gps"]'))audioAssist.prepare();
 const tab=event.target.closest('[data-shared-debrief-tab]');if(tab){event.preventDefault();event.stopPropagation();sharedDebriefTab=tab.dataset.sharedDebriefTab;render();return;}
 if(embedded&&profile&&!state.projection){const choice=event.target.closest('[data-coaching-choice]'),action=event.target.closest('[data-coaching]');if(choice||action){event.preventDefault();event.stopPropagation();try{const result=wizard.dispatch(choice?{field:choice.dataset.coachingChoice,value:choice.dataset.value}:{action:action.dataset.coaching,value:action.dataset.role,step:action.dataset.step});notice='';if(result.type==='create'){
 void run(async()=>{const p=await controller.createSession(result.payload,{onCreated:async p=>{opening={id:p.id,error:''};wizard=null;sessionStorage.setItem('piste.remote.session',p.id);try{await onCreated(p,result.dogId,result.trainingMemory);}finally{onWizardChange(null);}}});opening=null;if(result.reference)await controller.command(p.role===p.poseRecorder?(p.traceType==='gpx'?'set-gpx-reference':'set-prepared-reference'):'propose-reference',{reference:result.reference});onWizardChange(null);
 notice=p.invitationsPending?'Session créée, envoi des invitations en attente. Les invités peuvent réessayer Actualiser sur leur accueil.':profile.coaching_invitations_version===1?'Session créée. Votre équipe peut répondre à l’invitation depuis son accueil.':'Session créée. Les invitations privées permettent à votre équipe de vous rejoindre.';});}else{
   render();
   if(action?.closest('[data-assist-summary]')){
    root.querySelector('[data-assist-panel]')?.scrollIntoView?.({block:'start'});
   }else if(choice?.dataset.coachingChoice==='mode'&&choice.dataset.value==='full_blind'){
    root.querySelector('[data-assist-panel],[data-assist-requires-tracer]')?.scrollIntoView?.({block:'nearest'});
   }
  }}catch(error){notice=error.message;render();}return;}}
 const invitePerson=event.target.closest('[data-remote-invite-person]');if(invitePerson){event.preventDefault();event.stopPropagation();void run(async()=>{invitation=null;const i=await controller.invite(invitePerson.dataset.role,invitePerson.dataset.remoteInvitePerson);invitation=JSON.stringify({sessionId:i.sessionId,token:i.token});notice='Invitation nominative prête. Seul le compte sélectionné pourra l’accepter.';});return;}
 const open=event.target.closest('[data-remote-session]');if(open){void run(()=>enter(open.dataset.remoteSession));return;}const action=event.target.closest('[data-remote]')?.dataset.remote;if(!action)return;if(action==='retry-open'){void run(()=>enter(opening.id,opening.token,true));return;}if(['open-session','open-messages','close-session','choose-prepared'].includes(action)){event.preventDefault();const closingMessages=sharedSheet==='messages';sharedSheet=action==='close-session'?null:action==='choose-prepared'?'preparation':action==='open-messages'?'messages':'session';if(action==='open-messages'){
  firstUnread=unreadTeamMessages(state.projection).find(message=>!seenMessages.has(String(message.id)))?.id??null;
  attemptedVersion=null;
 }
 render();
 if(action==='open-messages')root.querySelector('.team-message-heading button')?.focus({preventScroll:true});
 if(action==='close-session'&&closingMessages)root.querySelector('[data-remote="open-messages"]')?.focus({preventScroll:true});
 return;}void run(async()=>{if(action==='logout'){controller.destroy();await auth.signOut();profile=null;state.projection=null;sessionStorage.removeItem('piste.remote.session');location.reload();}else if(action==='choose-direct'){await controller.command('choose-direct-trace');sharedSheet=null;controller.start('pose');}else if(action==='start-pose'||action==='start-search')controller.start(action==='start-pose'?'pose':'search',state.projection.driverChoice?selectedAssist?.config:undefined);else if(action==='restart-search'){
 if(confirm('Démarrer D2 ici ? Le trajet depuis la mise en pause sera exclu. Deux départs maximum.'))controller.restartSearch();
 }else if(action==='resume-gps')controller.resumeGps();else if(action==='start-live'){await flushCoachingLiveEnds({client,ownerId:profile.id,force:true});await controller.command('start-live');notice='Diffusion Live reprise pour vos contacts autorisés.';}else if(['in-place','return-later'].includes(action)){const p=state.projection;if(await performPoseHandoff(action,{projection:p,command:(...args)=>controller.command(...args),flush:()=>controller.flush()})){notice=action==='return-later'?'Tracé enregistré et retour différé confirmé. Vous pouvez fermer l’application. Retrouvez cette session dans Mes sessions, puis appuyez sur « Je suis en place ».':p.scenario==='self_trace'?'Mise en place confirmée. Revenez au départ pour démarrer la recherche.':'Présence confirmée. Le conducteur peut démarrer la recherche.';}}else if(action==='external-ready'){await controller.command(action);notice='Mise en place confirmée. Le Conducteur peut démarrer la recherche.';}else if(action==='refresh')await controller.flush();else if(action==='refresh-team'){await refreshTeam();}else if(action==='refresh-list')sessions=await controller.listSessions();else if(action==='home'){const p=state.projection;if(p?.ownerId===profile?.id&&['LAYING','TRACK_FINISHED','LAYING_WAIT','SEARCH_READY','SEARCH_RUNNING'].includes(p.phase))await requestCoachingLiveEnd({client,ownerId:profile.id,sessionId:p.id});controller.destroy();sessionStorage.removeItem('piste.remote.session');location.assign('/sessions');}else{if(['cancel','interrupt','leave','archive'].includes(action)&&!confirm('Confirmer cette action sur la session ?'))return;if(['finish-pose','finish-search'].includes(action)&&!confirm('Terminer cet enregistrement ? Les points seront synchronisés avant la fin.'))return;
 if(['finish-pose','finish-search'].includes(action)){
  const id=state.projection?.id;
  notice='Envoi des derniers points GPS… Gardez PISTE ouverte.';render();
  try{await controller.command(action);}catch(error){
   if(state.projection?.id===id&&!['DEBRIEF','ARCHIVED'].includes(state.projection.phase))throw Error('Fin non confirmée. '+error.message+' Gardez PISTE ouverte et réessayez.');
   throw error;
  }
  if(state.projection?.id===id)notice=action==='finish-search'?'Fin de recherche confirmée par le serveur.':'Fin de pose confirmée par le serveur.';
 }else await controller.command(action);}});});
const authSubscription=client.auth.onAuthStateChange((event,session)=>{if(remoteIdentityInvalidated(event,profile?.id,session)){controller.destroy();profile=null;state.projection=null;render();if(event==='SIGNED_IN')location.reload();}});
listen(window,'offline',()=>{audioAssist.update(state.projection);syncAssistStatus();});
listen(window,'online',()=>{
 syncAssistStatus();
 attemptedVersion=null;
 void controller.flush().then(()=>{if(!disposed&&state.projection)watchMessages(state.projection,{restoreScroll:false});}).catch(()=>{});
 void refreshTeam();
});
listen(document,'visibilitychange',()=>{
 if(document.visibilityState==='visible'){syncAssistStatus();void refreshTeam();watchMessages(state.projection,{restoreScroll:false});}
});
listen(root,'keydown',event=>{
 if(event.key==='Escape'&&sharedSheet==='messages'){
  event.stopPropagation();
  root.querySelector('.team-message-heading button')?.click();
 }
});
if(window.visualViewport){
 listen(window.visualViewport,'resize',updateMessageViewport);
 listen(window.visualViewport,'scroll',updateMessageViewport);
}
cleanups.push(()=>messageObserver?.disconnect());
listen(root,'input',event=>{const slider=event.target.closest?.('[data-scent-replay]');if(slider){
 const review=slider.closest('.coaching-scent-review'),element=review?.querySelector('[data-gps-map]');
 if(!element||review?.dataset.gpsCorridorAllowed!=='true')return;
 try{const field=review.dataset.scentReplayTarget==='reference'?'gpsReference':'gpsPose';const full=JSON.parse(element.dataset.gpsFullPose||element.dataset[field]);if(!element.dataset.gpsFullPose)element.dataset.gpsFullPose=JSON.stringify(full);
 let remaining=Math.max(2,Math.min(Number(slider.value),Number(slider.max)));const segments=[];
 for(const segment of full.segments||[]){if(remaining<=0)break;if(!Array.isArray(segment))continue;const valid=segment.filter(point=>Number.isFinite(point?.timestamp)&&point.timestamp>1e12&&Number.isFinite(point?.latitude)&&Number.isFinite(point?.longitude));const take=valid.slice(0,remaining);if(take.length)segments.push(take);remaining-=take.length;}
 element.dataset[field]=JSON.stringify({...full,segments});const label=review.querySelector('[data-scent-replay-label]');if(label)label.textContent=slider.value+' / '+slider.max+' points GPS';mountGpsMaps({document,L:globalThis.L});
 }catch{}return;}}
 );
listen(root,'input',event=>{const type=event.target.closest('[data-remote-form]')?.dataset.remoteForm;if(event.target.name==='text'&&['message','note'].includes(type)){if(type==='note'&&drafts.noteRevision===undefined)drafts.noteRevision=Number(event.target.closest('form').elements.expectedRevision.value);drafts[type]=event.target.value;}});
cleanups.push(bindRemotePageLifecycle({window,controller}));
render();
const ready=(async()=>{try{if(await auth.getUser()){if(disposed)return;profile=await controller.profile();if(disposed)return;if(opening){await enter(opening.id);}else{if(profile.coaching_team_version===1){await refreshTeam();if(disposed)return;}sessions=await controller.listSessions();if(disposed)return;onSessions(sessions);}}}catch(error){notice=error.message;if(opening)opening.error=error.message;}finally{initializing=false;if(!disposed)render();}
})();return {ready,endBroadcast(){const p=state.projection;if(!p||p.ownerId!==profile?.id||!['LAYING','TRACK_FINISHED','LAYING_WAIT','SEARCH_READY','SEARCH_RUNNING'].includes(p.phase))return Promise.resolve();return requestCoachingLiveEnd({client,ownerId:profile.id,sessionId:p.id});},refreshReferences(){if(disposed||state.projection||busy||initializing||opening)return;if(pointerActive)deferredRender=true;else render();},destroy(){disposed=true;clearTimeout(assistTimer);assistDialog?.close();audioAssist.close();controller.destroy();for(const cleanup of cleanups)cleanup();authSubscription.data.subscription.unsubscribe();auth.destroy();destroyGpsMaps();}};
}
const standaloneRoot=document.querySelector('#remote-app');if(standaloneRoot)mountRemoteCoaching({root:standaloneRoot});
