import {installUltra,chooseTraceStyle} from './ultra-traces.mjs';
installUltra(globalThis.L);
import {bindHealth} from './admin-health.mjs';
import {bindHub} from './admin-hub-ui.mjs';
import {attachPullRefresh,refreshPage,pagePath,finishedSession,checkSync,pullButtons} from './pull-refresh.mjs';
import {syncIdentities,updateProfilePortrait} from './field-identity.mjs';
import {captureReview,mountReview,saveLocalReview,finishReview} from './ops-review.mjs';
import {currentAttempt} from './ops-departures.mjs';
import {mountOpsTeamChat,OpsTeamChatSlot} from './ops-team-chat.mjs';
import {createCoachingGuestDemoControls} from './coaching-guest-demo-controls.mjs';
import {mountFieldMedia} from './field-media.mjs';
import {videoObservation,liveCameraTrack,syncCoachingVideo} from './coaching-video-pilot.mjs';
import {retainLiveScreen} from './live-render.mjs';
import {mountScientificMap} from './scientific-session-map.mjs';
import {hasLivePremium,LivePremiumGate} from './live-premium.mjs';
import {createPremiumWelcome,PremiumRecap} from './premium-recap.mjs';
import {dogMileageTotals} from './dog-mileage.mjs';
import {createCommunityAutoPublication} from './community-auto-publication.mjs';
import {createArchiveRenderGuard} from './archive-render-guard.mjs';
import {mountArchiveMaps} from './archive-thumbnails.mjs';
import {archivePresentation} from './archive-presentation.mjs';
import {createStartPlaceResolver} from './start-place.mjs';
import {compactOperationalGpx,normalizeRetrospective} from './operational-retrospective.mjs';
import {normalizeSearchOutcome,OutcomeBadge,OutcomeEditor,OutcomeStatistics,placeOutcomePanel} from './search-outcome.mjs';
import {BetaGuide,createBetaWelcome} from './beta-welcome.mjs';
import {createAccountAutoSync} from './account-auto-sync.mjs';
import {paintAccountSyncUi,AccountSyncPanel} from './account-sync-screen.mjs';
import {createNotificationReadSync} from './notification-read-sync.mjs';
import {createNotificationReceipts} from './notification-receipts.mjs';
import {flushCoachingLiveEnds} from './coaching-live-exit.mjs';
import {createFriendLiveClient} from './friend-live-client.mjs';
import {leavePushAccount,refreshPushDevice,offerPush,configureWebPush,reconcileWebPushOwner,hasWebPushSubscription} from './web-push-client.mjs';
import {openPreparedTrackShare} from './prepared-track-share-ui.mjs';
import {registerOfflineShell,mountInstalledNotice} from './offline-shell.mjs';
let syncPullPage;
registerOfflineShell();
import {openReportEditor,restoreReportDraft,printPersonalReport} from './report-editor.mjs';
import {createScreenTimer} from './screen-timer.mjs';
import {createForegroundRefresh} from './foreground-refresh.mjs';
import {classifyPisteSessions,createPisteSelection,backupPisteLocal} from './piste-bulk.mjs';
import {createPisteHistoryClient} from './piste-history-client.mjs';
import {createPersistenceJournal} from './persistence-journal.mjs';
import {removeAccountRecord} from './account-record-removal.mjs';
import {isProtectedSessionId,sessionRemovalPolicy,SessionRemovalMenu,SessionRemovalConfirmation} from './session-removal.mjs';
import {activeTrackingDogs,resolveDefaultTrackingDog,resolveDogId,isProtectedDog} from './dog-selection.mjs';
import {selectCommunityNotifications} from './community-notifications.mjs';
import {createLoboAccountController} from './lobo-account-controller.mjs';
import {createPersonalCloudRepository} from './personal-cloud-client.mjs';
import {saveDisplayedProposal,preparedTrackForConsultation} from './track-proposal-save.mjs';
import {createTrainingMemory,trainingMemoryNotes,trainingMemoryView,remapTrainingMemory} from './jumolf-training-memory.mjs';
import {mountRexMaps} from './jumolf-rex-map.mjs';
import {SessionDossierScreen,sharedSessionDossier,localSessionDossier,operationalSessionDossier} from './session-dossier.mjs';
import {createCoachingInvitations,CoachingInvitations} from './coaching-invitations.mjs';
import {communityOverlay} from './coaching-planned-overlay.mjs';
import {createCommunityFeed} from './community-feed.mjs';
import {mountCommunityMaps} from './community-map.mjs';
import {createCommunityFriendships} from './community-friendships.mjs';
import {DataExportsPanel,createDataExportController} from './data-exports-client.mjs';
import {inviteMember} from './admin-invite.mjs';
import {mountCameraPanel} from './admin-camera.mjs';
import {createRemoteAdminStore} from './admin-remote-store.mjs';
import {mountSyncLifecycle} from './app-sync-lifecycle.mjs';
import {readJumolfSources} from './jumolf-app-sources.mjs';
import {buildAccountScientificDataset} from './account-analysis-sources.mjs';
import {buildJumolfSources} from './jumolf-adapter.mjs';
import {createPersonalCloudController} from './personal-cloud-controller.mjs';
import {createOpsLiveRemote} from './ops-live-remote.mjs';
import {createOpsLiveTransport} from './ops-live-transport.mjs';
import {createOpsLiveBindings} from './ops-live-bindings.mjs';
import {createSharedSessionIndex} from './consolidated-session-index.mjs';
import {coachingJumolfPreparationState,coachingTrackReturnState,coachingGeneratedTrackState} from './coaching-shared-wizard.mjs';
import {buildCanineBrief} from './track-canine.mjs';
import {CanineBrief} from './track-canine-screen.mjs';
import {mountRemoteCoaching} from './coaching-remote-app.mjs';
import {createOperationalWeatherController} from './operational-weather.mjs';
import {createSmartTrackService} from './track-smart-service.mjs';
import {createSmartTrackController} from './track-smart-controller.mjs';
import {smartCommuneSuggestions} from './track-smart-screen.mjs';
import {smartSurfaceTransitions,smartTrackDraft} from './track-smart-engine.mjs';
import {readTrackGpxFile,createImportedGpxDraft} from './track-gpx-import.mjs';
import {createTrackRoutingService} from './track-routing-service.mjs';
import {createTrackRoutingController} from './track-routing-controller.mjs';
import {trackHasPendingRoutes} from './track-route-segments.mjs';
import {applyTrackRoute ,recoverPendingTrackRoutes} from './track-editor.mjs';
import {removeLastTrackSegment} from './track-editor.mjs';
import {mountTrackEditorMap,paintIllustrativeScentCorridor,recenterTrackEditorMap,centerTrackEditorMap,paintTrackMissionMap,switchTrackEditorBasemap} from './track-editor-real-map.mjs';
import {createMissionController} from './track-mission-controller.mjs';
import {MissionControlPanel} from './track-mission-screen.mjs';
import {mountMissionControl} from './track-mission-view.mjs';
import {createOperationalGpsController,canUseOperationalGps,ownsOperationalGps} from './operational-gps-controller.mjs';
import {formatOperationalGpsClock,opsFieldDiagnostic} from './operational-gps-screen.mjs';
import {createDriverGpsController,canUseDriverGps,ownsDriverGps} from './coaching-driver-gps-controller.mjs';
import {visibleGpsPoseForDriver,searchGpsActiveMs} from './coaching-driver-gps-model.mjs';
import {createTracerGpsController,canUseTracerGps,ownsTracerGps} from './coaching-gps-controller.mjs';
import {configureFieldAtlas,mountGpsMaps,refreshGpsScreen,refreshLocalGpsBanner,centerGpsMap,GpsPoseReport} from './coaching-gps-screen.mjs';
import {openCoachingHelp} from './coaching-help.mjs';
import {isExitClosure,isCollectivelyClosed,canParticipate} from './coaching-session-control.mjs';
import {resolveSessionExitActor} from './coaching-session-exit-controller.mjs';
import {createCoachingExitActions} from './coaching-exit-actions.mjs';
import {mountCoachingPanelKeys} from './coaching-panel-keys.mjs';
import {coachingClosureView} from './coaching-closure-view.mjs';
import {CoachingClosureScreen} from './coaching-closure-screen.mjs';
import { AppShell, Toast, ConfirmationDialog, SessionCard, EmptyState, escapeHTML } from './components.mjs';
import { HomeScreen, PlaceholderScreen, AuthScreen, routes } from './screens.mjs';
import { mock } from './data.mjs';
import {createClient} from './vendor/supabase-client.mjs';
import {COACHING_REMOTE as accountConfig} from './coaching-remote-config.mjs';
import {createPisteAccount} from './piste-account-auth.mjs';
import {createCoachingRemoteTransport} from './coaching-remote-transport.mjs';
import {createAppNavigation, resolveEntry} from './app-navigation.mjs';
import {screenContent, screenTitle} from './app-screen-router.mjs';
import { debugSnapshot } from './config.mjs';
import { themeForRoute } from './theme.mjs';
import * as coaching from './coaching.mjs';
import {createReferenceAssignmentState,applyReferenceAssignmentAction,getReferenceAssignment} from './coaching-reference-assignment.mjs';
import { CoachingScreen } from './coaching-screen.mjs';
import { createTrackLibrary, gpxFixtures, gpxReferenceChoices } from './track-library.mjs';
import { TrackBuilderScreen } from './track-builder-screen.mjs';
import * as preparation from './coaching-preparation.mjs';
import { PreparationScreen } from './coaching-preparation-screen.mjs';
import * as tracer from './coaching-tracer.mjs';
import {TracerScreen} from './coaching-tracer-screen.mjs';
import * as search from './coaching-search.mjs';
import {SearchScreen} from './coaching-search-screen.mjs';
import {syncSession,advanceSessionSearch,markExternalTraceurInPlace,returnSelfTraceToStart,trackAgeSeconds,formatTrackAge} from './coaching-session-flow.mjs';
import {CoachScreen,ObserverScreen,SessionNotice} from './coaching-session-screen.mjs';
import {DebriefScreen} from './coaching-debrief-screen.mjs';
import {createCoachingSessionForms} from './coaching-session-forms.mjs';
import {createCoachingQa,selectQaPerspective,nextQaAction,qaScenarioOptions} from './coaching-qa.mjs';
import {CoachingQaPanel} from './coaching-qa-screen.mjs';
import { createDogsStore, resolveDogsRoute } from './dogs.mjs';
import { DogFormScreen, DogNotFoundScreen, DogPhotoMarkup, DogProfileScreen, DogsListScreen } from './dogs-screen.mjs';
import {createSessionCatalog} from './session-catalog.mjs';
import {createCoachingHistoryStorage} from './coaching-history-storage.mjs';
import {createCoachingSessionStorage,isRecoverableCoachingSession} from './coaching-preparation-storage.mjs';
import {sessionListView,sessionDetailView,sessionReplayView,trackListView,trackDetailView,completedSessionHistoryView,homeActiveSessionView,resolveConsultationRoute} from './session-views.mjs';
import {SessionListScreen,SessionListResults,SessionListResume,SessionDetailScreen} from './sessions-screen.mjs';
import {SessionReplayScreen} from './session-replay-screen.mjs';
import {pisteSessionRows,pistePreparedRows,pisteVisibleRows,normalizePisteOptions,TrackListScreen,TrackDetailScreen} from './tracks-screen.mjs';
import {verifyOpsEntry,createOpsRefreshGate} from './ops-connectivity.mjs';
import {createOpsDiagnostics,openOpsDiagnostics} from './ops-diagnostics.mjs';
import {createCapacityMonitor} from './ops-capacity.mjs';
import {acquireOpsWriter} from './ops-write-guard.mjs';
import {openOpsRescue} from './ops-rescue.mjs';
import { createOperationalMissionStore } from './operational-missions.mjs';
import { operationalMissionView, operationalReplayView, resolveOperationalRoute, previousOperationalDraft } from './operational-views.mjs';
import { OperationalScreen, OperationalSessionDetailScreen, OperationalTerrainScreen } from './operational-screen.mjs';
import { OperationalNavigation } from './operational-intake.mjs';
import { OperationalReplayScreen } from './operational-replay-screen.mjs';
import {mountSessionUnlockGestures} from './session-unlock-gestures.mjs';
import {mountTrackMapGestures} from './track-map-gestures.mjs';
import {createTrackDraft,setTrackMode,updateTrackMetadata,removeTrackPoint,undoTrackEdit,clearTrackDraft,trackDraftMetrics} from './track-editor.mjs';
import {svgClientPointToMap} from './track-editor-interactions.mjs';
import {createCommunityStore} from './community-store.mjs';
import {createCommunityLiveStore} from './community-live-store.mjs';
import {resolveCommunityLiveProjection} from './community-live-routes.mjs';
import {LiveScreen,LiveDetailScreen,updateLivePositionAge} from './live-screen.mjs';
import {NotificationsScreen,NotificationPreferencesScreen} from './notifications-screen.mjs';
import {authorizedCoachingContacts,coachingDraftWithContacts,ensureCoachingContactParticipant} from './community-coaching-contacts.mjs';
import {resolveCommunityRoute} from './community-routes.mjs';
import {CommunityScreen,createFeedWindow,sharedCoachingCards} from './community-screen.mjs';
import {createCommunityController} from './community-controller.mjs';
import {accountCommunitySourceOptions,communitySourceOptions as buildCommunitySourceOptions} from './community-sources.mjs';
import {createJumolfStore} from './jumolf-store.mjs';
import {resolveJumolfAccess} from './jumolf-entitlement.mjs';
import {createJumolfController} from './jumolf-controller.mjs';
import {pausedJumolf} from './jumolf-pause.mjs';
import {consentFields} from './jumolf-screen.mjs';
import {resolveJumolfRoute} from './jumolf-routes.mjs';
import {generateJumolfSyntheticDataset} from './jumolf-synthetic-dataset.mjs';
import {buildJumolfSyntheticAnalytics,detectJumolfSyntheticAnomalies} from './jumolf-synthetic-analytics.mjs';
import {buildJumolfDiscoveries} from './jumolf-learning-engine.mjs';
import {createScientificController} from './scientific-controller.mjs';
import {ScientificShell} from './scientific-shell.mjs';
import {resolveScientificRoute} from './scientific-routes.mjs';
import {resolveScientificContributionRoute} from './scientific-contribution-routes.mjs';
import {createScientificConsentStore} from './scientific-consent-store.mjs';
import {createScientificContributionFixtures} from './scientific-contribution-fixtures.mjs';
import {createScientificContributionController} from './scientific-contribution-controller.mjs';
import {buildScientificContributionCorpus,createScientificContributionCorpusService} from './scientific-corpus.mjs';
import {createScientificCorpusController} from './scientific-corpus-controller.mjs';
import {createAdminStore} from './admin-store.mjs';
import {createAdminController} from './admin-controller.mjs';
import {resolveAdminRoute} from './admin-routes.mjs';
import {scientificCorpusAccessFor} from './scientific-access.mjs';
import {resolveProfileRoute} from './profile-routes.mjs';
import {createProfileStore} from './profile-store.mjs';
import {ProfileScreen} from './profile-screen.mjs';
import {createProfileController} from './profile-controller.mjs';
import {adminCurrentVersion} from './admin-deployments.mjs';
import {activityKeys,activityKey,activityBadge} from './activity-list.mjs';
function inProgressKeys(){
 return activityKeys(sessionCatalog.activityHeaders(),sharedIndex?.activityHeaders()||[],operationalStore.liveHeaders());
}
let storage;
try { storage=window.localStorage; } catch {}
const notificationReceipts=createNotificationReceipts(storage);
document.querySelector('#app').textContent='Vérification de votre connexion PISTE…';
const accountClient=createClient(accountConfig.url,accountConfig.publishableKey);
async function opsSupport(owner,action,payload=null){
 const {data:session}=await accountClient.auth.getSession();
 if(!owner||session?.session?.user?.id!==owner||auth.getSession().user?.user_id!==owner)throw Error('Compte indisponible');
 const r=await fetch(accountConfig.url+'/rest/v1/rpc/v2_ops_support',{
  method:'POST',headers:{apikey:accountConfig.publishableKey,Authorization:'Bearer '+session.session.access_token,'Content-Type':'application/json'},
  body:JSON.stringify({p_action:action,p_data:payload}),cache:'no-store',signal:AbortSignal.timeout(15000)
 });
 if(auth.getSession().user?.user_id!==owner)throw Error('Compte changé');
 const result=await r.json();if(!r.ok)throw Error(result?.message==='rate_limit'?'rate_limit':'Indisponible');
 return result;
}
const accountApi=createCoachingRemoteTransport({client:accountClient});
let pisteHidden=new Set(),pisteCanonical=new Map(),pisteCloudRecords=[],pisteHiddenOwner=null,pisteHistoryGeneration=0,pisteHistoryReadAt=0,pisteReadyOwner=null,pisteOwner=null,pisteMode=false,pisteBusy=false,pisteResults=[],pisteFailed=[];
const pisteSelection=createPisteSelection();
const pisteHistory=createPisteHistoryClient({client:accountClient,getOwnerId:()=>auth.getSession().user?.user_id});
let authNotice='';
import {retinaTrial} from './retina-trial.mjs';
const auth=createPisteAccount({client:accountClient,storage,loadProfile:async()=>{
 const profile=await accountApi.call({operation:'profile'});
 await retinaTrial.verify(profile);
 return profile;
},onInvalidated:()=>{for(const dialog of document.querySelectorAll('dialog[data-piste-owner]')){dialog.close();dialog.remove();}void refreshPushDevice({ownerId:null});void reconcileWebPushOwner('__signed-out__').finally(()=>{if(!location.pathname.startsWith('/auth'))location.replace('/auth/login');});}});
retinaTrial.bind(()=>auth.getSession(),storage);
try{
 if(resolveOperationalRoute(location.pathname)?.type==='mission')await verifyOpsEntry(auth,document.querySelector('#app'));
 else await auth.initialize();
 if(auth.getSession().access==='pending')authNotice='Votre compte est connecté. L’accès au Coaching V2 attend une autorisation.';}catch(error){authNotice=error.message;}
let currentUser=auth.getSession().user;
async function prepareOpsRescue(ownerId){
 if(!ownerId)return null;
 let locks;
 try{locks=navigator.locks;}catch{}
 const writer=await acquireOpsWriter(ownerId,locks);
 let backup=null;
 try{
  if(writer.writable&&storage)backup=await openOpsRescue(ownerId,window.indexedDB);
 }catch{}
 const handle={ownerId,writer,backup,close(){writer.close();backup?.close();}};
 if(auth.getSession().user?.user_id===ownerId)return handle;
 handle.close();
 return null;
}
let opsRescue=await prepareOpsRescue(currentUser?.user_id);
import {createLiveCommune,opsBellItems} from './ops-observer-info.mjs';
const liveCommune=createLiveCommune();
const startPlaces=createStartPlaceResolver({storage,getOwnerId:()=>auth.getSession().user?.user_id});
const newCoachingDraft=()=>coaching.createDraft(currentUser,[{id:'nox',...mock.dog}]);
let coachingDraft=newCoachingDraft();
// Created at the local UI action boundary. Never a server identity or GPS proof.
function coachingActionContext(type,{draft=coachingDraft,referenceId=null,beneficiaryParticipantId=null,assignedFunction,origin,selectionActionId}={}){
 const identity=draft.identityContext;
 const known=identity?.userId!=null&&identity.userId===currentUser?.user_id;
 return {actionId:crypto.randomUUID(),type,author:{userId:known?identity.userId:null,participantId:known?identity.participantId:null,source:'mock-auth',assurance:'local-simulation'},occurredAt:new Date().toISOString(),origin,sessionId:null,referenceId,beneficiaryParticipantId,...(assignedFunction!==undefined?{assignedFunction}:{}),...(selectionActionId!==undefined?{selectionActionId}:{})};
}
let trackLibraryOwnerId=currentUser?.user_id||null,trackLibraryWarningShown='';
let trackLibrary=createTrackLibrary({storage,ownerId:trackLibraryOwnerId,includeDemo:auth.assurance!=='supabase-auth'});
let dogsOwnerId=currentUser?.user_id||null;
let dogsStore=createDogsStore({ownerId:dogsOwnerId,storage});
let accountNotices=[];
async function loadAccountNotices(owner,strict=false){
 try{
  const {data,error}=await accountClient.from('v2_account_notices').select('id,body,created_at').eq('owner_id',owner).order('created_at',{ascending:false}).limit(20);
  if(error&&strict)throw error;
  if(error||coachingInvitationsOwner!==owner||auth.getSession().user?.user_id!==owner)return;
  accountNotices=data.map(n=>({...n,owner}));
  if(data.length)renderCoachingUpdates();
 }catch(error){if(strict)throw error;}
}
let coachingInvitations=null,coachingInvitationsOwner=null;
function reconcileCoachingInvitations(){const owner=auth.assurance==='supabase-auth'?currentUser?.user_id:null;if(owner===coachingInvitationsOwner)return;coachingInvitations?.destroy();coachingInvitations=null;coachingInvitationsOwner=owner;accountNotices=[];if(owner)void loadAccountNotices(owner);if(owner)coachingInvitations=createCoachingInvitations({call:body=>accountApi.call(body),onDetected:rows=>Toast(rows.length===1?'Invitation Coaching reçue · retrouvez-la sur l’accueil.':rows.length+' invitations Coaching reçues · ouvrez l’accueil.'),onChange:()=>{if(coachingInvitationsOwner===owner&&auth.getSession().user?.user_id===owner)renderCoachingUpdates();}});}
// Background updates must never replace an in-progress form or terrain screen.
function availableLiveCount(){if(auth.assurance==='supabase-auth'&&!hasLivePremium(jumolfAccess()))return 0;const remote=opsLiveRemote?.view();return new Set([...(remote?.sessions||[]).filter(r=>!r.closed&&!r.ended&&!opsLiveRemote.isOwn(r.id)&&opsLiveRemote.projection(r.id)?.gpsTrack?.phase!=='finished'&&(opsLiveRemote.projection(r.id)?.state==='Pause'||opsLiveRemote.projection(r.id)?.activity?.state!=='disconnected')).map(r=>'ops:'+r.id),...(remote?.invitations||[]).filter(r=>!opsLiveRemote.isOwn(r.id)).map(r=>'ops:'+r.id),...(friendLive?.view().sessions||[]).filter(r=>!r.isOwner&&r.ownerId!==currentUser?.user_id&&r.activity?.state!=='disconnected').map(r=>'coaching:'+r.id)]).size;}
function updateLiveBadge(){const link=document.querySelector('.bottom-nav a[href="/live"]');if(!link)return;const count=availableLiveCount();link.querySelector('[data-live-badge]')?.remove();link.setAttribute('aria-label',count?'Live, '+count+' session(s) disponible(s)':'Live');if(count){const badge=document.createElement('span');badge.dataset.liveBadge='';badge.className='live-nav-badge';badge.textContent=String(count);link.append(badge);}}
function liveNotices(){const count=availableLiveCount();return count?`<section class="coaching-invitations" data-live-notices><div class="section-title"><h2>Live disponibles · ${count}</h2><a class="button button-dark" href="/live">Ouvrir le Live</a></div><p>Sessions et invitations autorisées · observation en lecture seule.</p></section>`:'';}
function updateNotificationBadge(){
 if(currentUser?.user_id)activityBadge(document,inProgressKeys().size);
 updateLiveBadge();
 const link=document.querySelector('.header-actions a.notification');
 if(link){const count=notificationUnreadCount();link.setAttribute('aria-label',count?'Notifications, '+count+' non lues':'Notifications');link.querySelector('.notification-count,.notification-dot')?.remove();if(count){const badge=document.createElement('span');badge.className='notification-count';badge.textContent=String(count);link.append(badge);}}
}
function renderCoachingUpdates(){
 updateNotificationBadge();
 if(document.querySelector('dialog[open][data-piste-owner],[data-search-outcome-form][data-sync-dirty="true"]'))return;
 if(location.pathname!=='/jumolf/rex'&&(['/','/sessions','/tracks','/notifications','/statistics','/dogs'].includes(location.pathname)||location.pathname.startsWith('/sessions/')||location.pathname.startsWith('/jumolf')||location.pathname.startsWith('/scientific')||/^\/community(?:$|\/(?:post|profile)\/)/.test(location.pathname))&&!document.activeElement?.matches('input,textarea,select,[contenteditable="true"]'))render();
}
function coachingInvitationCards(options){return coachingInvitations?CoachingInvitations(coachingInvitations.view(),options):'';}
let sharedIndex=dogsOwnerId?createSharedSessionIndex({ownerId:dogsOwnerId,storage}):null,sharedAttempt=0;
function reconcileSharedIdentity(){const ownerId=currentUser?.user_id||null;if(auth.assurance==='supabase-auth')syncPushAccount(ownerId);if(ownerId===dogsOwnerId)return;sharedIndex?.dispose();dogsOwnerId=ownerId;sharedIndex=ownerId?createSharedSessionIndex({ownerId,storage}):null;sharedAttempt=0;pisteReadyOwner=null;pisteHistoryReadAt=0;pisteHistoryGeneration++;pisteCanonical.clear();pisteHidden.clear();pisteCloudRecords=[];dogsStore=createDogsStore({ownerId,storage});}
function sharedOptions(){const sharedSessions=sharedIndex?.list()||[],dogIds=Object.fromEntries(sharedSessions.map(p=>[p.id,sharedIndex.dogId(p.id)]));return {sharedSessions,dogIds,viewerId:currentUser?.user_id,demoRows:auth.assurance!=='supabase-auth'};}
// The session has its own authenticated channel and durable GPS queue.
function coachingInProgress(){
 return !!document.querySelector('.shared-terrain[data-gps-live]');
}
function refreshSharedCatalog(force=false){
 if(!force&&coachingInProgress())return;
 if(auth.assurance!=='supabase-auth'||!sharedIndex||pisteBusy)return;
 const full=pagePath(location.pathname)==='/tracks'||(force&&/^\/(sessions|tracks)\//.test(location.pathname)),last=full?pisteHistoryReadAt:sharedAttempt;
 if(!force&&Date.now()-last<15000)return;
 sharedAttempt=Date.now();void coachingInvitations?.refresh();
 const index=sharedIndex,generation=pisteHistoryGeneration;
 return index.refresh(async()=>{
  if(!full)return (await accountApi.call({operation:'list'})).sessions;
  pisteHistoryReadAt=Date.now();const result=await pisteHistory.catalogue();
  if(sharedIndex!==index||auth.getSession().user?.user_id!==index.ownerId||pisteHistoryGeneration!==generation)return index.list();
  const journal=createPersistenceJournal({ownerId:index.ownerId}),mappings=new Map(),hidden=new Set(result.hidden);
  try{
   for(const [kind,items] of [['track',trackLibrary.list()],['ops',operationalStore.list()]])for(const item of items){const m=await journal.lookup({kind,localId:item.id});if(m?.revision>0)mappings.set('local-'+kind+':'+item.id,m);}
   for(const key of result.hidden){const [kind,id]=key.split(':');if(['ops','track'].includes(kind)){const localId=await journal.localId({kind,id});if(localId)hidden.add('local-'+kind+':'+localId);}}
  }finally{journal.dispose();}
  if(sharedIndex!==index||auth.getSession().user?.user_id!==index.ownerId||pisteHistoryGeneration!==generation)return index.list();
  pisteReadyOwner=index.ownerId;pisteCanonical=mappings;pisteHidden=hidden;pisteHiddenOwner=index.ownerId;pisteCloudRecords=result.records||[];return result.sessions;
 }).then(()=>{if(sharedIndex===index&&auth.getSession().user?.user_id===index.ownerId){sharedAttempt=Date.now();void communityAutoPublication?.sync(jumolfRawSources());renderCoachingUpdates();}});
}

function sharedDogAssociation(p){const result=outcomePanel('coaching',p.id);const selected=sharedIndex?.dogId(p.id)||'';return result+`<details class="card"><summary>Chien associé à votre historique</summary><form data-remote-form="dog-link"><label>Votre chien<select name="dogId" required><option value="">Choisir explicitement un chien</option>${dogsStore.list().map(d=>`<option value="${escapeHTML(d.id)}" ${d.id===selected?'selected':''}>${escapeHTML(d.name)} · ${escapeHTML(d.registrationNumber||d.breed||d.id)}</option>`).join('')}</select></label><button class="button button-dark">Enregistrer l’association</button></form><p>Association personnelle sur cet appareil. Le dossier partagé reste inchangé.</p></details>`;}

const coachingHistoryStorage=createCoachingHistoryStorage(storage);
let sessionCatalog=createSessionCatalog();
let coachingHistoryOwnerId;
let coachingHistoryNotice='',coachingHistoryShownNotice='';
function restoreCoachingHistoryForUser(){
 const ownerId=currentUser?.user_id||null;
 if(ownerId===coachingHistoryOwnerId)return;
 sessionCatalog.clear();coachingHistoryOwnerId=ownerId;coachingHistoryNotice='';coachingHistoryShownNotice='';
 if(!ownerId)return;
 const loaded=coachingHistoryStorage.load(ownerId);
 if(!loaded.ok){coachingHistoryNotice='Historique local indisponible. Les sessions de cette visite restent accessibles en mémoire.';return;}
 loaded.records.forEach(record=>sessionCatalog.capture(record));
 coaching.reserveSessionIds(loaded.records.map(record=>record.session.id));
}
function captureCoachingHistory(){
 if(qaInitialized||!currentUser?.user_id||!preparationState||!coachingDraft.session||coachingDraft.identityContext?.userId!==currentUser.user_id)return;
 sessionCatalog.capture({session:coachingDraft.session,searchState,preparationState,tracerState});
 if(isExitClosure(searchState.phase)||!['DEBRIEF','ARCHIVED'].includes(searchState.phase))return;
 const result=coachingHistoryStorage.save(currentUser.user_id,sessionCatalog.list());
 coachingHistoryNotice=result.ok?'':result.reason==='conflict'?'Historique modifié dans un autre onglet ou illisible. Sauvegarde refusée pour préserver les données ; cette session reste en mémoire.':'Sauvegarde locale impossible. Cette session reste en mémoire et risque d’être perdue au rechargement.';
}
function showCoachingHistoryWarning(){
 if(coachingHistoryNotice&&coachingHistoryNotice!==coachingHistoryShownNotice)Toast(coachingHistoryNotice);
 coachingHistoryShownNotice=coachingHistoryNotice;
}

let operationalStore=createOperationalMissionStore();
let operationalGpsOwnerId=null,opsDiagnostics=null;
function noteOpsLifecycle(code){
 if(!opsDiagnostics||auth.getSession().user?.user_id!==operationalGpsOwnerId)return;
 const c=operationalGpsContext();
 if(ownsOperationalGps(c)&&c.mission.status==='En cours')opsDiagnostics.record(code);
}
window.addEventListener('offline',()=>noteOpsLifecycle('offline'));
window.addEventListener('online',()=>noteOpsLifecycle('online'));
document.addEventListener('visibilitychange',()=>noteOpsLifecycle(document.visibilityState==='visible'?'foreground':'background'));
window.addEventListener('pagehide',()=>noteOpsLifecycle('pagehide'));
window.addEventListener('pageshow',e=>{if(e.persisted)noteOpsLifecycle('pageshow');});
function showOpsSaveNotice(){
 const owner=auth.getSession().user?.user_id;
 const store=operationalStore;
 const active=owner&&owner===operationalGpsOwnerId;
 const message=active?store.storageNotice():'';
 const visible=message&&(store.needsLocalSave()||resolveOperationalRoute(location.pathname)||location.pathname.startsWith('/sessions'));
 let banner=document.getElementById('ops-save-notice');
 if(!visible){banner?.remove();return;}
 if(!banner){
  banner=document.createElement('aside');
  banner.id='ops-save-notice';
  banner.setAttribute('role','alert');
  banner.style.cssText='position:fixed;top:calc(6px + env(safe-area-inset-top));left:3%;right:3%;z-index:10001;padding:10px 12px;border-radius:12px;background:#702012;color:white;font:600 14px/1.35 system-ui;box-shadow:0 2px 12px #0005';
  document.body.append(banner);
 }
 banner.textContent=message;
 if(opsRescue?.writer.writable&&(store.needsLocalSave()||message.startsWith('Stockage OPS'))){
  const button=document.createElement('button');
  button.type='button';button.textContent='Revérifier';
  button.style.cssText='margin-left:8px;min-height:36px;color:#43150c;background:white;border-radius:8px;padding:4px 10px';
  button.onclick=()=>{if(store===operationalStore){store.retryLocalSave();showOpsSaveNotice();}};
  banner.append(button);
 }
}
function retryOpsIfNeeded(){
 if(operationalGpsOwnerId&&auth.getSession().user?.user_id===operationalGpsOwnerId&&operationalStore.needsLocalSave())
  operationalStore.retryLocalSave();
}
window.addEventListener('beforeunload',event=>{
 if(operationalStore.needsLocalSave()){event.preventDefault();event.returnValue=true;}
});
document.addEventListener('visibilitychange',retryOpsIfNeeded);
window.addEventListener('pagehide',event=>{
 retryOpsIfNeeded();
 if(!event.persisted)opsRescue?.close();
});
setInterval(()=>{if(!document.hidden)retryOpsIfNeeded();},15000);
function makeOpsStore(ownerId){
 const handle=opsRescue?.ownerId===ownerId?opsRescue:null;
 const rescue=handle?.backup;
 const writer=handle?.writer||(ownerId&&auth.assurance==='supabase-auth'?{writable:false}:null);
 let previous='';
 const log=opsDiagnostics=ownerId?createOpsDiagnostics({storage,ownerId}):null;
 let rescueStatus=null;
 const store=createOperationalMissionStore({storage,ownerId,rescue,writer,onStorageState(){
  queueMicrotask(()=>{if(store===operationalStore)showOpsSaveNotice();});
 },onDiagnostic(code){
  if(!log||opsDiagnostics!==log||auth.getSession().user?.user_id!==ownerId)return;
  log.record(code);
  if(code==='tracking_started'&&navigator.onLine===false)log.record('offline');
  if(code==='write_ok')rescueStatus=null;
 },onRescueChange(message,ok){
  if(store!==operationalStore||auth.getSession().user?.user_id!==ownerId)return;
  if(ok!==rescueStatus){log?.record(ok?'rescue_ok':'rescue_failed');rescueStatus=ok;}
  const warning=document.querySelector('[data-ops-storage-warning]');
  if(warning){warning.textContent=message;warning.hidden=false;}
  if(message!==previous)Toast(message);
  previous=message;
 }});
 if(store.recoveredFromRescue()){
  log?.record('restored');
  store.retryLocalSave();
  setTimeout(()=>{
   if(store===operationalStore&&auth.getSession().user?.user_id===ownerId)
    Toast('Sauvegarde de secours OPS récupérée. Vérifiez la mission avant de reprendre le GPS.');
  },0);
 }
 return store;
}
function restoreOperationalGpsForUser(){
 const ownerId=currentUser?.user_id||null;
 if(ownerId===operationalGpsOwnerId)return;
 opsGps.pause();
 if(opsRescue&&opsRescue.ownerId!==ownerId){opsRescue.close();opsRescue=null;}
 operationalGpsOwnerId=ownerId;
 operationalStore=makeOpsStore(ownerId);
 operationalUI={mode:'',eventType:'Départ',note:''};
}
const adminStore=auth.assurance==='supabase-auth'?createRemoteAdminStore({actor:()=>currentUser,call:body=>accountApi.call(body),onChange:()=>render(),loadRoutingQuotas:async()=>{const {data,error}=await accountClient.auth.getSession();if(error||!data?.session?.access_token)throw Error('Connexion requise');const response=await fetch('/api/routing-quotas',{headers:{Authorization:'Bearer '+data.session.access_token},cache:'no-store'});if(!response.ok)throw Error('Quotas indisponibles');return response.json();}}):createAdminStore();
function accountJumolfStore(){const record=auth.assurance==='supabase-auth'?currentUser?.jumolf_entitlement:null;return createJumolfStore({entitlement:record?.entitlement||'none',entitlementRecord:record,accessCodeCatalog:auth.assurance==='supabase-auth'?null:adminStore.codeCatalog(),currentUserId:currentUser?.user_id||null,storage:auth.assurance==='supabase-auth'?(storage||{getItem(){throw Error('Stockage indisponible');},setItem(){throw Error('Stockage indisponible');}}):null});}
let jumolfStore=accountJumolfStore();
let jumolfVerifiedOwnerId=currentUser?.user_id||null;
window.addEventListener('storage',event=>{if(auth.assurance==='supabase-auth'&&currentUser?.user_id&&(!event.key||event.key===`piste-v2-jumolf-preferences:${encodeURIComponent(currentUser.user_id)}`)){jumolfStore.refreshPreferences();jumolfController=makeJumolfController();render();}});
function syncJumolfVerifiedEntitlement(){
 if(auth.assurance!=='supabase-auth')return;
 const id=currentUser?.user_id||null,record=currentUser?.jumolf_entitlement||{entitlement:'none'};
 if(id!==jumolfVerifiedOwnerId){jumolfVerifiedOwnerId=id;jumolfStore=accountJumolfStore();jumolfController=makeJumolfController();}
 else if(JSON.stringify(jumolfStore.snapshot().entitlement_record)!==JSON.stringify(record))jumolfStore.setEntitlementRecord(record);
}
const dataExportController=createDataExportController({call:body=>accountApi.call(body),getUser:()=>auth.getSession().user,getConsents:()=>jumolfStore.snapshot().consents});
if(adminStore.real){
 bindHub(adminStore);
 bindHealth({inbox:owner=>opsSupport(owner,'inbox'),owner:()=>adminStore.accessFor(currentUser).allowed?currentUser.user_id:null,read:async owner=>{
  const {data}=await accountClient.auth.getSession();
  if(data?.session?.user?.id!==owner||!data.session.access_token)return null;
  const r=await fetch('/api/admin-health',{headers:{authorization:'Bearer '+data.session.access_token},cache:'no-store',signal:AbortSignal.timeout(16000)});
  return r.ok?r.json():null;
 }});
 let sendingPulse=false;
 const pulse=async()=>{
  if(document.hidden||!currentUser?.user_id||!navigator.onLine||sendingPulse)return;
  sendingPulse=true;
  try{
   const owner=currentUser.user_id;
   const result=await accountApi.callForOwner(owner,{operation:'admin-heartbeat',...videoObservation()});
   if(result?.weeklyVideoAlert&&currentUser?.user_id===owner)Toast(result.weeklyVideoAlert);
  }
  catch{}finally{sendingPulse=false;}
 };
 if(location.hostname==='piste-community-v2-premium.vercel.app'){
  setInterval(pulse,60000);document.addEventListener('visibilitychange',pulse);void pulse();
 }
}
const adminController=createAdminController({store:adminStore,actor:()=>currentUser,navigate:path=>{history.pushState({},'',path);render(true);},render:()=>render(),toast:Toast,confirm:message=>window.confirm(message)});
const jumolfAccess=()=>{const state=jumolfStore.snapshot(),r=auth.assurance==='supabase-auth'?currentUser?.jumolf_entitlement:null;return resolveJumolfAccess(auth.assurance==='supabase-auth'?{...state,jumolf_entitlement:r?.entitlement||'none',entitlement_record:r||{entitlement:'none'}}:state);};
configureFieldAtlas(()=>hasLivePremium(jumolfAccess()));
let communityStore=createCommunityStore();
let communityAutoPublication=null;
let persistentFeed=null,communityFeedEntry='',persistentCommunity=null,communityOwnerId=null,communityEntryKey='';
const communityViewStore=()=>persistentFeed?.store||persistentCommunity?.store||communityStore;
const communityLiveBinding=id=>opsLiveBindings?.get(id)||opsLiveBindings?.list().find(b=>b.userId===id);
async function setCommunityLivePermission(userId,enabled){
 if(!opsLiveBindings||!opsLiveRemote||!persistentCommunity?.store.getContacts().some(c=>c.id===userId))throw Error('Contact Live indisponible.');
 const binding=communityLiveBinding(userId)||{alias:userId,userId};
 opsLiveBindings.set(binding.alias,binding.userId,enabled);communityStore.setContactPermission(binding.alias,'live_access_authorized',enabled);
 await opsLiveRemote.setHabitual(binding.userId,enabled);opsHabitualState.set(binding.userId,enabled);await opsLiveRemote.refresh();return true;
}
function afterCommunityContactRemoval(userId){
 if(!opsLiveBindings)return;const binding=communityLiveBinding(userId);if(!binding)return;communityStore.setContactPermission(binding.alias,'live_access_authorized',false);
 opsLiveBindings.set(binding.alias,binding.userId,false);
 return opsLiveRemote.setHabitual(binding.userId,false).then(()=>opsLiveRemote.refresh()).catch(()=>Toast('Retrait Live en attente de reconnexion.'));
}
let communityFrame=null,feedReturn=null;
const feedWindow=createFeedWindow();
document.addEventListener('pointerdown',event=>{
 if(event.button!==0||!event.isPrimary||location.pathname.startsWith('/community')||!persistentFeed)return;
 if(event.target.closest?.('a[href="/community"]'))void persistentFeed.refresh().catch(()=>{});
},{passive:true});
function scheduleCommunityRender(owner){
 if(communityFrame!==null)return;
 const path=location.href;
 communityFrame=requestAnimationFrame(()=>{
  communityFrame=null;
  if(location.href===path&&auth.getSession().user?.user_id===owner)render();
 });
}
function reconcileCommunityFriendships(route){
 const owner=auth.assurance==='supabase-auth'?currentUser?.user_id:null;
 if(owner!==communityOwnerId){feedWindow.reset();communityAutoPublication?.dispose();communityAutoPublication=null;persistentFeed?.dispose();persistentFeed=null;communityFeedEntry='';persistentCommunity?.dispose();persistentCommunity=null;communityOwnerId=owner;communityEntryKey='';
  if(owner)persistentCommunity=createCommunityFriendships({baseStore:communityStore,ownerId:owner,ownerName:currentUser.name,getOwnerId:()=>auth.getSession().user?.user_id,call:body=>accountApi.call(body),onChange:()=>{updateNotificationBadge();if(location.pathname.startsWith('/community')||location.pathname==='/notifications')scheduleCommunityRender(owner);},afterRemove:afterCommunityContactRemoval,getLivePermission:id=>communityLiveBinding(id)?.enabled===true,setLivePermission:setCommunityLivePermission});
  if(owner)persistentFeed=createCommunityFeed({baseStore:persistentCommunity.store,ownerId:owner,paged:true,wide:()=>/^\/community\/(profile|search)(\/|$)/.test(location.pathname),getOwnerId:()=>auth.getSession().user?.user_id,call:body=>accountApi.callForOwner(owner,body),getActivePostId:()=>{
   const target=location.pathname.startsWith('/community/')&&resolveCommunityRoute(location.pathname);
   return target?.type==='post'?target.id:null;
  },onChange:()=>{if(location.pathname.startsWith('/community'))scheduleCommunityRender(owner);}});
  if(owner)communityAutoPublication=createCommunityAutoPublication({ownerId:owner,getOwnerId:()=>auth.getSession().user?.user_id,storage,call:body=>accountApi.callForOwner(owner,{...body,ackOnly:true}),onPublished:()=>{if(location.pathname.startsWith('/community'))void persistentFeed?.refresh().catch(()=>{});}});
  communityController=makeCommunityController();
 }
 const feedKey=route.startsWith('/community')?route+location.search:'';if(persistentFeed&&feedKey&&feedKey!==communityFeedEntry){const target=resolveCommunityRoute(route);communityFeedEntry=feedKey;void persistentFeed.refresh(target?.type==='post'?{postId:target.id}:{}).catch(()=>{});}else communityFeedEntry=feedKey;
 const key=route+location.search;
 if(persistentCommunity&&key&&key!==communityEntryKey){communityEntryKey=key;const target=resolveCommunityRoute(route),instance=persistentCommunity;void instance.refresh({navigation:route}).then(()=>{if(instance===persistentCommunity&&target?.type==='profile'&&target.id!=='self'&&target.id!==owner)return instance.store.resolveProfile(target.id);}).catch(()=>{});}
 else communityEntryKey=key;
}
const friendshipForeground=createForegroundRefresh({interval:15000});
function tickFriendshipNotifications(force=false){
 const instance=persistentCommunity;
 if(!instance||(!force&&coachingInProgress()))return;
 return friendshipForeground.run({ownerId:communityOwnerId,visible:document.visibilityState==='visible'&&navigator.onLine!==false,force,refresh:()=>instance.refresh({periodic:!force})});
}
setInterval(()=>{void tickFriendshipNotifications()?.catch(()=>{});},15000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){void tickFriendshipNotifications(true)?.catch(()=>{});if(location.pathname.startsWith('/community'))void persistentFeed?.refresh(resolveCommunityRoute(location.pathname)?.type==='post'?{postId:resolveCommunityRoute(location.pathname).id}:{}).catch(()=>{});}});
window.addEventListener('online',()=>{void tickFriendshipNotifications(true)?.catch(()=>{});});
let opsLiveRemote=null,opsLiveBindings=null,opsLiveRemoteOwner=null,opsLiveAttempt=0;
const opsRefreshGate=createOpsRefreshGate();
const checkOpsCapacity=createCapacityMonitor({estimate:()=>navigator.storage?.estimate?.()});
const capacityTimer=createScreenTimer();
let capacityWarning=false;
function monitorOpsCapacity(mission){
 capacityTimer.stop();
 capacityWarning=false;
 const panel=document.querySelector('[data-operational-mission-id][data-operational-status]');
 if(!panel||!mission||mission.cloudReadOnly||!['Brouillon','En cours'].includes(mission.status))return;
 const store=operationalStore;
 const refresh=async()=>{
  const low=await checkOpsCapacity(store.savedCharacters());
  if(!panel.isConnected||operationalStore!==store)return;
  capacityWarning=low;
  const notice=panel.querySelector('[data-ops-capacity]');
  if(notice)notice.hidden=!low;
  showOpsConnectivity();
 };
 capacityTimer.start(panel,refresh,60000);
}
function showOpsStatus(node,status){
 const preflight=node.hasAttribute('data-ops-preflight');
 const result=opsFieldDiagnostic(status,{preflight,offline:navigator.onLine===false,low:capacityWarning});
 if(node.textContent!==result.text)node.textContent=result.text;
 if(preflight&&node.dataset.level!==result.level)node.dataset.level=result.level;
}
function showOpsConnectivity(){
 const node=document.querySelector('[data-ops-gps-status]');
 if(node)showOpsStatus(node,opsGps.view());
}
window.addEventListener('offline',showOpsConnectivity);
let friendLive=null,friendLiveOwner=null;
function reconcileFriendLive(){const owner=auth.assurance==='supabase-auth'&&hasLivePremium(jumolfAccess())&&persistentCommunity?.store.getSocialVersion?.()===1?currentUser?.user_id:null;if(owner===friendLiveOwner)return;friendLive?.dispose();friendLive=null;friendLiveOwner=owner;if(owner)friendLive=createFriendLiveClient({ownerId:owner,storage,call:body=>accountApi.call(body),onChange:()=>{if(friendLiveOwner!==owner||auth.getSession().user?.user_id!==owner)return;updateNotificationBadge();if(['/','/notifications','/live'].includes(location.pathname)||location.pathname.startsWith('/live/coaching/'))renderCoachingUpdates();if(location.pathname.startsWith('/live'))render();}});}
async function tickFriendLive(force=false){if(document.visibilityState==='hidden')return;reconcileFriendLive();await friendLive?.refresh(force);}

let notificationReadSync=null;
const opsHabitualState=new Map();
function opsVideoPublicationId(missionId){
 const projection=missionId&&opsLiveRemote?.projection(missionId);
 return projection?.isOwner&&!projection.ended&&opsLivePolicy(missionId).share_live?projection.sessionId:null;
}
const opsGuestDemo=createCoachingGuestDemoControls({kind:'ops',getAccessToken:async()=>{
 const {data}=await accountClient.auth.getSession();
 return data?.session?.access_token||null;
}});
function mountOpsGuestDemo(){
 const controls=document.querySelector('[data-live-policy-session][data-session-type="ops"]');
 const owner=currentUser?.user_id;
 const missionId=controls?.dataset.livePolicySession;
 const projection=missionId&&opsLiveRemote?.projection(missionId);
 const id=projection?.isOwner?projection.sessionId:null;
 opsGuestDemo.mount(controls,{id:owner},id?{id,ownerId:owner,ended:projection.ended}:null);
}
function refreshOpsVideoControl(){
 mountOpsGuestDemo();
 if(!hasLivePremium(jumolfAccess()))return;
 const cockpit=document.querySelector('[data-gps-kind="ops"][data-operational-mission-id]');
 if(!cockpit)return;
 const missionId=cockpit.dataset.operationalMissionId;
 const mission=operationalStore.get(missionId);
 const liveId=['active','paused'].includes(mission?.trackingState)?opsVideoPublicationId(missionId):null;
 if(liveId!==(cockpit.querySelector('[data-ops-chat-slot]')?.dataset.opsChatSlot||null)||liveId!==(cockpit.querySelector('[data-video-session]')?.dataset.videoSession||null)&&!!cockpit.querySelector('[data-video-session]'))render();
}
let opsTeamChat=null,opsTeamChatKey='';
function reconcileOpsTeamChat(owner){
 const id=owner&&document.querySelector('[data-ops-chat-slot]')?.dataset.opsChatSlot;
 const key=id?owner+':'+id:'';
 if(key!==opsTeamChatKey){
  opsTeamChat?.dispose();opsTeamChat=null;opsTeamChatKey=key;
  if(id)opsTeamChat=mountOpsTeamChat({id,call:createOpsLiveTransport({client:accountClient,ownerId:owner}),
   autoOpen:new URLSearchParams(location.search).get('messages')==='1'});
 }
 opsTeamChat?.draw();
}
function reconcileOpsLive(){
 const owner=auth.assurance==='supabase-auth'?currentUser?.user_id:null;
 if(owner===opsLiveRemoteOwner)return;
 opsLiveRemote?.dispose();opsLiveRemote=null;notificationReadSync=null;opsLiveBindings=null;opsLiveRemoteOwner=owner;opsHabitualState.clear();
 if(owner&&storage)try{opsLiveBindings=createOpsLiveBindings({ownerId:owner,storage});for(const binding of opsLiveBindings.list())communityStore.setContactPermission(binding.alias,'live_access_authorized',binding.enabled);opsLiveRemote=createOpsLiveRemote({ownerId:owner,storage,call:createOpsLiveTransport({client:accountClient,ownerId:owner}),onChange:()=>{updateLiveBadge();if(location.pathname==='/')renderCoachingUpdates();if(location.pathname.startsWith('/live')||location.pathname.startsWith('/community/profile/')||location.pathname==='/notifications')render();else refreshOpsVideoControl();}});notificationReadSync=createNotificationReadSync({ownerId:owner,getOwnerId:()=>auth.getSession().user?.user_id,receipts:notificationReceipts,remote:opsLiveRemote});for(const m of operationalStore.list())if(m.ownerUserId===owner){const patch=opsLiveRemote.storedPolicy(m.id);if(patch)communityLiveStore.setSessionPolicy({sessionType:'ops',sessionId:m.id,patch});}}catch(error){Toast(error.message);}
}
async function tickOpsLive(force=false){
 if(document.visibilityState==='hidden'||navigator.onLine===false||!opsRefreshGate.enter(force))return;
 try{await refreshOpsLive(force);}
 finally{if(opsRefreshGate.leave())void tickOpsLive(true);}
}
async function refreshOpsLive(force){
 const liveOwner=auth.assurance==='supabase-auth'?currentUser?.user_id:null;
 const liveActive=opsLiveRemoteOwner===liveOwner&&opsLiveRemote?.hasActiveBroadcast(operationalStore.liveHeaders(),opsLivePolicy,false);
 const watchingOps=/^\/live\/ops\//.test(location.pathname)||location.pathname==='/live'&&opsLiveRemote?.hasOpenSessions();
 const inSession=coachingInProgress()&&!force;
 const interval=liveActive||watchingOps?5000:inSession?120000:30000;
 if(!force&&Date.now()-opsLiveAttempt<interval)return;
 void flushCoachingLiveEnds({client:accountClient,ownerId:auth.getSession().user?.user_id,storage,force}).catch(()=>{});if(!inSession&&!location.pathname.startsWith('/live/coaching/'))void tickFriendLive(force);reconcileOpsLive();if(!opsLiveRemote)return;opsLiveAttempt=Date.now();const remote=opsLiveRemote,premium=hasLivePremium(jumolfAccess());
 try{
  if(!premium){await remote.cleanupAfterAccessLoss();return;}
  if(!persistentCommunity?.store.getSocialVersion?.()){
  for(const binding of opsLiveBindings.reconcile([...communityStore.getContacts().map(c=>c.id),...(persistentCommunity?.status().ready?persistentCommunity.store.getContacts().map(c=>c.id):(opsLiveBindings.list().filter(b=>/^[0-9a-f-]{36}$/i.test(b.alias)).map(b=>b.alias)))]))if(opsHabitualState.get(binding.userId)!==binding.enabled){await remote.setHabitual(binding.userId,binding.enabled);opsHabitualState.set(binding.userId,binding.enabled);}
  for(const contact of communityStore.getContacts())if(/^[0-9a-f-]{36}$/i.test(contact.id)){
   const enabled=communityStore.getContactPermissions(contact.id)?.live_access_authorized===true;
   if(opsHabitualState.get(contact.id)!==enabled){await remote.setHabitual(contact.id,enabled);opsHabitualState.set(contact.id,enabled);}
  }
  }
  for(const mission of operationalStore.list())if(mission.ownerUserId===opsLiveRemoteOwner)await remote.syncMission(mission,opsLivePolicy(mission.id));
 }catch{/* Durable GPS and commands stay local; observers see the next verified refresh only. */}
 finally{if(premium&&remote===opsLiveRemote&&navigator.onLine!==false){
  await remote.refresh({auxiliaryInterval:force?0:30000});
  if(remote===opsLiveRemote)await notificationReadSync?.flush();
 }}
}
setInterval(()=>{void tickOpsLive();},5000);
setInterval(()=>{
 if(document.visibilityState!=='visible'||!location.pathname.startsWith('/live/coaching/'))return;
 updateLivePositionAge(document);
 if(navigator.onLine!==false)void friendLive?.tick();
},1000);
function resumeLive(){
 if(document.visibilityState!=='visible'||navigator.onLine===false)return;
 showOpsConnectivity();
 if(location.pathname.startsWith('/live/coaching/')){
  reconcileFriendLive();
  void friendLive?.resume();
 }
 void tickOpsLive(true);
}
window.addEventListener('online',resumeLive);
document.addEventListener('visibilitychange',resumeLive);
function notificationGroups(){
 const prefs=communityStore.getNotificationStore().getPreferences(communityStore.viewerId);
 return [
  {source:'notice',items:accountNotices.filter(n=>n.owner===currentUser?.user_id)},
  {source:'community',items:selectedCommunityNotifications()},
  {source:'ops',items:prefs.notify_live_in_app?opsBellItems(opsLiveRemote):[]},
  {source:'friend-live',items:(friendLive?.view().sessions||[]).filter(r=>!r.isOwner&&r.ownerId!==currentUser?.user_id)},
  {source:'invitation',items:(coachingInvitations?.view().invitations||[]).map(i=>({...i,id:i.sessionId+':'+i.role}))}
 ];
}
function notificationOwner(){return currentUser?.user_id||communityStore.viewerId;}
function notificationUnreadCount(){
 const owner=notificationOwner();
 return notificationGroups().reduce((count,{source,items})=>count+notificationReceipts.project(owner,source,items).filter(n=>!n.read).length,0);
}
function renderPisteNotifications(){
 const owner=notificationOwner(),groups=notificationGroups();
 notificationReceipts.open(owner,groups);
 void notificationReadSync?.flush();
 const rows=groups.filter(g=>['community','ops'].includes(g.source)).flatMap(({source,items})=>notificationReceipts.project(owner,source,items));
 const notices=groups.find(g=>g.source==='notice').items.map(n=>`<article class="card notification-card"><span class="eyebrow">PISTE COMMUNITY · MISE À JOUR</span><p>${escapeHTML(n.body)}</p><time>${new Date(n.created_at).toLocaleDateString('fr-FR')}</time></article>`).join('');
 return notices+coachingInvitationCards()+liveNotices()+(notices&&!rows.length?'':NotificationsScreen(rows,rows.filter(n=>!n.read).length));
}
let profileOwnerId=currentUser?.user_id||null;
let profileStore=createProfileStore({}, {ownerId:profileOwnerId,storage});
const profileCommunityStore=()=>auth.assurance==='supabase-auth'?persistentCommunity?.store:communityStore;
const makeProfileController=()=>createProfileController({store:profileStore,ownerId:profileOwnerId,onSaved:message=>Toast(message),savePhoto:async (photo,expectedOwner)=>{
 const ownerId=auth.getSession().user?.user_id;
 if(!ownerId||ownerId!==expectedOwner)throw Error('Compte modifié. Reconnecte-toi.');
 const saved=await accountApi.call({operation:'profile-photo-save',photo});
 if(auth.getSession().user?.user_id!==ownerId||saved.profilePhoto!==photo)throw Error('La mise à jour de la photo reste à confirmer.');
 updateProfilePortrait(ownerId,photo);
 auth.setVerifiedProfilePhoto(ownerId,saved.profilePhoto);
},communityStore:{viewerId:communityStore.viewerId,updateOwnProfile:patch=>(profileCommunityStore()||communityStore).updateOwnProfile(patch)},getDogs:()=>accountDogs(),notificationStore:communityStore.getNotificationStore(),navigate:path=>{history.pushState({},'',path);render(true);},render:()=>render()});
let profileController=makeProfileController();
let personalCloud=null;
let accountAuto=null,accountAutoOwner=null;
const premiumWelcome=createPremiumWelcome({storage});
window.addEventListener('online',()=>{void betaWelcome.refresh();});
const betaWelcome=createBetaWelcome({storage,
 async request(id,dismiss){
  const {data,error}=await accountClient.rpc('v2_beta_welcome',{p_owner:id,p_dismiss:dismiss});
  if(error)throw error;
  return data;
 },
 onShow(){if(location.pathname==='/')render();},
 getOwnerId:()=>auth.assurance==='supabase-auth'&&auth.getSession().authenticated?auth.getSession().user?.user_id:null});
function personalSources(){return {profile:profileStore.snapshot(),dogs:dogsStore.list(),tracks:trackLibrary.list(),missions:operationalStore.list().map(m=>({...m,weatherSnapshot:m.weatherSnapshot||opsWeather.snapshot(m)})),associations:[...new Map([...(sharedIndex?.annotations()||[]).filter(a=>a.sessionId.startsWith('ops:')?operationalStore.list().some(m=>'ops:'+(m.originalId||m.id)===a.sessionId):!!sharedIndex.get(a.sessionId)||!!sessionCatalog.get(a.sessionId)),...(sharedIndex?.list()||[]).flatMap(p=>{const dogId=sharedIndex.dogId(p.id);return dogId?[{sessionId:p.id,dogId,...(sharedIndex.training(p.id)?{trainingMemory:sharedIndex.training(p.id)}:{}),...(sharedIndex.outcome(p.id)?{searchOutcome:sharedIndex.outcome(p.id)}:{})}]:[];})].map(a=>[a.sessionId,a])).values()]};}
async function restorePersonalRecord(record,known,resolveDog,ownerId,beforeCommit=()=>{}){
  if(currentUser?.user_id!==ownerId)throw Error('Compte de restauration changé.');const r=structuredClone(record),field=r.kind==='profile'?'primary_dog_id':['track','ops','session-dog-link'].includes(r.kind)?'dogId':null;const cloudDogId=r.payload.dogId;if(field&&r.payload[field])r.payload[field]=await resolveDog(r.payload[field]);if(r.payload.trainingMemory)r.payload.trainingMemory=remapTrainingMemory(r.payload.trainingMemory,{ownerId,fromDogId:cloudDogId,toDogId:r.payload.dogId});if(currentUser?.user_id!==ownerId)throw Error('Compte de restauration changé.');
  beforeCommit();
  if(r.kind==='dog')return dogsStore.restoreCloud(r,known||r.id).id;
  if(r.kind==='track')return trackLibrary.restoreCloud(r,known||'track-cloud-'+r.id).id;
  if(r.kind==='ops'){if(r.payload.dog)r.payload.dog.id=r.payload.dogId;const local=known&&operationalStore.get(known);if(local&&!local.cloudReadOnly&&r.payload.status==='Archivée'&&r.payload.trackingState==='stopped'){const restored=operationalStore.restoreArchivedLocal(r,known);opsGps.reconcile();return restored.id;}return operationalStore.restoreCloud(r).id;}
  if(r.kind==='profile'){profileStore.restoreCloud(r.payload);return 'self';}
  if(r.kind==='session-dog-link'){const p=sharedIndex.get(r.payload.sessionId);if(!p&&(r.payload.dogId||r.payload.trainingMemory))throw Error('Ouvrez d’abord la session Coaching autorisée, puis restaurez son association.');if(r.payload.dogId)sharedIndex.linkDog(p.id,dogsStore.get(r.payload.dogId));if(r.payload.trainingMemory)sharedIndex.linkTraining(p.id,r.payload.trainingMemory);if(r.payload.searchOutcome)await sharedIndex.saveOutcome(r.payload.sessionId,r.payload.searchOutcome);return r.payload.sessionId;}
}
function personalCloudForUser(){if(personalCloud?.ownerId===currentUser?.user_id)return personalCloud.controller;personalCloud?.controller.dispose();const ownerId=currentUser?.user_id;if(!ownerId)return null;
 const controller=createPersonalCloudController({ownerId,client:accountClient,render:()=>render(),getSources:personalSources,restoreRecord:(r,k,d)=>restorePersonalRecord(r,k,d,ownerId)});personalCloud={ownerId,controller};return controller;
}
function personalHasLocal(kind,id){if(kind==='profile')return true;if(kind==='dog')return !!dogsStore.get(id);if(kind==='track')return trackLibrary.list().some(t=>t.id===id);if(kind==='ops')return !!operationalStore.get(id);return !!sharedIndex?.get(id)||!!sharedIndex?.outcome(id);}
function personalCanRestore(record,localId){
 if(document.querySelector('[data-sync-dirty="true"]')||location.pathname==='/track-builder'&&trackEditor.draft?.dirty)return false;
 const local=record.kind==='ops'&&localId&&operationalStore.get(localId);if(local&&!local.cloudReadOnly&&record.payload.status==='Archivée'&&record.payload.trackingState==='stopped'&&(local.originalId||local.id)===(record.payload.originalId||record.payload.id))return true;
 if(document.querySelector('[data-gps-live]'))return false;
 if(record.kind==='session-dog-link'&&(record.payload.dogId||record.payload.trainingMemory)&&!sharedIndex?.get(record.payload.sessionId))return false;
 if(record.kind==='ops'&&localId&&operationalStore.get(localId)&&!operationalStore.get(localId).cloudReadOnly)return false;
 return true;
}
async function removePersonalCopy(record,localId,ownerId){
 if(currentUser?.user_id!==ownerId)throw Error('Compte changé.');if(!localId)return;
 if(record.kind==='dog'){const dog=dogsStore.get(localId);if(dog)dogsStore.remove(localId,{confirmed:true});if(profileStore.snapshot().primary_dog_id===localId)profileStore.setPrimaryDog(null);}
 else if(record.kind==='track'){if(personalHasLocal('track',localId))trackLibrary.remove(localId);}
 else if(record.kind==='ops'){if(personalHasLocal('ops',localId)){const result=operationalStore.remove(localId,{ownerId});if(!result.ok)throw Error(removalError(result.reason));}}
}
function updateAccountSyncUi(){paintAccountSyncUi(document,accountAuto?.view());}

function reconcileAccountAutoSync(){
 const owner=location.pathname!=='/jumolf/device-reset'&&auth.assurance==='supabase-auth'&&auth.getSession().access==='enabled'?currentUser?.user_id:null;if(owner===accountAutoOwner)return;
 accountAuto?.dispose();accountAuto=null;accountAutoOwner=owner;if(!owner)return;
 accountAuto=createAccountAutoSync({ownerId:owner,getOwnerId:()=>auth.getSession().user?.user_id,journal:createPersistenceJournal({ownerId:owner}),repository:createPersonalCloudRepository({client:accountClient,ownerId:owner}),getSources:()=>currentUser?.user_id===owner?personalSources():null,hasLocal:personalHasLocal,findLocal:r=>r.kind==='profile'?'self':r.kind==='dog'?dogsStore.list().find(d=>d.cloudId===r.id||d.id===r.id)?.id:r.kind==='track'?trackLibrary.list().find(t=>t.id==='track-cloud-'+r.id)?.id:r.kind==='ops'?operationalStore.list().find(m=>m.cloudId===r.id)?.id:null,canRestore:personalCanRestore,restoreRecord:(r,k,d,g)=>restorePersonalRecord(r,k,d,owner,g),removeRecord:(r,k)=>removePersonalCopy(r,k,owner),onChange:updateAccountSyncUi,onHydrated:()=>{if(currentUser?.user_id!==owner)return;if(remoteCoachingRoot&&!remoteCoachingRoot.querySelector('[data-remote-phase]')){remoteCoachingMount?.destroy();remoteCoachingMount=null;remoteCoachingRoot=null;remoteCoachingKey='';}render();}});
}

function accountDogs(){
 const rows=dogsStore.list().filter(d=>auth.assurance!=='supabase-auth'||!d.isDemonstration),demo=loboAccount.snapshot();
 if(demo?.status==='ready'&&!rows.some(d=>d.id===demo.dog.id||d.cloudId===demo.dog.id))rows.unshift({...demo.dog,isDemonstration:false,cloudId:demo.dog.id});
 return rows;
}
function trackingDogs(){return activeTrackingDogs(accountDogs());}
function defaultTrackingDog(){return resolveDefaultTrackingDog(accountDogs(),profileStore.snapshot().primary_dog_id);}
function sessionDog(id){const dogs=trackingDogs(),key=id?resolveDogId(dogs,id):defaultTrackingDog()?.id;return dogs.find(d=>d.id===key)||null;}
function localDog(id){const dogs=accountDogs(),key=resolveDogId(dogs,id);return dogs.find(d=>d.id===key)||null;}
async function removeCloudPersonal(kind,localId,cloudId,ownerId,expectedRevision=null){
 const journal=createPersistenceJournal({ownerId}),repository=createPersonalCloudRepository({client:accountClient,ownerId});
 try{const known=await journal.lookup({kind,localId});if(currentUser?.user_id!==ownerId)throw Error('Le compte a changé.');const id=cloudId||known?.id;if(!id)return false;await removeAccountRecord({kind,id,ownerId,getOwnerId:()=>currentUser?.user_id,repository,journal,expectedRevision});return true;}finally{journal.dispose();repository.dispose();}
}
async function removeAccountDog(id,ownerId){
 if(currentUser?.user_id!==ownerId)throw Error('Le compte a changé.');const dog=localDog(id);if(!dog||isProtectedDog(dog))throw Error('Chien protégé ou indisponible.');
 const cloud=auth.assurance==='supabase-auth'?await removeCloudPersonal('dog',id,dog.cloudId,ownerId):false;if(currentUser?.user_id!==ownerId)throw Error('Le compte a changé.');
 try{dogsStore.remove(id,{confirmed:true});}catch(error){throw Error((cloud?'Sauvegarde cloud supprimée ; copie locale non retirée : ':'')+error.message);}
 const preferred=profileStore.snapshot().primary_dog_id;if(resolveDogId([dog],preferred))profileStore.setPrimaryDog(resolveDefaultTrackingDog(accountDogs())?.id||null);
 jumolfController=makeJumolfController();history.pushState({},'','/dogs');render(true);Toast('Chien supprimé ; historiques conservés.');
}
let sessionCloudOwner=null,sessionCloudMap=new Map(),sessionCloudLoading=null,sessionCloudReadAt=0;
function loadSessionCloudMappings(){
 const ownerId=currentUser?.user_id;if(ownerId!==sessionCloudOwner){sessionCloudOwner=ownerId;sessionCloudMap.clear();sessionCloudReadAt=0;}
 if(sessionCloudLoading)return sessionCloudLoading;
 if(auth.assurance!=='supabase-auth'||!ownerId||Date.now()-sessionCloudReadAt<15000)return;
 const rows=operationalStore.list().filter(m=>!m.cloudReadOnly&&m.ownerUserId===ownerId);if(!rows.length)return;
 const journal=createPersistenceJournal({ownerId});
 return sessionCloudLoading=Promise.resolve().then(async()=>{try{const map=new Map();for(const m of rows){const r=await journal.lookup({kind:'ops',localId:m.id});if(r?.revision>0)map.set(m.id,{cloudBacked:true,cloudId:r.id,cloudRevision:r.revision});}if(currentUser?.user_id===ownerId){sessionCloudMap=map;sessionCloudReadAt=Date.now();}return true;}catch{sessionCloudReadAt=Date.now();return false;}finally{journal.dispose();sessionCloudLoading=null;if(currentUser?.user_id===ownerId&&location.pathname==='/sessions')render();}});
}
function sessionRecord(id){return operationalStore.get(id)||pisteCloudMission(id)||sessionCatalog.get(id)||sharedIndex?.get(id)||null;}
function sessionPolicy(id){const record=sessionRecord(id),mapping=sessionCloudOwner===currentUser?.user_id?sessionCloudMap.get(id):null;return sessionRemovalPolicy(mapping?{...record,...mapping}:record,{ownerId:currentUser?.user_id,localOwnerId:coachingHistoryOwnerId,currentSessionId:coachingDraft.session?.id});}
function removalError(reason){return ({storage:'Le stockage local est indisponible. Réessayez sans fermer cette page.',conflict:'Cet historique a changé dans un autre onglet. Actualisez avant de supprimer.',invalid:'Le contenu local est illisible ; son original est conservé.',owner:'Cette suppression est réservée au propriétaire.', 'not-found':'Cette séance n’est plus présente dans cet historique.'})[reason]||reason||'Suppression indisponible.';}
async function removeSession(id,scope,ownerId){
 if(currentUser?.user_id!==ownerId)throw Error('Le compte a changé.');const record=sessionRecord(id),policy=sessionPolicy(id);if(!SessionRemovalConfirmation(policy,{scope}))throw Error(policy.localReason||policy.cloudReason||'Suppression indisponible.');
 if(policy.kind==='operational'){
  if(scope==='cloud')await removeCloudPersonal('ops',id,policy.cloudId,ownerId,policy.cloudRevision);
  if(currentUser?.user_id!==ownerId)throw Error('Le compte a changé.');const result=operationalStore.remove(id,{ownerId,currentSessionId:coachingDraft.session?.id});if(!result.ok)throw Error((scope==='cloud'?'Sauvegarde cloud supprimée ; copie locale non retirée. ':'')+removalError(result.reason));
 }else{const result=coachingHistoryStorage.remove(ownerId,id,{currentSessionId:coachingDraft.session?.id});if(!result.ok)throw Error(removalError(result.reason));const removed=sessionCatalog.remove(id,{ownerId,localOwnerId:coachingHistoryOwnerId,currentSessionId:coachingDraft.session?.id});if(!removed.ok)throw Error(removed.reason);if(coachingDraft.session?.id===id){cleanupCoachingExit();coachingDraft=newCoachingDraft();preparationState=null;searchState=search.createSearch();tracerState=tracer.createTracer();terrainOpen=false;}}
 jumolfController=makeJumolfController();history.pushState({},'','/sessions');render(true);Toast(scope==='cloud'?'Sauvegarde et copie locale supprimées.':'Séance retirée de cet appareil.');
}
function selectedCommunityNotifications(){
 const real=auth.assurance==='supabase-auth',view=communityViewStore(),viewerId=real?currentUser?.user_id:communityStore.viewerId;
 const items=[...communityStore.getNotificationStore().listAll(),...(real?view.getNotificationStore().listAll():[])];
 const state=real?(persistentCommunity?.status().ready?view.getState():null):communityStore.getState();
 return selectCommunityNotifications({items:[...new Map(items.map(n=>[n.id,n])).values()],viewerId,friendshipState:state});
}
function restoreProfileForUser(){const ownerId=currentUser?.user_id||null;if(ownerId===profileOwnerId)return;personalCloud?.controller.dispose();personalCloud=null;profileOwnerId=ownerId;profileStore=createProfileStore({}, {ownerId,storage});profileController=makeProfileController();}
let communityLiveStore=createCommunityLiveStore({communityStore});
function opsLivePolicy(id,mission=operationalStore.get(id)){
 if(typeof mission?.liveSharing==='boolean')return communityLiveStore.setSessionPolicy({sessionType:'ops',sessionId:id,patch:{share_live:mission.liveSharing}});
 return communityLiveStore.getSessionPolicy('ops',id);
}

let notifiedCoachingStarts=new Set();
let operationalUI={mode:'',eventType:'Départ',note:''};
const operationalChronoInterval=createScreenTimer();
const coachingAgeInterval=createScreenTimer();
const gpsChronoInterval=createScreenTimer();
const sessionGestures = mountSessionUnlockGestures({
  document, window, onDiagnostic:noteOpsLifecycle, searchLocked: () => searchUI.locked,
  unlockSearch() {
    searchUI = {...searchUI, locked: false};
    render();
  },
  unlockTerrain(missionId) {
    if (operationalUI.terrainMissionId === missionId) {
      noteOpsLifecycle('unlock_ok');operationalUI = {...operationalUI, terrainMissionId: null};
    }
    render();
  }
});
let preparationState=null;
// Local assignment metadata only; never part of a spatial projection or pose.
let coachingReferenceAssignment=null;
function confirmCoachingTracerReference(form){
 const request={sessionId:form.dataset.sessionId,authorId:form.dataset.authorId,phase:form.dataset.phase,referenceId:form.elements.reference.value};
 const candidate=()=>{if(!preparationState||(qaInitialized?location.pathname!=='/qa/coaching':location.pathname!=='/coaching/session'||coachingDraft.session?.id!==request.sessionId||JSON.stringify(preparationState.session)!==JSON.stringify(coachingDraft.session))||preparationState.session.id!==request.sessionId||preparationState.viewerId!==request.authorId||preparationState.phase!==request.phase||!preparation.canChooseSessionReference(preparationState)||searchState.phase!=='PREPARATION'||searchState.layingSegments.some(segment=>segment.length)||tracerState.phase!=='before'||tracerState.segments.some(segment=>segment.length))throw Error('Choix refusé : la session ou la préparation a changé.');const items=preparationState.session.traceType==='gpx'?gpxReferenceChoices(trackLibrary.list()):trackLibrary.list();const track=items.find(item=>item.id===request.referenceId);if(!track)throw Error('Cette référence n’est plus disponible.');return track;};
 let initial;
 try{initial=candidate();}catch(error){preparationUI.feedback=error.message;render();return;}
 const fingerprint=JSON.stringify(initial);
 ConfirmationDialog({title:'Confirmer cette piste ?',description:'Ce choix concerne cette session uniquement. Il ne démarre pas la pose et ne nécessite pas une seconde acceptation de votre part.',onConfirm:()=>{
  try{const track=candidate();if(JSON.stringify(track)!==fingerprint)throw Error('La référence a changé pendant la confirmation.');
   const next=preparation.selectSessionReference(preparationState,track,{sessionId:request.sessionId,authorParticipantId:request.authorId,expectedPhase:request.phase,actionId:crypto.randomUUID(),occurredAt:new Date().toISOString()},{knownPeople:qaInitialized?[]:coachingDraft.knownPeople||[]});
   if(!qaInitialized)coachingDraft={...coachingDraft,session:structuredClone(next.session),preparationTrack:structuredClone(next.session.preparation),knownPeople:[...new Set([...(coachingDraft.knownPeople||[]),request.authorId,...(track.ownerId?[track.ownerId]:[])])]};
   preparationState=next;preparationUI={...preparationUI,feedback:'Référence choisie. Vous pouvez rejoindre le départ.'};
  }catch(error){preparationUI.feedback=error.message;}
  render();
 }});
}
const coachingForms = createCoachingSessionForms({
  read: () => ({
    route: location.pathname, preparation: preparationState, search: searchState,
    tracer: tracerState, preparationUI, searchUI, tracerUI, debriefUI
  }),
  setSearch: next => { searchState = next; },
  setTracer: next => { tracerState = next; },
  setDebriefUI: next => { debriefUI = next; },
  setPreparationUI: next => { preparationUI = next; },
  render, confirmDialog: ConfirmationDialog,
  focus: selector => document.querySelector(selector)?.focus(),
  references: {
    response: confirmCoachingReferenceResponse, assignment: confirmCoachingReferenceAssignment,
    delegation: confirmCoachingReferenceDelegation, tracer: confirmCoachingTracerReference
  }
});

function initializeCoachingReferenceAssignment(){
 const session=coachingDraft.session,creation=coachingDraft.sessionCreation;
 const validId=value=>typeof value==='string'&&value.length>0&&value.trim()===value;
 const referenceId=session?.preparation?.id;
 if(qaInitialized||!validId(session?.id)||creation?.sessionId!==session.id||!validId(creation?.creatorUserId)||!validId(creation?.creatorParticipantId)||!validId(referenceId)){
  coachingReferenceAssignment=null;return;
 }
 const roles=session.roles,members=session.participants;
 if(!roles||!Array.isArray(members)||!Array.isArray(roles.observers)||Object.keys(roles).some(role=>!['driver','traceur','coach','observers'].includes(role))){coachingReferenceAssignment=null;return;}
 const ids=members.map(p=>p?.id);
 const assigned=[roles.driver,roles.traceur,roles.coach,...roles.observers].filter(id=>id!==null);
 if(ids.some(id=>!validId(id))||new Set(ids).size!==ids.length||!ids.includes(creation.creatorParticipantId)||assigned.some(id=>!ids.includes(id))||new Set(roles.observers).size!==roles.observers.length){coachingReferenceAssignment=null;return;}
 const participants=ids.map(id=>({id,functions:[...['driver','traceur','coach'].filter(role=>roles[role]===id),...(roles.observers.includes(id)?['observer']:[])]}));
 if(participants.some(p=>!p.functions.length)){coachingReferenceAssignment=null;return;}
 const context=Object.freeze({sessionId:session.id,creatorParticipantId:creation.creatorParticipantId,assignmentAuthority:'coach-role',
  participants:Object.freeze(participants.map(p=>Object.freeze({...p,functions:Object.freeze(p.functions)}))),
  references:Object.freeze([Object.freeze({id:referenceId,layingStarted:false})]),delegations:Object.freeze([])});
 // Same session: retain the exact instance, or fail closed on changed metadata.
 if(coachingReferenceAssignment?.state.sessionId===session.id){
  if(JSON.stringify(coachingReferenceAssignment.context)!==JSON.stringify(context))coachingReferenceAssignment=null;
  return;
 }
 coachingReferenceAssignment=Object.freeze({context,state:createReferenceAssignmentState(context)});
}
function transmitCoachingReferenceAutomatically(){
 const session=coachingDraft.session,entry=coachingReferenceAssignment,identity=coachingDraft.identityContext,creation=coachingDraft.sessionCreation;
 if(qaInitialized||!session||!entry||entry.state.sessionId!==session.id||!['connected_traceur','self_trace'].includes(session.scenario)||!['prepared','gpx'].includes(session.traceType)||creation?.creatorUserId!==currentUser?.user_id||identity?.userId!==currentUser?.user_id||identity.participantId!==creation.creatorParticipantId||identity.source!=='mock-auth'||identity.assurance!=='local-simulation')return;
 const id=session.preparation?.id,beneficiary=session.roles.traceur;
 if(!id||!entry.context.participants.find(p=>p.id===beneficiary)?.functions.includes('traceur'))return;
 const assignment=getReferenceAssignment(entry.state,id);
 // A render/re-entry never repeats a transmission, including after refusal.
 if(assignment.status!=='none'||assignment.assignments.length||assignment.locked)return;
 const action={actionId:crypto.randomUUID(),type:'assign',sessionId:session.id,referenceId:id,authorParticipantId:creation.creatorParticipantId,beneficiaryParticipantId:beneficiary,assignmentId:crypto.randomUUID(),expectedRevision:assignment.revision,delegationId:null,occurredAt:new Date().toISOString(),origin:'simulation:coaching-reference-automatic',assurance:'local-simulation'};
 const state=applyReferenceAssignmentAction(entry.state,entry.context,action);
 coachingReferenceAssignment=Object.freeze({...entry,state});
}
function invalidateCoachingReferenceAssignment(){
 if(coachingReferenceAssignment&&(qaInitialized||coachingReferenceAssignment.state.sessionId!==coachingDraft.session?.id||coachingDraft.sessionCreation?.creatorUserId!==currentUser?.user_id))coachingReferenceAssignment=null;
}
function coachingReferenceAssignmentView(){
 const localUser=auth.getSession().user,identity=coachingDraft.identityContext,creation=coachingDraft.sessionCreation,session=coachingDraft.session,entry=coachingReferenceAssignment;
 if(qaInitialized||preparationState&&!canParticipate(preparationState,preparationState.viewerId)||!entry||!session||!localUser?.user_id||identity?.userId!==localUser.user_id||identity.source!=='mock-auth'||identity.assurance!=='local-simulation'||creation?.creatorUserId!==localUser.user_id||creation.creatorParticipantId!==identity.participantId||creation.sessionId!==session.id||entry.state.sessionId!==session.id||entry.context.sessionId!==session.id||entry.context.creatorParticipantId!==identity.participantId||entry.state.creatorParticipantId!==identity.participantId)return null;
 const ref=session.preparation,roles=session.roles;
 if(!ref?.id||entry.context.references.length!==1||entry.context.references[0].id!==ref.id||!Object.hasOwn(entry.state.references,ref.id)||preparationState?.session.id!==session.id||preparationState.viewerId!==identity.participantId)return null;
 // Use actual session functions, never a DEV perspective as an identity or a
 // new reference.read grant. Visibility is the existing creation-screen rule.
 const members=session.participants.map(p=>({id:p.id,functions:[...['driver','traceur','coach'].filter(role=>roles[role]===p.id),...(roles.observers.includes(p.id)?['observer']:[])]}));
 if(JSON.stringify(members)!==JSON.stringify(entry.context.participants)||!members.find(p=>p.id===identity.participantId)?.functions.includes(session.creatorRole)||!coaching.canSeeReference(session.mode,session.creatorRole,!!roles.coach&&roles.coach===roles.traceur))return null;
 // Refuse after existing pose/search facts; do not manufacture a lock or pose
 // attestation, and do not change the existing terrain modules.
 if(!['before','approaching','arrived'].includes(tracerState.phase)||tracerState.segments.some(segment=>segment.length)||preparationState.physicalLaid||searchState.phase!=='PREPARATION'||searchState.layingSegments.some(segment=>segment.length))return null;
 const assignment=getReferenceAssignment(entry.state,ref.id);
 if(assignment.locked||!['none','pending','accepted','declined'].includes(assignment.status))return null;
 const beneficiaries=session.participants.filter(p=>p.id===roles.traceur&&members.find(member=>member.id===p.id)?.functions.includes('traceur')).map(p=>({id:p.id,name:p.name}));
 if(!beneficiaries.length)return null;
 return {sessionId:session.id,referenceId:ref.id,referenceName:session.traceType==='gpx'?(ref.fileName||ref.name):ref.name,revision:assignment.revision,status:assignment.status,beneficiaries,beneficiaryName:beneficiaries.find(p=>p.id===assignment.current?.beneficiaryParticipantId)?.name||''};
}
function confirmCoachingReferenceAssignment(form){
 const request={sessionId:form.dataset.sessionId,referenceId:form.dataset.referenceId,revision:Number(form.dataset.revision),beneficiaryParticipantId:form.elements.beneficiary.value};
 const view=coachingReferenceAssignmentView();
 if(!view||view.status!=='none'||request.sessionId!==view.sessionId||request.referenceId!==view.referenceId||!Number.isSafeInteger(request.revision)||request.revision!==view.revision||!view.beneficiaries.some(p=>p.id===request.beneficiaryParticipantId)){Toast('Attribution indisponible : contexte modifié ou non autorisé.');return;}
 ConfirmationDialog({title:'Confirmer l’attribution ?',description:'Cette attribution simulée restera en attente d’acceptation. Aucune invitation ni réponse distante ne sera envoyée.',onConfirm:()=>{
  const current=coachingReferenceAssignmentView();
  if(!current||current.status!=='none'||current.sessionId!==request.sessionId||current.referenceId!==request.referenceId||current.revision!==request.revision||!current.beneficiaries.some(p=>p.id===request.beneficiaryParticipantId)){Toast('Attribution refusée : la confirmation n’est plus valide.');return;}
  const action={actionId:crypto.randomUUID(),sessionId:request.sessionId,referenceId:request.referenceId,authorParticipantId:coachingDraft.identityContext.participantId,beneficiaryParticipantId:request.beneficiaryParticipantId,type:'assign',occurredAt:new Date().toISOString(),origin:'simulation:coaching-reference-assignment',assurance:'local-simulation',delegationId:null,expectedRevision:request.revision,assignmentId:crypto.randomUUID()};
  try{
   const state=applyReferenceAssignmentAction(coachingReferenceAssignment.state,coachingReferenceAssignment.context,action);
   coachingReferenceAssignment=Object.freeze({...coachingReferenceAssignment,state});
   render();
  }catch{Toast('Attribution refusée : état incompatible.');}
 }});
}
// DEV actor selection is a session-bound simulation, never an auth identity.
function coachingReferenceResponseView(){
 const user=auth.getSession().user,d=coachingDraft,session=d.session,entry=coachingReferenceAssignment,p=preparationState;
 if(qaInitialized||preparationState&&!canParticipate(preparationState,preparationState.viewerId)||!entry||!session||!user?.user_id||d.identityContext?.userId!==user.user_id||d.identityContext.source!=='mock-auth'||d.identityContext.assurance!=='local-simulation'||d.sessionCreation?.creatorUserId!==user.user_id||d.sessionCreation.sessionId!==session.id||entry.state.sessionId!==session.id||p?.session.id!==session.id||p.scenario!==(session.roles.traceur===session.roles.driver?'solo':'session')||p.traceurKind!=='internal')return null;
 const view=preparation.preparationView(p),id=session.roles.traceur;
 if(view.role!=='traceur'||view.viewerId!==id||!entry.context.participants.find(m=>m.id===id)?.functions.includes('traceur'))return null;
 const actor=preparationUI.referenceResponseActor,simulated=id!==d.identityContext.participantId;
 if(simulated&&(!actor||actor.sessionId!==session.id||actor.participantId!==id))return null;
 if(!['before','approaching','arrived'].includes(tracerState.phase)||tracerState.segments.some(segment=>segment.length)||p.physicalLaid||searchState.phase!=='PREPARATION'||searchState.layingSegments.some(segment=>segment.length))return null;
 const ref=session.preparation;if(!ref?.id||entry.context.references.length!==1||entry.context.references[0].id!==ref.id)return null;
 const assignment=getReferenceAssignment(entry.state,ref.id);
 const record=assignment.current||assignment.assignments.at(-1);
 if(assignment.locked||record?.beneficiaryParticipantId!==id||!['pending','accepted','declined'].includes(assignment.status))return null;
 return {sessionId:session.id,referenceId:ref.id,referenceName:ref.fileName||ref.name,assignmentId:record.assignmentId,revision:assignment.revision,participantId:id,status:assignment.status,simulated};
}
function confirmCoachingReferenceResponse(form){
 const request={type:form.dataset.command,sessionId:form.dataset.sessionId,referenceId:form.dataset.referenceId,assignmentId:form.dataset.assignmentId,revision:Number(form.dataset.revision)};
 const compatible=v=>!!v&&v.status==='pending'&&['accept','decline'].includes(request.type)&&Number.isSafeInteger(request.revision)&&v.revision===request.revision&&v.sessionId===request.sessionId&&v.referenceId===request.referenceId&&v.assignmentId===request.assignmentId;
 const initial=coachingReferenceResponseView();if(!compatible(initial)){Toast('Réponse indisponible : destinataire ou contexte incompatible.');return;}
 ConfirmationDialog({title:request.type==='accept'?'Accepter ce parcours ?':'Refuser ce parcours ?',description:'Réponse locale uniquement. Elle ne constitue pas une preuve de pose.',onConfirm:()=>{
  const view=coachingReferenceResponseView();if(!compatible(view)||view.participantId!==initial.participantId||view.simulated!==initial.simulated){Toast('Réponse refusée : contexte modifié.');return;}
  const action={actionId:crypto.randomUUID(),type:request.type,sessionId:view.sessionId,referenceId:view.referenceId,assignmentId:view.assignmentId,expectedRevision:view.revision,authorParticipantId:view.participantId,beneficiaryParticipantId:view.participantId,delegationId:null,occurredAt:new Date().toISOString(),origin:view.simulated?'simulation:coaching-reference-response-dev':'simulation:coaching-reference-response',assurance:'local-simulation'};
  try{const state=applyReferenceAssignmentAction(coachingReferenceAssignment.state,coachingReferenceAssignment.context,action);coachingReferenceAssignment=Object.freeze({...coachingReferenceAssignment,state});render();}catch{Toast('Réponse refusée : état incompatible.');}
 }});
}
// Delegation metadata is separate from spatial access and creator attribution.
function coachingReferenceDelegationView(){
 const localUser=auth.getSession().user,identity=coachingDraft.identityContext,creation=coachingDraft.sessionCreation,session=coachingDraft.session,entry=coachingReferenceAssignment;
 if(qaInitialized||preparationState&&!canParticipate(preparationState,preparationState.viewerId)||!entry||!session||!localUser?.user_id||identity?.userId!==localUser.user_id||identity.source!=='mock-auth'||identity.assurance!=='local-simulation'||creation?.creatorUserId!==localUser.user_id||creation.creatorParticipantId!==identity.participantId||creation.sessionId!==session.id||entry.state.sessionId!==session.id||entry.context.sessionId!==session.id||entry.context.creatorParticipantId!==identity.participantId||entry.state.creatorParticipantId!==identity.participantId)return null;
 if(preparationState?.session.id!==session.id||preparationState.viewerId!==identity.participantId||preparation.preparationView(preparationState).role==='observer'||['SEARCH_FINISHED','DEBRIEF','ARCHIVED'].includes(searchState.phase))return null;
 const roles=session.roles,members=session.participants.map(p=>({id:p.id,functions:[...['driver','traceur','coach'].filter(role=>roles[role]===p.id),...(roles.observers.includes(p.id)?['observer']:[])]}));
 if(JSON.stringify(members)!==JSON.stringify(entry.context.participants))return null;
 const ledger=entry.state.delegationLedger;
 const records=(ledger?.records||[]).map(d=>({id:d.id,beneficiaryParticipantId:d.beneficiaryParticipantId,beneficiaryName:session.participants.find(p=>p.id===d.beneficiaryParticipantId)?.name||'Participant indisponible',status:d.status,transitions:d.transitions.map(t=>({status:t.status,occurredAt:t.occurredAt,authorParticipantId:t.authorParticipantId}))}));
 const beneficiaries=session.participants.filter(p=>members.find(m=>m.id===p.id)?.functions.includes('coach')&&!records.some(d=>d.beneficiaryParticipantId===p.id&&d.status==='active')).map(p=>({id:p.id,name:p.name}));
 return {sessionId:session.id,revision:ledger?.revision??0,beneficiaries,records};
}
function confirmCoachingReferenceDelegation(form){
 const request={type:form.dataset.command,sessionId:form.dataset.sessionId,revision:Number(form.dataset.revision),beneficiaryParticipantId:form.elements.beneficiary.value,delegationId:form.dataset.delegationId};
 const compatible=view=>!!view&&view.sessionId===request.sessionId&&Number.isSafeInteger(request.revision)&&view.revision===request.revision&&(request.type==='grant'?view.beneficiaries.some(p=>p.id===request.beneficiaryParticipantId):request.type==='revoke'&&view.records.some(d=>d.id===request.delegationId&&d.beneficiaryParticipantId===request.beneficiaryParticipantId&&d.status==='active'));
 if(!compatible(coachingReferenceDelegationView())){Toast('Délégation indisponible : contexte modifié ou non autorisé.');return;}
 const grant=request.type==='grant';
 ConfirmationDialog({title:grant?'Accorder la délégation ?':'Révoquer la délégation ?',description:grant?'Le Coach pourra attribuer la référence. Cette délégation simulée ne donne aucun droit supplémentaire de lecture, de pause ou de clôture.':'Le Coach perdra ce droit d’attribution. L’historique restera conservé dans cette session simulée.',onConfirm:()=>{
  if(!compatible(coachingReferenceDelegationView())){Toast('Délégation refusée : la confirmation n’est plus valide.');return;}
  const action={actionId:crypto.randomUUID(),type:grant?'delegation-grant':'delegation-revoke',sessionId:request.sessionId,authorParticipantId:coachingDraft.identityContext.participantId,beneficiaryParticipantId:request.beneficiaryParticipantId,delegationId:grant?crypto.randomUUID():request.delegationId,permission:'reference.assign',occurredAt:new Date().toISOString(),origin:'simulation:coaching-reference-delegation',assurance:'local-simulation',expectedRevision:request.revision};
  try{
   const state=applyReferenceAssignmentAction(coachingReferenceAssignment.state,coachingReferenceAssignment.context,action);
   coachingReferenceAssignment=Object.freeze({...coachingReferenceAssignment,state});render();
  }catch{Toast('Délégation refusée : état incompatible.');}
 }});
}
let tracerState=tracer.createTracer();
let tracerUI={};
let terrainOpen=false;
let searchState=search.createSearch();
let searchUI={};
let debriefUI={tab:'summary'};
function gpsContext(){return {draft:coachingDraft,preparation:preparationState,tracer:tracerState,search:searchState,user:currentUser,qa:qaInitialized};}
function gpsFeedback(){
 if(globalThis.location?.pathname?.startsWith('/operational')||!ownsTracerGps(gpsContext()))return;
 const live=document.querySelector('[data-gps-live]'),status=tracerGps.view();
 if(live&&!live.dataset.gpsApproach&&tracerState.gpsPose&&live.dataset.gpsRunning===String(status.running)){captureCoachingPreparation();showCoachingPreparationWarning();refreshGpsScreen(tracerState.gpsPose,status);}
 else render();
}
const tracerGps=createTracerGpsController({getContext:gpsContext,setTracer:t=>{tracerState=t;},render:gpsFeedback});
function driverGpsFeedback(){if(globalThis.location?.pathname?.startsWith('/operational')||!ownsDriverGps(gpsContext()))return;const live=document.querySelector('[data-gps-kind="search"]'),status=driverGps.view();if(live&&searchState.gpsSearch&&live.dataset.gpsRunning===String(status.running)){captureCoachingPreparation();showCoachingPreparationWarning();refreshGpsScreen(searchState.gpsSearch,status);const clock=document.querySelector('[data-gps-clock]');if(clock){const n=Math.floor(searchGpsActiveMs(searchState)/1000);clock.textContent=`${String(Math.floor(n/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`;}}else render();}
const driverGps=createDriverGpsController({getContext:gpsContext,setSearch:s=>{searchState=s;},render:driverGpsFeedback});


let approvedOpsDraftStart=null;
function operationalGpsContext(){const route=resolveOperationalRoute(location.pathname);
 const mission=route?.missionId?operationalStore.get(route.missionId):null;
 return {user:currentUser,route,mission:mission?.cloudReadOnly?null:mission};}
function operationalGpsFeedback(){
 const c=operationalGpsContext();if(!ownsOperationalGps(c))return;
 const live=document.querySelector('[data-gps-kind="ops"]'),status=opsGps.view();
 if(operationalGpsOwnerId===c.user.user_id)opsDiagnostics?.gps(status.status);
 if(status.warning&&operationalUI.storageWarning!==status.warning)Toast(status.warning);operationalUI={...operationalUI,storageWarning:status.warning};
 // Keep the hold target attached while positioning updates arrive.
 const terrain=document.querySelector('[data-operational-terrain]');
 if(terrain&&operationalUI.terrainMissionId===c.mission.id&&['active','paused'].includes(c.mission.trackingState)){
  const distance=terrain.querySelector('[data-terrain-distance]'),gps=terrain.querySelector('[data-terrain-gps]');
  if(distance)distance.textContent=(c.mission.gpsTrack.distanceM/1000).toFixed(2).replace('.',',')+' km';
  if(gps)gps.textContent=status.status==='fresh'?'Position reçue':'En attente';
  return;
 }
 if(!live&&operationalUI.showDetails)return;
 if(live&&live.dataset.gpsRunning===String(status.running)&&live.dataset.opsRetry===String(status.retryAvailable)){
  const distance=live.querySelector('[data-gps-distance]'),clock=live.querySelector('[data-operational-chrono]'),text=live.querySelector('[data-ops-gps-status]');
  const attempt=live.querySelector('[data-ops-attempt]');
  if(attempt)attempt.textContent=currentAttempt(c.mission.gpsTrack);
  if(distance)distance.textContent=(c.mission.gpsTrack.distanceM/1000).toFixed(2).replace('.',',')+' km';
  if(clock)clock.textContent=formatOperationalGpsClock(operationalStore.trackingElapsedMs(c.mission.id));
  if(text)showOpsStatus(text,status);
  const warning=live.querySelector('[data-ops-storage-warning]');if(warning){warning.textContent=status.warning;warning.hidden=!status.warning;}
  trackSmart.reconcile();
 mountGpsMaps({livePose:c.mission.gpsTrack,lastFix:status.lastFix});
 }else render();
}
const opsGps=createOperationalGpsController({getContext:operationalGpsContext,getStore:()=>operationalStore,render:operationalGpsFeedback});
const opsWeather=createOperationalWeatherController({getContext:operationalGpsContext,storage,onError:message=>Toast(message)});

// A restored history page still contains the old cockpit, but pagehide stopped its watch.
window.addEventListener('pageshow',event=>{
 if(event.persisted&&document.querySelector('[data-gps-kind="ops"]'))operationalGpsFeedback();
});
window.addEventListener('pagehide',()=>{opsGps.pause();tracerGps.pause();driverGps.pause();captureCoachingPreparation();});

let qaMode='normal';
let qaScenario='connected_traceur';
let qaUI={error:''};
let qaInitialized=false;
let preparationUI={simulatorOpen:false,feedback:''};
const coachingPreparationStorage=createCoachingSessionStorage(storage);
let coachingPreparationOwnerId;
let coachingPreparationNotice='',coachingPreparationShownNotice='';
function restoreCoachingPreparationForUser(){
 const ownerId=currentUser?.user_id||null;
 if(ownerId===coachingPreparationOwnerId)return;
 coachingPreparationOwnerId=ownerId;coachingPreparationNotice='';coachingPreparationShownNotice='';
 // A profile change never carries a prior profile's in-memory cockpit.
 coachingDraft=newCoachingDraft();preparationState=null;coachingReferenceAssignment=null;
 tracerState=tracer.createTracer();searchState=search.createSearch();terrainOpen=false;
 tracerUI={};searchUI={};preparationUI={simulatorOpen:false,feedback:''};
 if(!ownerId)return;
 const loaded=coachingPreparationStorage.load(ownerId);
 if(!loaded.ok){coachingPreparationNotice='Préparation locale indisponible. La sauvegarde existante est conservée.';return;}
 if(!loaded.snapshot)return;
 const snapshot=loaded.snapshot;
 // Completed history wins over a preparation retained by a stale tab.
 if(isCollectivelyClosed(sessionCatalog.get(snapshot.draft.session.id)?.searchState.phase)){
  const cleared=coachingPreparationStorage.clear(ownerId);
  if(!cleared.ok)coachingPreparationNotice='Une ancienne préparation subsiste dans un autre onglet. La session terminée reste accessible dans Sessions.';
  return;
 }
 coachingDraft=snapshot.draft;preparationState=snapshot.preparationState;
 tracerState=snapshot.tracerState;searchState=snapshot.searchState;
 coachingReferenceAssignment=snapshot.referenceAssignment;terrainOpen=snapshot.terrainOpen;
 searchUI={locked:!!snapshot.searchLocked};
 coaching.reserveSessionIds([coachingDraft.session.id]);
 if(isExitClosure(searchState.phase))exitSavePending=true;
 preparationUI.feedback=searchState.phase==='PREPARATION'?'Préparation retrouvée sur cet appareil.':'Session terrain retrouvée sur cet appareil. Position en acquisition.';
}
function captureCoachingPreparation(){
 const ownerId=currentUser?.user_id;
 if(qaInitialized||!ownerId||ownerId!==coachingPreparationOwnerId)return;
 if(coachingDraft.identityContext?.userId!==ownerId||isExitClosure(searchState.phase))return;
 // GPS return can advance the poser before the screen synchronizes the session.
 if(preparationState)searchState=syncSession(searchState,preparationState,tracerState);
 const snapshot={draft:coachingDraft,preparationState,tracerState,searchState,referenceAssignment:coachingReferenceAssignment,terrainOpen,searchLocked:!!searchUI.locked};
 const result=isRecoverableCoachingSession(snapshot)?coachingPreparationStorage.save(ownerId,snapshot):coachingPreparationStorage.clear(ownerId);
 coachingPreparationNotice=result.ok?'':result.reason==='conflict'?'Session modifiée dans un autre onglet. Sauvegarde refusée pour préserver les données ; cette session reste en mémoire.':'Sauvegarde de la session impossible. Cette session reste en mémoire et risque d’être perdue au rechargement.';
}
function showCoachingPreparationWarning(){
 if(coachingPreparationNotice&&coachingPreparationNotice!==coachingPreparationShownNotice)Toast(coachingPreparationNotice);
 coachingPreparationShownNotice=coachingPreparationNotice;
}

let exitRoute='',exitSavePending=false,normalCoachingBeforeQa=null;
function exitSnapshot(){return {session:preparationState.session,draft:coachingDraft,preparationState,tracerState,searchState,referenceAssignment:coachingReferenceAssignment,terrainOpen,searchLocked:!!searchUI.locked};}
function exitActor(){return qaInitialized?{participantId:preparationState?.viewerId}:resolveSessionExitActor(coachingDraft,currentUser);}
function cleanupCoachingExit(){
 exitActions.invalidate();
 sessionGestures.cancelSearch();
 gpsChronoInterval.stop();
 coachingAgeInterval.stop();
 tracerUI={};searchUI={};preparationUI={simulatorOpen:false,feedback:''};
}
function applyExitSnapshot(n){preparationState=n.preparationState;tracerState=n.tracerState;searchState=n.searchState;if(!qaInitialized)coachingDraft=n.draft;}
const exitActions = createCoachingExitActions({
  document, route: () => location.pathname, ready: () => !!preparationState,
  locked: () => searchUI.locked, snapshot: exitSnapshot, actor: exitActor,
  isQa: () => qaInitialized, notify: Toast,
  storage: () => ({
    ownerId: currentUser.user_id, sessionStore: coachingPreparationStorage,
    historyStorage: coachingHistoryStorage, records: sessionCatalog.list()
  }),
  home() {
    cleanupCoachingExit();
    history.pushState({}, '', '/');
    render(true);
  },
  apply(next) {
    applyExitSnapshot(next);
    cleanupCoachingExit();
  },
  reportSave(ok, retry) {
    exitSavePending = !ok;
    coachingPreparationNotice = ok ? '' : retry
      ? 'Sauvegarde incomplète : les données restent conservées en mémoire. Réessayez sans recharger.'
      : 'Sauvegarde incomplète : les données restent en mémoire. Réessayez sans recharger.';
    coachingHistoryNotice = '';
    if (retry) render();
    else render(true);
  }
});


const newTrackUI=()=>({view:'list',selectedId:null,fileId:null,name:'',notice:'',error:''});
let trackUI=newTrackUI();
let trackEditor={draft:null,selectedPointId:null,nextPointKind:'via',results:[],notice:'',error:'',routeKey:'',copySource:null};
let scentCorridorVisible=true,scentWindDegrees=0,scentWind=null,scentWindKey='',scentWindPending=null;
async function refreshScentWind(){
 const draft=trackEditor.preview?.draft||trackEditor.draft,p=draft?.points?.[0];if(!scentCorridorVisible||!p||draft?.coordinateSpace!=='wgs84')return;
 const key=[p.y.toFixed(3),p.x.toFixed(3)].join(',');if(scentWindKey===key&&(scentWind||scentWindPending))return;
 scentWindKey=key;scentWind=null;
 const task=(async()=>{try{
  const url='https://api.open-meteo.com/v1/forecast?'+new URLSearchParams({latitude:String(p.y),longitude:String(p.x),current:'wind_speed_10m,wind_direction_10m',wind_speed_unit:'kmh',timezone:'auto'});
  const response=await fetch(url,{credentials:'omit'});if(!response.ok)throw Error('Météo indisponible');
  const data=await response.json(),speed=Number(data?.current?.wind_speed_10m),from=Number(data?.current?.wind_direction_10m);
  if(!Number.isFinite(speed)||!Number.isFinite(from))throw Error('Vent indisponible');
  if(scentWindKey!==key||!scentCorridorVisible)return;
  scentWind={speed,from,observedAt:data.current.time,source:'Open-Meteo'};scentWindDegrees=(from+180)%360;
 }catch{if(scentWindKey===key)scentWind={error:true};}
 finally{if(scentWindKey===key&&scentCorridorVisible&&location.pathname==='/track-builder')render();}})();
 scentWindPending=task;await task;if(scentWindPending===task)scentWindPending=null;
}
let smartDogHydrationKey='';
let smartEntryOpenedKey=null;
let trackEditorActive=false,trackEditorHref='/track-builder';
const mapGestures = mountTrackMapGestures({
  document, window, getEditor: () => trackEditor,
  active: () => location.pathname === '/track-builder',
  change: editorChange, notify: Toast,
  update(patch) {
    trackEditor = {...trackEditor, ...patch};
    render();
  }
});
const smartTrackFingerprint=()=>JSON.stringify([trackEditor.draft?.id,trackEditor.draft?.points,trackEditor.draft?.name,trackEditor.draft?.description,trackEditor.draft?.category,trackEditor.draft?.difficulty,trackEditor.draft?.dogId,trackEditor.draft?.notes,trackEditor.draft?.activeMode]);
function updateSmartCommuneSuggestions(){
 const panel=document.querySelector('[data-smart-panel][open]');
 if(!panel)return;
 const state=trackSmart.view();
 const suggestions=panel.querySelector('#smart-commune-results');
 const generate=panel.querySelector('[data-smart-generate-form] button[type="submit"]');
 if(suggestions)suggestions.innerHTML=smartCommuneSuggestions(state);
 if(generate)generate.disabled=state.busy||!state.commune;
}
const trackSmart=createSmartTrackController({onSuggestions:updateSmartCommuneSuggestions,service:createSmartTrackService({getAuthorization:async()=>{const {data}=await accountClient.auth.getSession();return data?.session?{Authorization:`Bearer ${data.session.access_token}`}:{}}}),getContext:()=>location.pathname==='/track-builder'&&trackEditor.draft?{ownerId:currentUser?.user_id,key:trackEditor.routeKey,fingerprint:smartTrackFingerprint(),access:jumolfAccess()}:null,onChange:()=>{if(location.pathname==='/track-builder')render();}});
let missionMount=null,missionSourceBrief='',missionDog=null;
function canineTrackContext(dogId){
 const selected=sessionDog(dogId),demo=loboAccount.snapshot();dogId=selected?.cloudId&&selected.cloudId===demo?.dog?.id?demo.dog.id:selected?.id||dogId;
 const token=new URLSearchParams(location.search).get('jumolfNext'),request=token?jumolfController.generatorPreparation(token):null,raw=jumolfController.canineContext(dogId,request&&request.dogId===dogId?request.selection:{});
 const present=dog=>{const id=resolveDogId(trackingDogs(),dog.id);return id?{...dog,id}:dog;},context={...raw,dog:raw.dog?present(raw.dog):null,dogs:raw.dogs.map(present)};
 if(token&&(!request||request.dogId!==dogId))return {...context,recommendations:[],declarations:context.declarations.filter(d=>d.startsWith('Chien ·'))};return {...context,...(request&&request.dogId===dogId?{recommendationId:request.recommendationId}:{} )};
}
function missionContext(){
 const state=jumolfStore.accessSnapshot(),r=auth.assurance==='supabase-auth'?currentUser?.jumolf_entitlement:null,a=resolveJumolfAccess(auth.assurance==='supabase-auth'?{...state,jumolf_entitlement:r?.entitlement||'none',entitlement_record:r||{entitlement:'none'}}:state),training=trackEditor.preview||trackEditor.canine;
 if(location.pathname!=='/track-builder'||!currentUser?.user_id||!a.entitlement_valid||a.entitlement!=='premium'||training?.ownerId!==currentUser.user_id||!training.options)return null;
 const consents=state.consents,draft=trackEditor.preview?.draft||trackEditor.draft;
 return {ownerId:currentUser.user_id,key:trackEditor.routeKey,draft,proposal:training.proposal,options:training.options,weatherAllowed:!!consents.weather,preview:!!trackEditor.preview,previewId:trackEditor.preview?.proposal.id,proposalPosition:trackSmart.view().proposals.findIndex(p=>p.id===trackEditor.preview?.proposal.id)+1,proposalCount:trackSmart.view().proposals.length,title:training.proposal.title,dog:consents.dog_history&&missionDog?.id===(trackEditor.preview?.dogId||draft?.dogId)?missionDog:null,viewer:{name:currentUser.name},sourceBrief:missionSourceBrief,canPrepare:auth.assurance==='supabase-auth'};
}
const missionController=createMissionController({getContext:missionContext});
function smartPreviewFeatures(proposal){
 if(!proposal)return [];
 if(proposal.requested?.objective==='angles')return proposal.geometry.corners.map(corner=>({...corner,label:`Changement de direction · ${corner.angle}°`}));
 return proposal.requested?.objective==='surfaces'?smartSurfaceTransitions(proposal):[];
}
function previewSmartProposal(id){try{const preview=trackSmart.proposal(id);trackEditor.preview={...preview,ownerId:currentUser?.user_id,draft:{...smartTrackDraft(preview.proposal,preview.commune),basemap:'satellite',dogId:canineTrackContext(preview.dogId).dog?.id||''}};render();document.querySelector('[data-smart-panel]')?.close();}catch(error){Toast(error.message);}}
function submitCurrentTrack(prepare=false){const panel=document.querySelector('[data-creator-panel]');if(panel)panel.open=true;const form=document.querySelector('[data-track-editor-form]'),button=prepare?form?.querySelector('[name="prepareCanine"]'):form?.querySelector('button[type="submit"]:not([name])');if(!button||button.disabled)throw Error('Vérifiez le nom, le chien et la géométrie dans Menu.');form.requestSubmit(button);}
function prepareSavedTrack(saved){
 const access=jumolfAccess();if(auth.assurance!=='supabase-auth'||!access.entitlement_valid||access.entitlement!=='premium')throw Error('Préparation Premium indisponible pour ce compte.');
 const next=coachingGeneratedTrackState({ownerId:currentUser.user_id,dogs:trackingDogs(),primaryDogId:profileStore.snapshot().primary_dog_id,dogId:saved.dogId||'',track:saved,currentState:coachingWizardState,replaceDraft:true});
 const ownerId=currentUser.user_id,proceed=()=>{const a=jumolfAccess();if(currentUser?.user_id!==ownerId||!a.entitlement_valid||a.entitlement!=='premium')return;try{sharedIndex?.saveTrainingDraft(next);coachingWizardState=next;trackEditorActive=false;trackEditor={...trackEditor,draft:null,routeKey:'',preview:null};history.pushState({},'','/new-session');render(true);}catch(error){Toast(error.message);}};
 if(trackEditorActive&&trackEditor.draft?.dirty)ConfirmationDialog({title:'Continuer vers Coaching ?',description:'La piste choisie est enregistrée et restera réutilisable. Le brouillon précédent comporte des modifications non enregistrées ; quitter maintenant les abandonnera.',onConfirm:proceed});else proceed();
}
function openProposalSave(prepare=false){
 const preview=trackEditor.preview,ownerId=currentUser?.user_id,access=jumolfAccess();if(!preview||preview.ownerId!==ownerId||!access.entitlement_valid||access.entitlement!=='premium')throw Error('Proposition indisponible pour ce compte.');
 document.querySelector('[data-proposal-save-dialog]')?.remove();const dialog=document.createElement('dialog');dialog.dataset.proposalSaveDialog='';dialog.className='proposal-save-dialog';
 dialog.innerHTML=`<form><h2>Enregistrer le tracé</h2><p>La proposition affichée sera conservée dans Pistes préparées. Votre brouillon précédent reste inchangé.</p><label>Nom du tracé<input name="name" maxlength="80" required value="${escapeHTML(preview.draft.name)}"></label><p role="alert" data-save-error></p><div class="coaching-actions"><button type="button" data-save-cancel>Annuler</button><button type="submit" class="button button-gold">${prepare?'Enregistrer puis préparer Coaching':'Enregistrer le tracé'}</button></div></form>`;
 dialog.querySelector('[data-save-cancel]').onclick=()=>dialog.close();dialog.addEventListener('close',()=>dialog.remove());
 dialog.querySelector('form').onsubmit=event=>{event.preventDefault();const feedback=dialog.querySelector('[data-save-error]');try{
  const current=jumolfAccess();if(currentUser?.user_id!==ownerId||trackEditor.preview!==preview||!current.entitlement_valid||current.entitlement!=='premium')throw Error('Le compte, les droits ou la proposition ont changé.');
  const context=canineTrackContext(preview.draft.dogId);let memory=null;
  if(preview.options&&preview.draft.dogId&&context.dog)memory=createTrainingMemory({ownerId,dogId:preview.draft.dogId,options:preview.options,proposal:preview.proposal,draft:preview.draft,mission:missionController.snapshot(),context});
  const saved=saveDisplayedProposal({library:trackLibrary,preview,ownerId,name:dialog.querySelector('[name="name"]').value,trainingMemory:memory});
  dialog.close();trackEditor.notice='Tracé enregistré dans Pistes préparées. Le brouillon précédent est conservé.';render();
  if(prepare){try{prepareSavedTrack(saved);}catch(error){Toast('Tracé enregistré. '+error.message);}return;}
  const confirmation=document.createElement('dialog');confirmation.className='proposal-save-dialog';confirmation.innerHTML=`<h2>Tracé enregistré</h2><p>${escapeHTML(saved.name)}</p><p>Votre brouillon précédent reste disponible sur la carte. Les informations pédagogiques détaillées restent sur cet appareil.</p><a class="button button-gold" href="/tracks/${encodeURIComponent('prepared:'+saved.id)}">Ouvrir la piste sauvegardée</a><a class="button button-dark" href="/profile/sync">Sauvegardes cloud existantes</a><button type="button">Continuer sur la carte</button>`;confirmation.querySelector('button').onclick=()=>confirmation.close();confirmation.querySelectorAll('a').forEach(link=>link.addEventListener('click',()=>confirmation.close()));confirmation.addEventListener('close',()=>confirmation.remove());document.body.append(confirmation);confirmation.showModal();
 }catch(error){feedback.textContent=error.message;}};
 document.body.append(dialog);dialog.showModal();dialog.querySelector('input').focus();
}
function missionAction(action,target){
 if(!missionContext())return;
 if(action==='edit'){document.querySelector('[data-mission-panel]')?.removeAttribute('open');openSmartTrackPanel();}
 else if(action==='dismiss'){trackEditor.preview=null;render();}
 else if(action==='apply'||action==='adjust'){if(trackEditor.preview)selectSmartProposal(trackEditor.preview.proposal.id);else {document.querySelector('[data-mission-panel]')?.removeAttribute('open');Toast('Ajustez les points directement sur la carte.');}}
 else if(action==='save'){if(trackEditor.preview)openProposalSave();else submitCurrentTrack(false);}
 else if(action==='coaching'){Toast('La préparation Coaching nécessite un compte autorisé.');}
 else if(['previous','next'].includes(action)){const proposals=trackSmart.view().proposals,index=proposals.findIndex(p=>p.id===trackEditor.preview?.proposal.id);if(proposals.length)previewSmartProposal(proposals[(index+(action==='next'?1:-1)+proposals.length)%proposals.length].id);}
 else if(action==='prepare'){if(trackEditor.preview)openProposalSave(true);else submitCurrentTrack(true);}
}
const trackRouting=createTrackRoutingController({service:createTrackRoutingService({getAccessToken:async()=>{const {data,error}=await accountClient.auth.getSession();return error?null:data?.session?.access_token||null;}}),getContext:()=>location.pathname==='/track-builder'&&trackEditor.draft?.coordinateSpace==='wgs84'?{id:trackEditor.routeKey,ownerId:currentUser?.user_id,draft:trackEditor.draft}:null,onResult:(id,route)=>{trackEditor={...trackEditor,draft:applyTrackRoute(trackEditor.draft,id,route)};render();},onStatus:notice=>{if(trackEditor.notice===notice)return;trackEditor={...trackEditor,notice};render();}});
const trackPlaces=[{name:'Forêt de Fontainebleau',subtitle:'Lieu fictif · démonstration',center:{x:180,y:150}},{name:'Sentier des crêtes',subtitle:'Lieu fictif · démonstration',center:{x:180,y:150}},{name:'Place du village',subtitle:'Adresse fictive · démonstration',center:{x:180,y:150}}];
function ensureTrackEditor(){
 const key=`${location.pathname}${location.search}`;
 if(trackEditor.routeKey===key&&trackEditor.draft)return;
 const params=new URLSearchParams(location.search),editId=params.get('edit'),copyId=params.get('copy');
 if(editId){const item=trackLibrary.get(editId);trackEditor={draft:createTrackDraft({track:item}),selectedPointId:null,nextPointKind:'via',results:[],notice:'',error:'',routeKey:key,copySource:null};}
 else if(copyId){const row=trackListView(trackLibrary.list(),sessionCatalog.list(),sharedIndex?.list()||[]).find(item=>item.id===copyId),source=row?.copySource;
  if(!source){trackEditor={...trackEditor,draft:createTrackDraft(),notice:'Géométrie indisponible : aucune copie créée.',routeKey:key,copySource:null};}
  else {const copySource={...source,sourceId:row.id,name:row.name};trackEditor={draft:createTrackDraft({copySource}),selectedPointId:null,nextPointKind:'via',results:[],notice:'Copie locale créée · la source reste en lecture seule.',error:'',routeKey:key,copySource};}
 }else trackEditor={draft:createTrackDraft({geographic:true}),selectedPointId:null,nextPointKind:'via',results:[],notice:'',error:'',routeKey:key,copySource:null};
 if(jumolfAccess().entitlement_valid&&jumolfAccess().entitlement==='premium'&&trackEditor.draft?.coordinateSpace==='wgs84'&&!trackEditor.draft.points?.length)trackEditor.draft=setTrackMode(trackEditor.draft,'follow');
 
 trackEditorActive=true;trackEditorHref=key;
}
function renderTrackEditor(){
 ensureTrackEditor();if(smartDogHydrationKey===trackEditor.routeKey&&defaultTrackingDog()){trackSmart.setOptions({dogId:defaultTrackingDog().id});smartDogHydrationKey='';}trackSmart.reconcile();const smart=trackSmart.view(),context=canineTrackContext(smart.dogId);
 const training=trackEditor.canine,allowed=jumolfAccess().entitlement_valid&&jumolfAccess().entitlement==='premium';
 const brief=training?.ownerId===currentUser?.user_id&&allowed?CanineBrief(buildCanineBrief(training.proposal,training.options,canineTrackContext(trackEditor.draft.dogId)),{initial:true}):'';
 const preview=trackEditor.preview,selectedContext=canineTrackContext(preview?.dogId||trackEditor.draft.dogId);missionDog=selectedContext.dog;missionSourceBrief=preview?.ownerId===currentUser?.user_id&&preview?.options&&allowed?CanineBrief(buildCanineBrief(preview.proposal,preview.options,selectedContext),{initial:true}):brief;const mission=missionContext();
 return TrackBuilderScreen({editorDraft:trackEditor.preview?.draft||trackEditor.draft,missionMarkup:mission?MissionControlPanel(missionController.snapshot(),{...mission,editorNotice:trackEditor.notice}):'',smartState:{...smart,scentCorridorVisible,scentWindDegrees,scentWind,previewing:!!trackEditor.preview,previewBasemap:trackEditor.preview?.draft.basemap,canineContext:context},canineBrief:brief,canPrepareCanine:!!brief&&auth.assurance==='supabase-auth',premiumAccess:jumolfAccess(),dogs:trackingDogs(),results:trackEditor.results,fixtures:auth.assurance==='supabase-auth'?[]:gpxFixtures,selectedPointId:trackEditor.selectedPointId,nextPointKind:trackEditor.nextPointKind,notice:trackEditor.notice,error:trackEditor.error},trackLibrary.list());
}
function communitySourceOptions(){
 if(auth.assurance==='supabase-auth'){const raw=jumolfRawSources();if(coachingHistoryOwnerId===currentUser?.user_id)for(const record of sessionCatalog.list()){const session=record.session,id='coaching:'+session?.id;if(!session?.id||session.demo||session.synthetic||!['DEBRIEF','ARCHIVED'].includes(record.searchState?.phase)||raw.sessions.some(s=>s.id===id))continue;raw.sessions.push({id,kind:'coaching',status:record.searchState.phase,title:session.title||session.code||'Session terminée',dog:session.dog?.name?{name:session.dog.name}:null});}return accountCommunitySourceOptions(raw);}
 return buildCommunitySourceOptions({sessionRecords:sessionCatalog.list(),tracks:trackLibrary.list(),dogs:dogsStore.list()});
}
function communitySourceFromLocation(){
 const params=new URLSearchParams(location.search),type=params.get('sourceType'),id=params.get('sourceId');
 if(!type&&!id)return null;
 if(type==='operational')return {type:'operational',blocked:true,reason:'Les missions OPS ne peuvent pas être partagées dans Communauté.'};
 return communitySourceOptions().find(item=>item.type===type&&item.id===id)||{type:type||'',id:id||'',blocked:true,reason:'Cette session ou cette piste n’est plus disponible.'};
}
function renderCommunity(route){
 if(route.type==='profile'&&route.id==='self'&&persistentFeed)route={...route,id:communityOwnerId};
 if(route.type==='feed'){
  const previous=document.querySelector('[data-community-route]');
  if(previous?.dataset.communityPath!=='/community'&&feedReturn?.owner!==communityOwnerId)feedWindow.reset();
 }
 const content=CommunityScreen({route,feedWindow,sessionIndex:sharedIndex,store:communityViewStore(),dogs:route.type==='contacts'?[]:dogsStore.list(),tracks:route.type==='search'?trackListView(trackLibrary.list(),sessionCatalog.list(),sharedIndex?.list()||[]):[],source:route.type==='new'?communitySourceFromLocation():null,sourceOptions:route.type==='new'?communitySourceOptions():[],query:new URLSearchParams(location.search).get('q')||'',shareMode:new URLSearchParams(location.search).get('share')||'post'});
 if(route.type!=='profile'||!opsLiveRemote||persistentCommunity||!communityStore.getContacts().some(c=>c.id===route.id))return content;
 void opsLiveRemote.loadDirectory().catch(()=>{});const binding=opsLiveBindings.get(route.id);
 return content+`<section class="card"><h2>Compte Live OPS</h2><p>Associez explicitement ce contact à son compte PISTE. Son nom seul ne donne aucun accès distant.</p><form data-ops-account-link="${escapeHTML(route.id)}"><label>Compte réel<select name="userId" required><option value="">Choisir le compte du contact</option>${opsLiveRemote.view().directory.map(p=>`<option value="${escapeHTML(p.id)}" ${binding?.userId===p.id?'selected':''}>${escapeHTML(p.display_name)} · ${escapeHTML(p.id)}</option>`).join('')}</select></label><button class="button button-dark">Associer ce compte et appliquer l’autorisation Live</button></form></section>`;
}
function profileConsentSummary(){
 if(auth.assurance==='supabase-auth')return {participationEnabled:false,eligibleSessionCount:0,excludedSessionCount:0,categories:{},opsCategories:{}};
 const consent=scientificContributionStore.snapshot();
 const eligible=scientificContributionFixtures.sessions.filter(item=>item.contributorKey===scientificContributionActor.contributorKey).map(item=>scientificContributionStore.sessionInclusionState(item.sourceKey));
 return {...consent,eligibleSessionCount:eligible.filter(state=>!['excluded_by_user','excluded_sensitive','not_eligible'].includes(state)).length,excludedSessionCount:eligible.filter(state=>['excluded_by_user','excluded_sensitive','not_eligible'].includes(state)).length};
}
function renderProfile(route){
 if(route.type==='discover')return BetaGuide({page:true});
 if(route.type==='sync')return auth.assurance==='supabase-auth'?personalCloudForUser().screen().replace('<h1>Sauvegardes cloud</h1>','<h1>Mon compte en ligne</h1>'+AccountSyncPanel(accountAuto?.view())):'<p>Connectez-vous à votre compte PISTE pour accéder aux sauvegardes privées.</p>';
 const profileCommunity=profileCommunityStore();
 const viewerId=profileCommunity?.viewerId;
 const notifications=communityStore.getNotificationStore();
 return (profileStore.persistenceWarning()?`<p role="status">${escapeHTML(profileStore.persistenceWarning())}</p>`:'')+ProfileScreen({route,lab:route.type==='home'?retinaTrial.panel():'',user:currentUser,profileStore,realMode:auth.assurance==='supabase-auth',dogs:accountDogs(),communityProfile:viewerId?profileCommunity.getProfile(viewerId):null,jumolfAccess:jumolfAccess(),jumolfState:jumolfStore.snapshot(),consent:profileConsentSummary(),scientificAccess:scientificCorpusAccessFor(currentUser),adminAccess:adminStore.accessFor(currentUser),notificationPreferences:notifications.getPreferences(communityStore.viewerId),appVersion:adminCurrentVersion()});
}
function makeCommunityController(){return createCommunityController({store:communityViewStore(),sourceOptions:communitySourceOptions,origin:location.origin,navigate:path=>{history.pushState({},'',path);render(true);},render:()=>render(),toast:Toast});}
let communityController=makeCommunityController();
function jumolfRawSources() {
  return readJumolfSources({
    assurance: auth.assurance, ownerId: currentUser?.user_id,
    localOwnerId: coachingHistoryOwnerId, tracksOwnerId: trackLibraryOwnerId,
    dogsStore, sessionCatalog, trackLibrary, operationalStore, sharedIndex, sharedOptions, opsWeather
  });
}
function accountScientificDataset(){return buildAccountScientificDataset(buildJumolfSources(jumolfRawSources(),{forScience:true}),currentUser?.user_id);}
function scienceDataset(){return auth.assurance==='supabase-auth'?accountScientificDataset():scientificDataset;}
function prepareJumolfTraining(preparation){
 if(auth.assurance!=='supabase-auth'||!currentUser?.user_id)throw Error('Un compte connecté est nécessaire.');
 coachingWizardState=coachingJumolfPreparationState({ownerId:currentUser.user_id,dogs:trackingDogs(),preparation,currentState:coachingWizardState,replaceDraft:true});
 try{sharedIndex?.saveTrainingDraft(coachingWizardState);}catch(error){Toast(error.message);}
 history.pushState({},'','/new-session');render(true);
}
function trainingMemoryFor(p){const memory=sharedIndex?.training(p?.id),dogId=sharedIndex?.dogId(p?.id);if(!memory||!localDog(dogId)||!jumolfAccess().entitlement_valid||jumolfAccess().entitlement!=='premium')return null;return trainingMemoryView(memory,p,{ownerId:currentUser?.user_id,dogId,consents:jumolfStore.snapshot().consents});}
const loboAccount=createLoboAccountController({getViewer:()=>auth.assurance==='supabase-auth'?currentUser:null,verifyUser:async()=>{const r=await accountClient.auth.getUser();if(r.error)throw r.error;return r.data?.user;},repository:ownerId=>createPersonalCloudRepository({client:accountClient,ownerId}),call:body=>accountApi.call(body),storage,indexedDB:window.indexedDB,onChange:()=>{if(document.querySelector('form[data-dog-form],form[data-profile-form],form[data-community-form="post-create"]'))return;render();},beforeReset:()=>{accountAuto?.dispose();accountAuto=null;accountAutoOwner=null;personalCloud?.controller.dispose();personalCloud=null;},afterReset:async bundle=>{
 const ownerId=currentUser.user_id;dogsStore=createDogsStore({dogs:[],ownerId,storage});trackLibrary=createTrackLibrary({ownerId,storage,includeDemo:auth.assurance!=='supabase-auth'});operationalStore=makeOpsStore(ownerId);sessionCatalog.clear();coachingDraft=newCoachingDraft();sharedIndex?.dispose();sharedIndex=createSharedSessionIndex({ownerId,storage});await sharedIndex.refresh(async()=>bundle.coachingProjections);if(currentUser?.user_id!==ownerId)throw Error('Compte modifié.');const controller=personalCloudForUser();await controller.load();if(currentUser?.user_id!==ownerId)throw Error('Compte modifié.');await controller.restore(bundle.personalRecords.map(r=>r.kind+':'+r.id));
}});
function makeJumolfController(){return createJumolfController({getAccountDemo:()=>loboAccount.snapshot(),deviceResetScreen:()=>loboAccount.screen(),store:jumolfStore,getPrimaryDogId:()=>defaultTrackingDog()?.id||'',getTrainingMemories:()=>sharedIndex?.list().map(trainingMemoryFor).filter(Boolean)||[],getViewer:()=>({id:currentUser?.user_id,name:currentUser?.name,role:currentUser?.role}),canPrepareTrainingDog:id=>!!resolveDogId(trackingDogs(),id),prepareRealTraining:auth.assurance==='supabase-auth'?prepareJumolfTraining:null,getRawSources:jumolfRawSources,demoMode:()=>auth.assurance!=='supabase-auth',getVerifiedEntitlement:auth.assurance==='supabase-auth'?()=>auth.getSession().user?.jumolf_entitlement||{entitlement:'none'}:null,redeemRealCode:auth.assurance==='supabase-auth'?async code=>{const id=auth.getSession().user?.user_id;const result=await accountApi.call({operation:'premium-code-redeem',code});if(auth.getSession().user?.user_id!==id)throw Error('Compte modifié.');await auth.initialize();if(auth.getSession().user?.user_id!==id)throw Error('Compte modifié.');currentUser=auth.getSession().user;syncJumolfVerifiedEntitlement();return result;}:null,navigate:path=>{history.pushState({},'',path);render(true);},render:()=>render(),toast:Toast});}
let jumolfController=makeJumolfController();
const scientificDataset=generateJumolfSyntheticDataset();
const scientificAnalytics=buildJumolfSyntheticAnalytics(scientificDataset.sessions);
const scientificAnomalies=detectJumolfSyntheticAnomalies(scientificDataset.sessions);
const scientificDiscoveries=buildJumolfDiscoveries(scientificDataset.sessions);
const scientificContributionFixtures=createScientificContributionFixtures();
const contributionMockUserId='contributor-03';
const contributionMockDogKey=scientificContributionFixtures.dogs.find(dog=>dog.contributorKey===scientificContributionFixtures.contributors.find(user=>user.mockUserId===contributionMockUserId)?.sourceKey)?.sourceKey;
const contributionMockSessionStates=Object.fromEntries(scientificContributionFixtures.inclusionEvents.filter(item=>scientificContributionFixtures.sessions.find(session=>session.sourceKey===item.sessionKey)?.contributorKey===scientificContributionFixtures.contributors.find(user=>user.mockUserId===contributionMockUserId)?.sourceKey).map(item=>[item.sessionKey,item.state]));
const scientificContributionStore=createScientificConsentStore({mockUserId:contributionMockUserId,initialSessionStates:contributionMockSessionStates});
const scientificContributionActor={userId:contributionMockUserId,role:'contributor',contributorKey:scientificContributionFixtures.contributors.find(user=>user.mockUserId===contributionMockUserId)?.sourceKey,displayName:'Contributeur fictif 03',dogKey:contributionMockDogKey};
const scientificContributionController=createScientificContributionController({store:scientificContributionStore,fixtures:scientificContributionFixtures,actor:scientificContributionActor,navigate:path=>{history.pushState({},'',path);render(true);},render:()=>render(),confirm:message=>window.confirm(message)});
let scientificActor=null;
let scientificController=createScientificController({actor:currentUser,storage,getOwnerId:()=>auth.getSession().user?.user_id,dataset:scienceDataset(),getDataset:scienceDataset,analytics:scientificAnalytics,anomalies:scientificAnomalies,discoveries:scientificDiscoveries,navigate:path=>{history.pushState({},'',path);render(true);},render:()=>render(),toast:Toast});
let scientificCorpusController=createScientificCorpusController({access:scientificCorpusAccessFor(currentUser),corpusService:createScientificContributionCorpusService(buildScientificContributionCorpus({fixtures:scientificContributionFixtures,consentStores:new Map([[contributionMockUserId,scientificContributionStore]])})),navigate:path=>{history.pushState({},'',path);render(true);},render:()=>render()});
function restoreSmartTrackEntry(){
 if(location.pathname!=='/track-builder'){smartEntryOpenedKey=null;return;}
 const params=new URLSearchParams(location.search);
 if(params.get('tool')==='smart'&&smartEntryOpenedKey!==trackEditor.routeKey){smartEntryOpenedKey=trackEditor.routeKey;if(params.get('canine')==='1'){const context=canineTrackContext(params.get('dog'));if(!context.dog&&loboAccount.snapshot()?.status==='loading')smartDogHydrationKey=trackEditor.routeKey;const request=jumolfController.generatorPreparation(params.get('jumolfNext'));trackSmart.setOptions({...(request&&request.dogId===context.dog?.id?request.options:{level:'initiation'}),dogId:context.dog?.id||''});if(params.has('jumolfNext')&&!request)trackEditor.notice='Proposition plus accessible : paramètres génériques à vérifier. Aucune personnalisation conservée.';render();}openSmartTrackPanel();}
}
function openSmartTrackPanel({focus=true}={}){
 const panel=document.querySelector('[data-smart-panel]'),menu=document.querySelector('[data-creator-panel]');
 if(!panel)return;
 if(menu)menu.open=false;if(!panel.open)panel.showModal();
 const start=trackEditor.draft?.points?.find(p=>p.kind==='start')||trackEditor.draft?.points?.[0];if(trackEditor.draft?.coordinateSpace==='wgs84'&&start&&Number.isFinite(Number(start.x))&&Number.isFinite(Number(start.y))){const point=[Number(start.x),Number(start.y)];const previous=trackSmart.view(),lastStart=previous.lastMapStart||previous.startPoint;if(!lastStart||lastStart.some((v,i)=>v!==point[i]))void trackSmart.detectCommune(point);}

 if(focus)panel.querySelector('[data-smart-query], [data-smart-discover]')?.focus({preventScroll:true});
}

function selectSmartProposal(id){
 try{const {proposal,commune,options,dogId}=trackSmart.proposal(id),ownerId=currentUser?.user_id,key=trackEditor.routeKey,fingerprint=smartTrackFingerprint();
  const apply=()=>{if(location.pathname!=='/track-builder'||currentUser?.user_id!==ownerId||trackEditor.routeKey!==key||smartTrackFingerprint()!==fingerprint)return;try{trackSmart.proposal(id);trackRouting.dispose();let draft=smartTrackDraft(proposal,commune);if(options){const context=canineTrackContext(dogId);const brief=buildCanineBrief(proposal,options);draft={...draft,basemap:'satellite',dogId:context.dog?.id||'',notes:(draft.notes+' Objectif pédagogique : '+brief.objective+' Niveau choisi : '+brief.level+'. Fiche initiale à réévaluer après édition.').slice(0,1000)};}trackSmart.dispose({keepCriteria:!!options});editorChange(draft,{canine:options?{ownerId,proposal,options}:null,selectedPointId:null,copySource:null,nextPointKind:'via',notice:options?'Piste pédagogique ouverte · ajustez-la sur la carte. Retrouvez la fiche initiale et « Enregistrer et préparer dans Coaching » dans Menu.':'Parcours proposé · adaptez-le sur la carte puis enregistrez-le. Accès et surfaces à vérifier.'});document.querySelector('[data-smart-panel]')?.close();}catch(error){Toast(error.message);}};
  if(trackEditor.draft?.dirty)ConfirmationDialog({title:'Ouvrir cette proposition ?',description:'Elle remplacera les modifications non enregistrées du brouillon actuel. Le parcours proposé restera modifiable avant enregistrement.',onConfirm:apply});else apply();
 }catch(error){Toast(error.message);}
}
async function importEditorGpx(file){const initial=trackEditor.draft,fingerprint=d=>JSON.stringify([d?.id,d?.points,d?.name,d?.description,d?.category,d?.difficulty,d?.dogId,d?.notes,d?.activeMode]),initialKey=fingerprint(initial),ownerId=currentUser?.user_id,key=trackEditor.routeKey;try{const parsed=await readTrackGpxFile(file);const valid=()=>location.pathname==='/track-builder'&&currentUser?.user_id===ownerId&&trackEditor.routeKey===key&&fingerprint(trackEditor.draft)===initialKey;if(!valid())return;const apply=()=>{if(!valid())return;trackRouting.dispose();editorChange(createImportedGpxDraft(parsed),{canine:null,selectedPointId:null,copySource:null,nextPointKind:'via',notice:`${parsed.fileName} · ${parsed.points.length} points importés. Enregistrez pour conserver ce parcours.`});const panel=document.querySelector('[data-creator-panel]');if(panel)panel.open=false;};if(initial?.dirty)ConfirmationDialog({title:'Remplacer le brouillon ?',description:'Le GPX sera chargé sur la carte. Les modifications non enregistrées du brouillon actuel seront remplacées.',onConfirm:apply});else apply();}catch(error){if(location.pathname==='/track-builder'&&currentUser?.user_id===ownerId&&trackEditor.routeKey===key&&fingerprint(trackEditor.draft)===initialKey){trackEditor={...trackEditor,error:error.message};render();}}}
function editorChange(nextDraft,patch={}){trackEditor={...trackEditor,preview:null,...patch,draft:nextDraft,error:''};render();}
const appNavigation = createAppNavigation({
  window, document, location, history, render, confirmDialog: ConfirmationDialog,
  getEditor: () => ({dirty: trackEditorActive && trackEditor.draft?.dirty, href: trackEditorHref}),
  deactivate: () => { trackEditorActive = false; },
  discard: () => {
    trackEditorActive = false;
    trackEditor = {...trackEditor, draft: null, routeKey: ''};
  },
  endLiveOnNavigation, onPop: () => jumolfController.handlePopState()
});
function restoreTrackLibraryForUser(){const ownerId=currentUser?.user_id||null;if(ownerId===trackLibraryOwnerId)return;if(coachingWizardState?.ownerId!==ownerId)coachingWizardState=sharedIndex?.trainingDraft()||null;trackLibraryOwnerId=ownerId;trackLibrary=createTrackLibrary({storage,ownerId,includeDemo:auth.assurance!=='supabase-auth'});trackLibraryWarningShown='';trackEditor={...trackEditor,draft:null,selectedPointId:null,routeKey:'',copySource:null};trackEditorActive=false;}
let remoteCoachingMount=null,remoteCoachingRoot=null,remoteCoachingKey='',coachingWizardState=sharedIndex?.trainingDraft()||null;
function exportPanelForRoute(route){
 if(auth.assurance!=='supabase-auth')return '';
 const domain=route.startsWith('/scientific')?'science':route.startsWith('/jumolf')?'jumolf':route==='/tracks'?'track':route==='/sessions'?'coaching':route==='/ops'?'ops':null;
 return domain||['/profile','/profile/sync'].includes(route)?DataExportsPanel({user:currentUser,domain}):'';
}
const retainArchiveRender=createArchiveRenderGuard();
document.addEventListener('ops-guard-event',event=>noteOpsLifecycle(event.detail));
function render(focus=false) {
 const lockedOpsSession=document.querySelector('[data-gps-kind="ops"] .gps-touch-lock-panel:not([hidden])')?.closest('[data-gps-live]')?.dataset.gpsSessionId;
 if(communityFrame!==null){cancelAnimationFrame(communityFrame);communityFrame=null;}
 if(!focus&&location.pathname==='/profile/account'&&profileOwnerId&&profileOwnerId===auth.getSession().user?.user_id&&document.querySelector('form[data-profile-form="account"][data-sync-dirty="true"]'))return;
 const resumeMenuWasOpen=!focus&&document.querySelector('[data-session-resume-more]')?.open===true;
 const missionPanelWasOpen=document.querySelector('[data-mission-panel]')?.open===true,missionSections=[...document.querySelectorAll('[data-mission-section]')].map(el=>[el.dataset.missionSection,el.open]),missionScroll=document.querySelector('.mission-panel-content')?.scrollTop||0;
 missionMount?.dispose();missionMount=null;missionController.reconcile();
 const exportPanel=document.querySelector('[data-data-exports]'),exportUi=exportPanel?{open:exportPanel.open,domain:exportPanel.querySelector('[name=domain]')?.value,format:exportPanel.querySelector('[name=format]')?.value}:null;
 const smartPanelWasOpen=document.querySelector('[data-smart-panel]')?.open===true;
 const smartPanelScroll=document.querySelector('[data-smart-panel] .creator-menu-sheet')?.scrollTop||0;
 const smartWasBusy=!!document.querySelector('[data-smart-panel] [data-smart-cancel]');
 const creatorPanelWasOpen=document.querySelector('[data-creator-panel]')?.open===true;
 const creatorLayersWereOpen=document.querySelector('.creator-layers')?.open===true;
 const creatorSections=[...(document.querySelectorAll?.('[data-creator-section]')||[])].map(section=>[section.dataset.creatorSection,section.open]);
 document.querySelector('[data-coaching-help-dialog]')?.close();
 currentUser=auth.getSession().user;
 for(const dialog of document.querySelectorAll('dialog[data-piste-owner]'))if(dialog.dataset.pisteOwner!==currentUser?.user_id||dialog.dataset.pisteRoute!==location.pathname+location.search){dialog.close();dialog.remove();}
 if(currentUser&&auth.assurance!=='supabase-auth'&&!adminStore.accountIsActive(currentUser.user_id)){(void refreshPushDevice({ownerId:null}),void reconcileWebPushOwner('__signed-out__'),auth.signOut());currentUser=null;history.replaceState({},'','/auth');return render(focus);}
 const entry = resolveEntry(location, history, () => auth.getSession());
 if (!entry) return render(focus);
 const {route, scientificEntry} = entry;
 if(!route.startsWith('/live/coaching/')&&friendLive?.view().selected)friendLive.close();
 currentUser=auth.getSession().user;syncIdentities(accountClient,auth.assurance==='supabase-auth'?currentUser?.user_id:null);reconcileCommunityFriendships(route);syncJumolfVerifiedEntitlement();reconcileSharedIdentity();reconcileCoachingInvitations();restoreProfileForUser();refreshSharedCatalog();
 restoreTrackLibraryForUser();
 restoreOperationalGpsForUser();
 showOpsSaveNotice();
 reconcileAccountAutoSync();
 void communityAutoPublication?.sync(jumolfRawSources());
 reconcileOpsLive();reconcileOpsLiveRoute(route);reconcileFriendLive();void tickOpsLive();updateLiveBadge();
 const operationalRoute=resolveOperationalRoute(route);
 const operationalMission=operationalRoute?.missionId?(operationalStore.get(operationalRoute.missionId)||pisteCloudMission(operationalRoute.missionId)):null;
 const operationalView=operationalMission?operationalMissionView(operationalMission,{dogs:dogsStore.list()}):null;
 const consultation=resolveConsultationRoute(route);
 if(route!==scientificEntry)history.replaceState({},'',`${route}${location.search}${location.hash}`);
 currentUser=auth.getSession().user;
 if(exitRoute!==route){exitActions.invalidate();sessionGestures.reset();mapGestures.cancel();exitRoute=route;}
 if(qaInitialized&&route!=='/qa/coaching'&&normalCoachingBeforeQa){const n=normalCoachingBeforeQa;coachingDraft=n.draft;preparationState=n.preparationState;tracerState=n.tracerState;searchState=n.searchState;terrainOpen=n.terrainOpen;coachingReferenceAssignment=n.referenceAssignment;tracerUI=n.tracerUI;searchUI=n.searchUI;preparationUI=n.preparationUI;exitSavePending=n.exitSavePending;normalCoachingBeforeQa=null;qaInitialized=false;}
 restoreCoachingHistoryForUser();
 restoreCoachingPreparationForUser();
 tracerGps.reconcile();
 driverGps.reconcile();
 opsGps.reconcile();
 const scientificIdentity=JSON.stringify([currentUser?.user_id,currentUser?.name,currentUser?.permissions?.research,auth.assurance]);
 if(scientificActor!==scientificIdentity){scientificActor=scientificIdentity;scientificController=createScientificController({actor:currentUser,storage,getOwnerId:()=>auth.getSession().user?.user_id,dataset:scienceDataset(),getDataset:scienceDataset,analytics:scientificAnalytics,anomalies:scientificAnomalies,discoveries:scientificDiscoveries,navigate:path=>{history.pushState({},'',path);render(true);},render:()=>render(),toast:Toast});}
 scientificCorpusController.setContext({access:scientificCorpusAccessFor(currentUser),corpusService:createScientificContributionCorpusService(buildScientificContributionCorpus({fixtures:scientificContributionFixtures,consentStores:new Map([[contributionMockUserId,scientificContributionStore]])}))});
 coachingDraft=coaching.syncPreparation(coachingDraft,trackLibrary.list());
 invalidateCoachingReferenceAssignment();
 const dogsRoute=resolveDogsRoute(route);
 const communityRoute=resolveCommunityRoute(route);
 const profileRoute=resolveProfileRoute(route);
 const jumolfRoute=resolveJumolfRoute(route)?route:null;
 if(loboAccount.snapshot()===null&&currentUser?.admin_role==='owner_admin')void loboAccount.refresh();
 const scientificRoute=resolveScientificRoute(route)?route:null;
 const scientificContributionRoute=resolveScientificContributionRoute(route);
 const dogForTitle=dogsRoute?.dogId?localDog(dogsRoute.dogId):null;
 captureCoachingHistory();
 captureCoachingPreparation();
 const adminRoute=resolveAdminRoute(`${route}${location.search}`);
 const screenContext = {
   route, adminRoute, profileRoute, scientificRoute, scientificContributionRoute,
   jumolfRoute, communityRoute, operationalRoute, dogsRoute, consultation
 };
 const title = screenTitle(screenContext, {
   page: path => routes[path]?.[0], mission: operationalView?.title, dog: dogForTitle?.name,
   community: id => communityStore.getProfile(id)?.displayName,
   track: id => trackDetailView(trackListView(trackLibrary.list(), sessionCatalog.list(), sharedIndex?.list() || []), id)?.name,
   session: id => sessionCatalog.get(id)?.session?.title
 });
 document.title=`${title} · PISTE Community`;
 const operationalTerrain=operationalUI.terrainMissionId===operationalMission?.id&&operationalRoute?.type==='mission';
 const jumolfContent=jumolfRoute?pausedJumolf(resolveJumolfRoute(jumolfRoute).type,{
  settings:()=>consentFields(jumolfStore.snapshot().consents),
  utility:()=>jumolfController.screen(jumolfRoute+location.search)
 }):null;
 const scientificScreen=auth.assurance==='supabase-auth'&&scientificRoute?.startsWith('/scientific/corpus')?scientificController.screen('/scientific/sessions'+location.search):scientificRoute?.startsWith('/scientific/corpus')?scientificCorpusController.screen(`${scientificRoute}${location.search}`):scientificRoute?scientificController.screen(`${scientificRoute}${location.search}`):null;
 const scientificContent=scientificRoute?ScientificShell(scientificRoute,scientificScreen,currentUser,{realMode:auth.assurance==='supabase-auth',...jumolfController.navigationContext()}):null;
 if(coachingWizardState?.draft?.jumolfPreparation){const current=jumolfController.currentTrainingPreparation(coachingWizardState.draft.jumolfPreparation);if(current)coachingWizardState={...coachingWizardState,draft:{...coachingWizardState.draft,jumolfPreparation:current}};else{const {jumolfPreparation,...draft}=coachingWizardState.draft;coachingWizardState={...coachingWizardState,draft};remoteCoachingRoot?.querySelector('.jumolf-training-brief')?.remove();}}
 const remoteCoaching=auth.assurance==='supabase-auth'&&['/new-session','/coaching/session'].includes(route);
 const remoteKey=remoteCoaching?currentUser.user_id+':'+route+':'+location.search:'';
 if(remoteCoachingKey!==remoteKey){if(remoteCoachingMount&&!['/coaching/session','/new-session'].includes(route))void remoteCoachingMount.endBroadcast?.().catch(()=>Toast('Arrêt du Live Coaching en attente de reconnexion.'));remoteCoachingMount?.destroy();remoteCoachingMount=null;remoteCoachingRoot=null;remoteCoachingKey=remoteKey;}
 if(remoteCoachingRoot)remoteCoachingRoot.remove();
 const remoteMarkup='<div data-remote-premium-slot class="remote-shell remote-embedded"></div>';
 const content = screenContent({
   ...screenContext, remoteCoaching, scientificContent, jumolfContent, operationalTerrain
 }, {
   statistics: () => `<section class="statistics-page"><h1>Statistiques terrain</h1>${OutcomeStatistics(outcomeStatsRows())}</section>`,
   remote: () => remoteMarkup + (route === '/sessions' ? renderSessions() : ''),
   admin: page => adminController.screen(page),
   contribution: () => auth.assurance==='supabase-auth'?'<section class="card"><h1>Contribution scientifique</h1><p>Aucun dossier réel n’est transmis à un corpus partagé. Vos analyses personnelles restent disponibles dans Science et JUMOLF, selon vos droits et autorisations.</p><a href="/scientific">Science</a></section>':scientificContributionController.screen(route),
   profile: renderProfile,
   terrain: () => OperationalTerrainScreen(operationalView),
   operational: () => (operationalRoute.type==='replay'||operationalMission?.cloudReadOnly)?(operationalRoute.type==='mission'?opsEditAction(operationalMission):'')+OperationalReplayScreen(operationalReplayView(operationalMission),{weather:(operationalMission?.cloudReadOnly&&operationalMission.weatherSnapshot)||opsWeather.snapshot(operationalMission)}):OperationalScreen({route:operationalRoute,missions:operationalStore.list(),dogs:(operationalRoute.type==='after'?accountDogs():trackingDogs()).sort((a,b)=>Number(b.id===defaultTrackingDog()?.id)-Number(a.id===defaultTrackingDog()?.id)),view:operationalView,livePolicy:operationalMission?{...opsLivePolicy(operationalMission.id),premiumRequired:auth.assurance==='supabase-auth'&&!hasLivePremium(jumolfAccess()),broadcastEnded:opsLiveRemote?.broadcastEnded(operationalMission.id)}:{},ui:{...operationalUI,openCompletion:new URLSearchParams(location.search).get('completion')==='1',mediaPremium:hasLivePremium(jumolfAccess()),videoPublicationId:opsVideoPublicationId(operationalMission?.id),chatPublicationId:['active','paused'].includes(operationalMission?.trackingState)?opsVideoPublicationId(operationalMission?.id):null,realMode:auth.assurance==='supabase-auth',gps:opsGps.view(),weather:opsWeather.view(),allowGps:canUseOperationalGps(operationalGpsContext()),handler:{id:currentUser.user_id||'mock-current-user',name:currentUser.name}}}),
   live: renderLive, notifications: renderPisteNotifications,
   preferences: () => NotificationPreferencesScreen(communityStore.getNotificationStore(), communityStore.viewerId),
   dogs: renderDogs, community: renderCommunity,
   sessions: renderSessions, session: renderSessionDetail, debrief: renderSessionDebrief,
   replay: renderSessionReplay, tracks: renderTracks, track: renderTrackDetail,
   home: () => HomeScreen(currentUser,homeActiveSessionView(sessionCatalog,mock.activeSessions,{currentSessionId:coachingDraft.session?.id,...sharedOptions(),operationalMissions:operationalStore.list(),includeDemoRows:auth.assurance!=='supabase-auth'}),jumolfAccess(),adminStore.accessFor(currentUser).allowed,coachingInvitationCards()+liveNotices(),betaWelcome.visible()?BetaGuide({ownerId:currentUser.user_id}):''),
   newSession: () => CoachingScreen(coachingDraftWithContacts(coachingDraft,communityStore),'',trackLibrary.list(),authorizedCoachingContacts(communityStore),coachingDraft.session?communityLiveStore.getSessionPolicy('coaching',coachingDraft.session.id):{},coachingReferenceAssignmentView(),coachingReferenceDelegationView()),
   preparation: renderPreparation, qa: renderCoachingQa, editor: renderTrackEditor,
   placeholder: () => PlaceholderScreen(route, currentUser, jumolfAccess())
 });
 const shellMarkup=route.startsWith('/auth') ? AuthScreen(route,{notice:authNotice}) : AppShell((premiumWelcome.visible({ownerId:currentUser?.user_id,access:jumolfAccess(),verified:auth.assurance==='supabase-auth',route})?PremiumRecap({welcome:true,ownerId:currentUser.user_id}):'')+placeOutcomePanel(content,outcomeRoutePanel(route))+exportPanelForRoute(route),route,currentUser.name,currentUser.initials || currentUser.name.slice(0,1),themeForRoute(route),notificationUnreadCount(),{realMode:auth.assurance==='supabase-auth'});
 const archiveRoot=document.querySelector('.tracks-page'),archiveIdentity={route:route+location.search,ownerId:currentUser?.user_id,html:shellMarkup,force:focus};
 if(retainArchiveRender({...archiveIdentity,root:archiveRoot})){
  window.__PISTE_PROTOTYPE__=debugSnapshot(route);updateNotificationBadge();appNavigation.syncHeight();updateAccountSyncUi();accountAuto?.schedule();return;
 }
 const oldCommunity=document.querySelector('[data-community-route]'),sameCommunity=oldCommunity&&oldCommunity.dataset.communityPath===location.pathname&&oldCommunity.dataset.communityOwner===(communityOwnerId||'demo');
 // Preserve only disclosure state, never a permission value from the previous DOM.
 const detailRoute=/^\/community\/(post|profile)\//.test(location.pathname);
 const returning=location.pathname==='/community'&&feedReturn?.owner===communityOwnerId&&oldCommunity?.dataset.communityPath!=='/community'?feedReturn.y:0;
 if(detailRoute&&oldCommunity?.dataset.communityPath==='/community'&&oldCommunity.dataset.communityOwner===communityOwnerId){
  feedReturn={owner:communityOwnerId,y:window.scrollY};
 }else if(!detailRoute||feedReturn?.owner!==communityOwnerId)feedReturn=null;
 const openContact=sameCommunity&&oldCommunity.querySelector('.community-profile-settings[open]')?oldCommunity.dataset.profileId:null;
 const oldMaps=sameCommunity?[...oldCommunity.querySelectorAll('[data-community-map]')]:[];
 const oldForms=sameCommunity?[...oldCommunity.querySelectorAll('[data-community-form]')].map(form=>({sourceType:form.dataset.sourceType,sourceId:form.dataset.sourceId,kind:form.dataset.communityForm,postId:form.dataset.postId,form,values:[...form.elements].filter(f=>f.name).map(f=>({name:f.name,value:f.value,checked:f.checked}))})):[];
 const appRoot=document.querySelector('#app');
 syncPullPage?.();
 const touchRefresh=('ontouchstart' in window||navigator.maxTouchPoints>0)&&refreshPage(route)&&canPullPage(route);
 appRoot.toggleAttribute('data-pull-page',touchRefresh);
 appRoot.toggleAttribute('data-pull-list',pullButtons(route,touchRefresh));
 const videoOwner=auth.assurance==='supabase-auth'?currentUser?.user_id:null;
 const previousReview=captureReview(appRoot,videoOwner);
 if(!retainLiveScreen(appRoot,shellMarkup,videoOwner))appRoot.innerHTML=shellMarkup;
 mountInstalledNotice(document);
 showOpsConnectivity();
 reconcileOpsTeamChat(videoOwner);
 syncPushDeviceStatus();
 const newCommunity=document.querySelector('[data-community-route]');if(newCommunity){newCommunity.dataset.communityPath=location.pathname;newCommunity.dataset.communityOwner=communityOwnerId||'demo';if(oldMaps.length){
  const pool=new Map();
  for(const old of oldMaps){
   const key=old.dataset.communityMap;
   if(!pool.has(key))pool.set(key,[]);
   pool.get(key).push(old);
  }
  for(const next of newCommunity.querySelectorAll('[data-community-map]')){
   const old=pool.get(next.dataset.communityMap)?.shift();
   if(old)next.replaceWith(old);
  }
 }for(const row of oldForms){const next=[...newCommunity.querySelectorAll('[data-community-form]')].find(f=>f.dataset.communityForm===row.kind&&f.dataset.postId===row.postId);if(!next)continue;if(row.kind==='post-create'&&(row.sourceType!==next.dataset.sourceType||row.sourceId!==next.dataset.sourceId))communityController.dispatch('cancel-post');for(const field of next.elements){if(field.name==='shareFields'&&(row.sourceType!==next.dataset.sourceType||row.sourceId!==next.dataset.sourceId))continue;const value=row.values.find(v=>v.name===field.name&&(!['checkbox','radio'].includes(field.type)||v.value===field.value));if(value){field.value=value.value;if(['checkbox','radio'].includes(field.type))field.checked=value.checked;}}const oldDialog=row.form.querySelector('dialog[open]');if(oldDialog&&row.sourceType===next.dataset.sourceType&&row.sourceId===next.dataset.sourceId){const nextDialog=next.querySelector('dialog');oldDialog.close();nextDialog?.replaceWith(oldDialog);oldDialog.showModal();}}}const fullMap=persistentFeed?async ids=>{
  const instance=persistentFeed;
  const posts=await Promise.all(ids.map(id=>instance.store.fullPost(id)));
  if(instance!==persistentFeed||posts.some(p=>!p))return null;
  const cards=sharedCoachingCards(posts);
  const attachment=cards.length===1?cards[0].post.attachment:null;
  if(!attachment?.fields?.map||auth.getSession().user?.user_id!==communityOwnerId)return null;
  return communityOverlay(attachment,sharedIndex,communityOwnerId).map;
 }:null;
 mountCommunityMaps(document,{fullMap});
 feedWindow.mount(newCommunity?.querySelector('.community-feed'),root=>mountCommunityMaps(root,{fullMap}));
 if(openContact&&newCommunity?.dataset.profileId===openContact){
  const settings=newCommunity.querySelector('.community-profile-settings');
  if(settings)settings.open=true;
 }
 retainArchiveRender({...archiveIdentity,root:document.querySelector('.tracks-page')});
 if(location.pathname.startsWith('/admin/member/')&&adminStore.real&&adminStore.accessFor(currentUser).allowed)
  void mountCameraPanel(document,accountClient,currentUser.user_id,()=>auth.getSession().user?.user_id);
 mountArchiveMaps({document,getOwnerId:()=>auth.getSession().user?.user_id});
 void startPlaces.mount(document);
 void liveCommune(document);
 const reportArticle=document.querySelector('.dossier-report');if(reportArticle){const dossier=reportArticle.closest('[data-session-dossier]');restoreReportDraft({article:reportArticle,ownerId:currentUser?.user_id,sessionId:dossier?.dataset.sessionDossier,storage});}
 const restoredExport=document.querySelector('[data-data-exports]');if(restoredExport&&exportUi){restoredExport.open=exportUi.open;for(const name of ['domain','format']){const field=restoredExport.querySelector(`[name=${name}]`);if([...field.options].some(o=>o.value===exportUi[name]))field.value=exportUi[name];}}
 updateNotificationBadge();
 if(remoteCoaching){const slot=document.querySelector('[data-remote-premium-slot]');if(loboAccount.snapshot()?.status==='loading'&&!trackingDogs().length){slot.innerHTML='<p role="status">Chargement de votre chien autorisé…</p>';}else if(remoteCoachingRoot){slot.replaceWith(remoteCoachingRoot);remoteCoachingMount?.refreshReferences();}else {const index=sharedIndex,ownedDogs={get:id=>localDog(id)},wizardOwnerId=currentUser.user_id;remoteCoachingRoot=slot;remoteCoachingMount=mountRemoteCoaching({root:slot,client:accountClient,embedded:true,resumeStoredSession:route!=='/new-session',initialWizardState:coachingWizardState,resolveJumolfPreparation:p=>jumolfController.currentTrainingPreparation(p),getTracks:ownerId=>currentUser?.user_id===ownerId&&trackLibraryOwnerId===ownerId?trackLibrary.list():[],onWizardChange:value=>{if(currentUser?.user_id===wizardOwnerId){coachingWizardState=value;try{index?.saveTrainingDraft(value);}catch(error){Toast(error.message);}}},dogs:trackingDogs(),primaryDogId:profileStore.snapshot().primary_dog_id,entry:new URLSearchParams(location.search).has('join')?'list':'create',preferList:route!=='/coaching/session'||new URLSearchParams(location.search).has('join'),sessionId:new URLSearchParams(location.search).get('session'),openMessages:new URLSearchParams(location.search).get('messages')==='1',initialTab:new URLSearchParams(location.search).get('tab')||'summary',onProjection:(p,id)=>{p?index?.accept(p):id&&index?.forget(id);void communityAutoPublication?.sync(jumolfRawSources());},onSessions:list=>{list.forEach(p=>{index?.accept(p);});void communityAutoPublication?.sync(jumolfRawSources());},onCreated:(p,dogId,memory)=>{if(currentUser?.user_id!==wizardOwnerId)return;index?.accept(p);const dog=ownedDogs.get(dogId);if(dog){index.linkDog(p.id,dog);if(memory)try{index.linkTraining(p.id,memory);}catch(error){Toast('Session créée, mémoire pédagogique non enregistrée : '+error.message);}}const request=coachingWizardState?.draft?.jumolfPreparation;if(currentUser?.user_id===wizardOwnerId&&(!request||resolveDogId(trackingDogs(),request.dogId)===dogId))jumolfController.confirmTrainingCreated({token:request?.token,dogId:request?.dogId||dogId,sessionId:'coaching:'+p.id});},onDogLink:(id,dogId)=>{const dog=ownedDogs.get(dogId);if(!dog)throw Error('Chien indisponible.');index.linkDog(id,dog);},associationMarkup:sharedDogAssociation});}}
 mountOpsGuestDemo();
 mountScientificMap(document,{ownerId:currentUser?.user_id});
 syncCoachingVideo(document,{ownerId:auth.assurance==='supabase-auth'?currentUser?.user_id:null,getAccessToken:async()=>{
  const {data}=await accountClient.auth.getSession();
  return data?.session?.access_token||null;
 }});
 mountFieldMedia(document,auth.assurance==='supabase-auth'?currentUser?.user_id:null,liveCameraTrack,(id,type)=>{
  const context=operationalGpsContext();
  return type==='ops'&&context.mission?.id===id&&ownsOperationalGps(context)?opsGps.view().lastFix:null;
 });
 const selectedDossierTab=document.querySelector('.dossier-tabs [aria-current=page]');if(selectedDossierTab){const nav=selectedDossierTab.parentElement;nav.scrollLeft=selectedDossierTab.offsetLeft-nav.offsetLeft-(nav.clientWidth-selectedDossierTab.offsetWidth)/2;}
 trackSmart.reconcile();
 mountRexMaps();
 mountGpsMaps({livePose:ownsOperationalGps(operationalGpsContext())?operationalMission.gpsTrack:ownsDriverGps(gpsContext())?searchState.gpsSearch:ownsTracerGps(gpsContext())?tracerState.gpsPose:null,lastFix:ownsOperationalGps(operationalGpsContext())?opsGps.view().lastFix:ownsDriverGps(gpsContext())?driverGps.view().lastFix:ownsTracerGps(gpsContext())?tracerGps.view().lastFix:null});
 if(lockedOpsSession){
  const mapRoot=document.querySelector('[data-gps-kind="ops"]');
  if(mapRoot?.dataset.gpsSessionId===lockedOpsSession&&mapRoot.querySelector('.gps-touch-lock-panel')?.hidden)
   mapRoot.querySelector('[data-gps="touch-lock"]')?.click();
 }
 opsWeather.mount();
 mountReview(appRoot,videoOwner,previousReview,Toast);
 mountTrackEditorMap({
   cartoPremium:hasLivePremium(jumolfAccess()),
   onBaseChange:basemap=>{
    if(trackEditor.preview)trackEditor.preview={...trackEditor.preview,draft:{...trackEditor.preview.draft,basemap}};
    else trackEditor={...trackEditor,draft:{...trackEditor.draft,basemap}};
   },
   draft: trackEditor.preview?.draft || trackEditor.draft,
   terrainDetails: trackEditor.terrainDetails, previewReadOnly: !!trackEditor.preview,
   previewFeatures: smartPreviewFeatures(trackEditor.preview?.proposal),
   mission: !!missionContext(), selectedPointId: trackEditor.selectedPointId,
   ...mapGestures.leaflet
 });
 paintIllustrativeScentCorridor({enabled:scentCorridorVisible&&!!scentWind&&!scentWind.error,windDegrees:scentWindDegrees,windSpeed:scentWind?.speed||0});
 if(scentCorridorVisible&&!scentWindPending)void refreshScentWind();
 const mission=missionContext();if(mission)missionMount=mountMissionControl({root:document.querySelector('[data-mission-control]'),controller:missionController,context:mission,draw:paintTrackMissionMap,onAction:missionAction});
 if(consultation?.type==='track-detail'){const detail=trackDetailView(trackListView(trackLibrary.list(),sessionCatalog.list(),sharedIndex?.list()||[]),consultation.id);if(detail?.points?.length&&detail.points.every(p=>p.space==='wgs84')){mountTrackEditorMap({draft:{coordinateSpace:'wgs84',points:detail.points,basemap:document.querySelector('[data-detail-basemap]')?.dataset.detailBasemap||'standard'},previewReadOnly:true});void resolveTrackStartCommune(detail);}}
 if(resumeMenuWasOpen){const menu=document.querySelector('[data-session-resume-more]');if(menu)menu.open=true;}
 if(missionPanelWasOpen){const panel=document.querySelector('[data-mission-panel]');if(panel)panel.open=true;for(const [id,open] of missionSections){const section=document.querySelector(`[data-mission-section="${id}"]`);if(section)section.open=open;}const sheet=document.querySelector('.mission-panel-content');if(sheet)sheet.scrollTop=missionScroll;}
 trackRouting.reconcile();
 if(creatorLayersWereOpen){const layers=document.querySelector('.creator-layers');if(layers)layers.open=true;}
 if(creatorPanelWasOpen){const panel=document.querySelector('[data-creator-panel]');if(panel)panel.open=true;for(const [id,open] of creatorSections){const section=document.querySelector(`[data-creator-section="${id}"]`);if(section)section.open=open;}}
 if(smartPanelWasOpen){openSmartTrackPanel({focus:false});const sheet=document.querySelector('[data-smart-panel] .creator-menu-sheet');if(sheet)sheet.scrollTop=smartPanelScroll;if(smartWasBusy&&!trackSmart.view().busy)document.querySelector('[data-smart-panel] .smart-feedback')?.scrollIntoView({block:'start'});}
 restoreSmartTrackEntry();
 const trackWarning=trackLibrary.persistenceWarning?.();if(trackWarning&&trackWarning!==trackLibraryWarningShown){trackLibraryWarningShown=trackWarning;Toast(trackWarning);}
 monitorOpsCapacity(operationalMission);
 showCoachingHistoryWarning();
 showCoachingPreparationWarning();
 operationalChronoInterval.stop();
 gpsChronoInterval.stop();
 const gpsClock=document.querySelector('[data-gps-clock]');
 if(gpsClock&&!gpsClock.closest('[data-gps-kind="ops"]')&&(tracerState.gpsPose?.phase==='active'||searchState.gpsSearch?.phase==='active')){const update=()=>{
   const screen=gpsClock.closest('[data-gps-live]');
   if(screen&&!screen.closest('.shared-terrain'))refreshLocalGpsBanner(screen,screen.dataset.gpsKind==='search'?searchState.gpsSearch:tracerState.gpsPose);
   const n=Math.floor((searchState.gpsSearch?.phase==='active'?searchGpsActiveMs(searchState):Math.max(0,Date.now()-tracerState.gpsPose.startedAt))/1000);gpsClock.textContent=`${String(Math.floor(n/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`;};gpsChronoInterval.start(gpsClock,update);}
 coachingAgeInterval.stop();
 if(operationalRoute?.type==='mission'&&operationalMission?.trackingState==='active'){
  const chrono=document.querySelector('[data-operational-chrono]');
  if(chrono){const update=()=>{const seconds=Math.floor(operationalStore.trackingElapsedMs(operationalMission.id)/1000);chrono.textContent=operationalMission.gpsTrack?formatOperationalGpsClock(seconds*1000):`${String(Math.floor(seconds/3600)).padStart(2,'0')}:${String(Math.floor(seconds%3600/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;};operationalChronoInterval.start(chrono,update);}
 }
 const coachingAge=document.querySelector('[data-coaching-track-age]');
 if(coachingAge&&searchState.track_finished_at){
  const update=()=>{const age=trackAgeSeconds(searchState,Date.now());coachingAge.querySelector('strong').textContent=formatTrackAge(age);};
  coachingAgeInterval.start(coachingAge,update);
 }

 window.__PISTE_PROTOTYPE__=debugSnapshot(route);
 appNavigation.syncHeight();
 updateAccountSyncUi();accountAuto?.schedule();
 if(focus) { window.scrollTo(0,returning); document.querySelector('main').focus({preventScroll:true}); }
}
function renderDogs(route) {
 if(route.type==='list')return DogsListScreen(accountDogs(),{realMode:auth.assurance==='supabase-auth',primaryDogId:defaultTrackingDog()?.id,mileageTotals:auth.assurance==='supabase-auth'?dogMileageTotals(accountDogs(),jumolfRawSources()):null});
 if(route.type==='create')return DogFormScreen(null,{realMode:auth.assurance==='supabase-auth'});
 const dog=localDog(route.dogId);
 if(!dog)return DogNotFoundScreen();
 const rows=sessionListView(sessionCatalog,{demoRows:false,sharedSessions:sharedIndex?.list()||[],dogIds:sharedOptions().dogIds,operationalMissions:operationalStore.list(),dogId:dog.id});
 return route.type==='edit'?DogFormScreen(dog,{realMode:auth.assurance==='supabase-auth'}):DogProfileScreen({...dog,sessions:[...rows,...(dog.sessions||[])]},{primaryDogId:defaultTrackingDog()?.id,associations:{sessions:rows.length,tracks:trackLibrary.list().filter(t=>resolveDogId([dog],t.dogId)).length,operational:operationalStore.list().filter(m=>resolveDogId([dog],m.dogId)).length}});
}
function refreshDogPhotoPreview(form) {
 const existing=form.dataset.dogId?dogsStore.get(form.dataset.dogId):null;
 const photo=form.dataset.personalPhotoDataUrl??existing?.personalPhotoDataUrl??null;
 const dog={...(existing||{}),name:form.elements.name.value||'Nouveau chien',portrait:form.elements.portrait.value,personalPhotoDataUrl:photo};
 form.querySelector('[data-dog-photo-preview]').innerHTML=DogPhotoMarkup(dog,'dog-form-photo-preview-frame');
}
function resetCoachingQa(mode=qaMode,scenario=qaScenario){
 tracerGps.pause();driverGps.pause();
 if(!qaInitialized)normalCoachingBeforeQa=structuredClone({draft:coachingDraft,preparationState,tracerState,searchState,terrainOpen,referenceAssignment:coachingReferenceAssignment,tracerUI,searchUI,preparationUI,exitSavePending});
 cleanupCoachingExit();
 coachingReferenceAssignment=null;
 qaMode=mode;qaScenario=scenario;
 qaInitialized=true;
 const qa=createCoachingQa(qaMode,currentUser,[{id:'nox',...mock.dog}],qaScenario);
 preparationState=preparation.simulate(qa.preparation,{gps:'fresh'});
 preparationState=selectQaPerspective(preparationState,qaScenario==='external_traceur'||qaScenario==='external_driver_recorded'?'driver':'traceur');
 tracerState=qa.tracer;searchState=qa.search;terrainOpen=false;tracerUI={};searchUI={};debriefUI={tab:'summary'};preparationUI={simulatorOpen:false,feedback:''};qaUI={error:''};
}
function renderCoachingQa(){
 if(!qaInitialized)resetCoachingQa();
 const panel=CoachingQaPanel(searchState,preparationState,tracerState,{...searchUI,...qaUI,terrainOpen,tracerPhase:tracerState.phase,tracerProgress:tracerState.cursor});
 return panel+renderPreparation();
}
function renderSessions(){
 loadSessionCloudMappings();
 const dogId=new URLSearchParams(location.search).get('dog')||'';
 const dog=dogId?dogsStore.get(dogId):null;
 const query=new URLSearchParams(location.search).get('q')||'';
 const keys=inProgressKeys();
 const rows=sessionListView(sessionCatalog,{filter:'En cours',query,dogId,currentSessionId:coachingDraft.session?.id,operationalMissions:operationalStore.list(),...sharedOptions()}).filter(row=>keys.has(activityKey(row))).map(row=>({...outcomeForRow(row),removal:sessionPolicy(row.id)}));
 return SessionListScreen(rows,{activeOnly:true,query,dogId,dogName:dog?.name||'',
  invitationsMarkup:coachingInvitationCards({compact:true}),loadError:sharedIndex?.error()});
}

function outcomeContext(domain,id){
 if(!currentUser?.user_id||auth.assurance!=='supabase-auth')return null;
 if(domain==='ops'){
  const m=operationalStore.get(id)||pisteCloudMission(id);
  if(!m||m.ownerUserId!==currentUser.user_id||!['À compléter','Terminée','Archivée'].includes(m.status))return null;
  return {key:'ops:'+(m.originalId||m.id),editable:true,status:m.status,value:m.retrospective?.searchOutcome||null};
 }
 const p=sharedIndex?.get(id);
 if(p){if(!['DEBRIEF','ARCHIVED','INTERRUPTED','CANCELLED','LEFT'].includes(p.phase))return null;return {key:id,editable:['driver','coach'].includes(p.role)&&['DEBRIEF','ARCHIVED'].includes(p.phase),status:p.phase};}
 const r=sessionCatalog.get(id);
 if(coachingHistoryOwnerId!==currentUser.user_id||!r||!['DEBRIEF','ARCHIVED','INTERRUPTED','CANCELLED'].includes(r.searchState?.phase))return null;
 const canEdit=r.session?.roles?.driver===currentUser.user_id||r.session?.roles?.coach===currentUser.user_id;
 return {key:id,editable:canEdit&&['DEBRIEF','ARCHIVED'].includes(r.searchState.phase),status:r.searchState.phase};
}
function outcomePanel(domain,id){const c=outcomeContext(domain,id);return c?OutcomeEditor({id,domain,value:sharedIndex?.outcome(c.key)||c.value||null,editable:c.editable,shareLive:domain==='ops'&&opsLiveRemote?.canPublishOutcome(c.key.slice(4))}):'';}
function outcomeForRow(row){const domain=row.kind==='operational'?'ops':'coaching',c=outcomeContext(domain,row.id);return {...row,searchOutcome:c?(sharedIndex?.outcome(c.key)||c.value||null):null};}
function outcomeForDossier(v,domain,id){const c=outcomeContext(domain,id);return v?{...v,searchOutcome:c?(sharedIndex?.outcome(c.key)||c.value||null):null}:v;}
function outcomeRoutePanel(route){const op=resolveOperationalRoute(route);if(op?.missionId)return outcomePanel('ops',op.missionId);const match=route.match(/^\/sessions\/([^/]+)(?:\/(?:debrief|replay))?$/);if(match){const id=decodeURIComponent(match[1]);return outcomePanel(operationalStore.get(id)||pisteCloudMission(id)?'ops':'coaching',id);}return '';}
function outcomeStatsRows(){return pisteCatalogue().sessions.map(outcomeForRow).filter(r=>!['Brouillon','En cours','En préparation','En pause','À reprendre'].includes(r.status));}

function opsEditAction(mission) {
 if (!mission || mission.ownerUserId !== currentUser?.user_id || mission.status === 'Archivée') return '';
 const label=mission.cloudReadOnly || mission.status==='Terminée' ? 'Rouvrir la fiche OPS' : 'Modifier la mission OPS';
 const id=escapeHTML(mission.id);
 const mayArchive=mission.trackingState==='stopped'&&['À compléter','Terminée'].includes(mission.status);
 const archiveLabel=mission.status==='Terminée'?'Archiver la mission':'Terminer et archiver la mission';
 return `<button type="button" class="button button-gold" data-ops-edit-saved="${id}">${label}</button>`+
  (mayArchive?`<button type="button" class="button button-dark" data-ops-archive-saved="${id}">${archiveLabel}</button>`:'');
}

async function openSavedOpsMission(id,{archive=false,completion=false}={}) {
 const ownerId=currentUser?.user_id;
 let mission=operationalStore.get(id);
 if (!mission) {
  await accountAuto?.cycle({forcePull:true});
  mission=operationalStore.get(id);
 }
 if (!mission || mission.ownerUserId!==ownerId || currentUser?.user_id!==ownerId) throw Error('Sauvegarde OPS indisponible sur cet appareil.');
 if (mission.cloudReadOnly) {
  const journal=createPersistenceJournal({ownerId});
  try {
   const record=await journal.lookup({kind:'ops',localId:id});
   if (!record || record.id!==mission.cloudId || record.revision!==mission.cloudRevision || record.deletedAt) {
    throw Error('Actualisez la sauvegarde OPS avant de rouvrir cette mission.');
   }
  } finally { journal.dispose(); }
 }
 if (currentUser?.user_id!==ownerId || operationalStore.get(id)?.cloudRevision!==mission.cloudRevision) throw Error('La mission OPS a changé.');
 if (archive && (mission.trackingState!=='stopped'||!['À compléter','Terminée'].includes(mission.status))) {
  throw Error('Arrêtez le suivi GPS avant d’archiver la mission.');
 }
 if (archive) {
  operationalStore.archiveSavedMission(id);
  accountAuto?.schedule({changed:true});
  history.replaceState({},'','/sessions/'+encodeURIComponent(id));
  render(true);
  Toast(operationalStore.persistenceWarning()||'Mission archivée.');
  return;
 }
 operationalStore.reopenSavedMission(id);
 operationalUI={...operationalUI,showDetails:true,terrainMissionId:null};
 history.pushState({},'','/operational/missions/'+encodeURIComponent(id)+(completion?'?completion=1':''));
 render(true);
}

function renderSessionDetail(id){
 const params=new URLSearchParams(location.search),tab=params.get('tab')||'summary',from=params.get('from'),back=from&&/^\/(?:tracks|jumolf\/progress)(?:\?|$)/.test(from)?from:'/tracks';
 const p=sharedIndex?.get(id);
 if(p)return SessionRemovalMenu(sessionPolicy(id))+SessionDossierScreen(outcomeForDossier(sharedSessionDossier(p,{training:trainingMemoryFor(p)}),'coaching',id),{tab,back,error:'Cette session reste active : utilisez son cockpit depuis Mes pistes.',media:['driver','traceur'].includes(p.role)?{id,type:'coaching'}:null});
 const operational=operationalStore.get(id)||pisteCloudMission(id);
 if(operational){const menu=SessionRemovalMenu(sessionPolicy(id));const v=operationalSessionDossier(operational,{weather:(operational.cloudReadOnly&&operational.weatherSnapshot)||opsWeather.snapshot(operational)});return menu+opsEditAction(operational)+(v?SessionDossierScreen(outcomeForDossier(v,operationalStore.get(id)||pisteCloudMission(id)?'ops':'coaching',id),{tab,back,media:{id:operational.originalId||id,type:'ops'}}):OperationalSessionDetailScreen(operational,{weather:(operational.cloudReadOnly&&operational.weatherSnapshot)||opsWeather.snapshot(operational)}));}
 const record=sessionCatalog.get(id);
 if(record){const v=localSessionDossier(record);return SessionRemovalMenu(sessionPolicy(id))+(v?SessionDossierScreen(outcomeForDossier(v,operationalStore.get(id)||pisteCloudMission(id)?'ops':'coaching',id),{tab,back,media:{id,type:'coaching'}}):SessionDetailScreen(sessionDetailView(record,{currentSessionId:coachingDraft.session?.id})));}
 const row=auth.assurance!=='supabase-auth'?sessionListView(sessionCatalog,{}).find(item=>item.id===id&&item.kind==='summary-demo'):null;
 if(row)return SessionDetailScreen({...row,dog:{name:row.dogName},participants:[],creatorRole:'Aucune donnée disponible',readOnly:true,report:null,observations:[]});
 return SessionDossierScreen(null,{back,error:sharedIndex?.error()||'Session inaccessible ou catalogue en cours de chargement. Actualisez pour vérifier vos accès.'});
}
function renderSessionDebrief(id){
 const record=sessionCatalog.get(id);
 if(isExitClosure(record?.searchState?.phase))return CoachingClosureScreen(coachingClosureView(record));
 if(!record||!['DEBRIEF','ARCHIVED'].includes(record.searchState?.phase))return SessionDetailScreen(null);
 return DebriefScreen(record.searchState,record.preparationState,record.tracerState,{...debriefUI,tab:new URLSearchParams(location.search).get('tab')||debriefUI.tab},{readOnly:true,mediaId:id});
}
function renderSessionReplay(id){const record=sessionCatalog.get(id);if(record?.tracerState?.gpsPose||record?.searchState?.gpsSearch){if(isExitClosure(record.searchState.phase))return CoachingClosureScreen(coachingClosureView(record));if(!['DEBRIEF','ARCHIVED'].includes(record.searchState.phase))return SessionDetailScreen(null);return DebriefScreen(record.searchState,record.preparationState,record.tracerState,{tab:'map'},{readOnly:true});}const operational=operationalStore.get(id)||pisteCloudMission(id);if(operational)return OperationalReplayScreen(operationalReplayView(operational),{weather:(operational.cloudReadOnly&&operational.weatherSnapshot)||opsWeather.snapshot(operational)});return SessionReplayScreen(sessionReplayView(sessionCatalog.get(id)));}
function pisteCloudMission(id){const r=pisteCloudRecords.find(r=>r.kind==='ops'&&'cloud-'+r.id===id);return r?{...r.payload,originalId:r.payload.originalId||r.payload.id,id,kind:'operational',cloudOnly:true,cloudReadOnly:true,cloudId:r.id,cloudRevision:r.revision,ownerUserId:currentUser?.user_id}:null;}
function pisteTrackItem(id){const local=trackLibrary.list().find(t=>t.id===id);if(local){const cloud=pisteCloudRecords.find(r=>r.kind==='track'&&'track-cloud-'+r.id===id);return cloud?{...local,cloudId:cloud.id,cloudRevision:cloud.revision}:local;}const r=pisteCloudRecords.find(r=>r.kind==='track'&&'track-cloud-'+r.id===id);return r?{...r.payload,id,ownerId:'self',cloudOnly:true,cloudId:r.id,cloudRevision:r.revision,createdAt:r.payload.createdAt||null}:null;}
function pisteCatalogue(){
 const owner=currentUser?.user_id;if(pisteOwner!==owner){pisteOwner=owner;pisteMode=false;pisteResults=[];pisteFailed=[];if(pisteHiddenOwner!==owner){pisteHidden=new Set();pisteCanonical.clear();pisteCloudRecords=[];pisteHiddenOwner=owner;}pisteSelection.reconcile(owner,[]);}
 const p=new URLSearchParams(location.search),category=['operational','training','prepared'].includes(p.get('category'))?p.get('category'):'all';
 const options=normalizePisteOptions({category,status:p.get('status')||'Toutes',source:category==='all'?(p.get('source')||'all'):'all',query:p.get('q')||'',dogId:p.get('dogId')||'',sort:p.get('sort')||'newest',returnHref:location.pathname+location.search});
 const dogs=accountDogs(),items=trackLibrary.list().filter(t=>auth.assurance!=='supabase-auth'||t.ownerId==='self').map(t=>({...preparedTrackForConsultation(t,{ownerId:owner,consents:jumolfStore.snapshot().consents}),dogName:dogs.find(d=>d.id===t.dogId)?.name||''}));
 const extraTracks=pisteCloudRecords.filter(r=>r.kind==='track'&&!items.some(t=>t.id==='track-cloud-'+r.id||t.cloudId===r.id||pisteCanonical.get('local-track:'+t.id)?.id===r.id)).map(r=>pisteTrackItem('track-cloud-'+r.id));items.push(...extraTracks);
 const decorate=r=>{const localKey=r.libraryId?'local-track:'+r.libraryId:r.kind==='operational'?'local-ops:'+r.id:'local-coaching:'+r.id,m=pisteCanonical.get(localKey);return {...r,selectionKey:m?m.kind+':'+m.id:r.libraryId?(pisteTrackItem(r.libraryId)?.cloudId?'track:'+pisteTrackItem(r.libraryId).cloudId:'local-track:'+r.libraryId):r.source==='shared'?'coaching:'+r.id:r.kind==='operational'?((operationalStore.get(r.id)||pisteCloudMission(r.id))?.cloudId?'ops:'+(operationalStore.get(r.id)||pisteCloudMission(r.id)).cloudId:'local-ops:'+r.id):'local-coaching:'+r.id};};
 const visible=r=>!pisteHidden.has(r.selectionKey);
 const unique=rows=>[...new Map(rows.map(r=>[r.selectionKey,r])).values()];
 const tracks=unique(trackListView(items,sessionCatalog.list(),sharedIndex?.list()||[]).map(decorate).filter(visible));
 const running=inProgressKeys();
 const sessions=classifyPisteSessions(unique(sessionListView(sessionCatalog,{currentSessionId:coachingDraft.session?.id,...sharedOptions(),operationalMissions:[...operationalStore.list(),...pisteCloudRecords.filter(r=>r.kind==='ops'&&!operationalStore.list().some(m=>m.cloudId===r.id||m.id===r.payload.id||pisteCanonical.get('local-ops:'+m.id)?.id===r.id)).map(r=>pisteCloudMission('cloud-'+r.id))]}).filter(r=>location.pathname!=='/tracks'||options.status==='En cours'||!running.has(activityKey(r))).map(decorate).filter(visible)),new Set((sharedIndex?.list()||[]).filter(p=>sharedIndex.training(p.id)).map(p=>p.id)));
 const rows=pisteVisibleRows(tracks,sessions,options);
 pisteSelection.reconcile(owner+':'+category,rows);
 const present=r=>archivePresentation(r,{mission:r.kind==='operational'?(operationalStore.get(r.id)||pisteCloudMission(r.id)):undefined,projection:r.source==='shared'?sharedIndex?.get(r.id):undefined,record:r.source==='shared'?undefined:sessionCatalog.get(r.id)});
 return {tracks:tracks.map(r=>archivePresentation(r)),sessions:sessions.map(outcomeForRow).map(present),rows,options};
}
function pisteBulkUnavailable(){
 return pisteBusy || (auth.assurance==='supabase-auth' && (!currentUser?.user_id || pisteReadyOwner!==currentUser.user_id));
}
function renderTracks(){refreshSharedCatalog();const c=pisteCatalogue(),notice=sharedIndex?.error()||(auth.assurance==='supabase-auth'&&pisteReadyOwner!==currentUser?.user_id?'Chargement du catalogue complet…':'');return (notice?`<p class="archive-load" role="status">${escapeHTML(notice)}</p>`:'')+TrackListScreen(c.tracks,c.sessions,{...c.options,selectedIds:pisteSelection.ids(),selectionMode:pisteMode,busy:pisteBulkUnavailable(),results:pisteResultsMarkup()});}
function updatePisteSelectionUi(checkbox){
 const root=document.querySelector('.tracks-page');
 if(!root)return;
 for(const input of checkbox?[checkbox]:root.querySelectorAll('[data-piste-select]')){
  input.checked=pisteSelection.has(input.dataset.pisteSelect);
 }
 const count=pisteSelection.size(),label=root.querySelector('[data-piste-selection-count]');
 const confirm=root.querySelector('[data-piste-bulk="confirm"]');
 if(label)label.textContent=`${count} élément(s) sélectionné(s)`;
 if(confirm)confirm.disabled=!count||pisteBusy;
}
function pisteResultsMarkup(){
 if(!pisteResults.length)return '';
 const success=pisteResults.filter(r=>['hidden','deleted','already-deleted'].includes(r.status)).length,refused=pisteResults.filter(r=>r.status==='refused').length,failed=pisteResults.filter(r=>r.status==='failed').length;
 return `<section class="card piste-results" role="status"><h3>Résultat du nettoyage</h3><p>${success} réussi(s) · ${refused} refusé(s) · ${failed} échoué(s)</p><ul>${pisteResults.map(r=>`<li><strong>${escapeHTML(r.title||r.key)}</strong> : ${escapeHTML(({hidden:'retiré de votre historique',deleted:'supprimé définitivement','already-deleted':'déjà supprimé'})[r.status]||r.reason||r.status)}</li>`).join('')}</ul>${pisteFailed.length?'<button type="button" class="button button-dark" data-piste-bulk="force">Réessayer en suppression forcée</button><p>Une nouvelle vérification serveur des droits et de l’état reste obligatoire.</p>':''}</section>`;
}
function pisteIsActive(row){
 if(row.source==='shared')return !['DEBRIEF','ARCHIVED','CANCELLED','INTERRUPTED','LEFT'].includes(sharedIndex?.get(row.id)?.phase);
 if(row.kind==='operational'){const m=operationalStore.get(row.id)||pisteCloudMission(row.id);return !m||['active','paused'].includes(m.trackingState)||['En cours','Brouillon'].includes(m.status);}
 if(row.libraryId)return false;
 return !['DEBRIEF','ARCHIVED','CANCELLED','INTERRUPTED'].includes(sessionCatalog.get(row.id)?.searchState?.phase);
}
function recordForPisteCloudOnly(row){return row.libraryId?pisteTrackItem(row.libraryId)?.cloudOnly:pisteCloudMission(row.id)?.cloudOnly&&!operationalStore.get(row.id);}
function pisteOwn(row){return row.libraryId?pisteTrackItem(row.libraryId)?.ownerId==='self':row.source==='shared'?sharedIndex?.get(row.id)?.ownerId===currentUser?.user_id:row.kind==='operational'?(operationalStore.get(row.id)||pisteCloudMission(row.id))?.ownerUserId===currentUser?.user_id:coachingHistoryOwnerId===currentUser?.user_id;}
function confirmPisteBatch(rows,force=false){
 if(pisteBulkUnavailable()||!rows.length)return;const owner=currentUser?.user_id,owned=rows.filter(pisteOwn).length,shared=rows.length-owned;
 const d=document.createElement('dialog');d.className='piste-confirmation';
 d.innerHTML=`<h2>${force?'Suppression forcée':'Nettoyer la sélection'}</h2><p>${rows.length} élément(s) : ${owned} personnel(s), ${shared} partagé(s) appartenant à un autre utilisateur.</p><label><input type="radio" name="scope" value="hide" ${force?'':'checked'}> Retirer uniquement de mon historique personnel. Les données partagées restent intactes.</label><label><input type="radio" name="scope" value="delete" ${force?'checked':''}> Supprimer définitivement mes ${owned} élément(s) et retirer les ${shared} partagé(s) de mon historique.</label><p>Les sessions actives et les 40 séances LOBO sont protégées. Une suppression définitive efface aussi GPS, commandes, invitations et dossier associé. Une sauvegarde de récupération à accès restreint est conservée avant suppression.</p><div class="dialog-actions"><button class="button button-dark" data-cancel>Annuler</button><button class="button button-gold" data-confirm>Confirmer pour ${rows.length} élément(s)</button></div>`;
 document.body.append(d);d.querySelector('[data-cancel]').onclick=()=>d.close();d.querySelector('[data-confirm]').onclick=()=>{const action=d.querySelector('[name="scope"]:checked').value;d.close();void executePisteBatch(rows,action,owner,force);};d.addEventListener('close',()=>d.remove());d.showModal();
}
async function executePisteBatch(rows,action,owner,force){
 if(pisteBulkUnavailable())return;pisteHistoryGeneration++;pisteBusy=true;pisteResults=[];pisteFailed=[];render();
 const activeOwner=()=>{if(currentUser?.user_id!==owner||auth.getSession().user?.user_id!==owner)throw Error('Le compte a changé.');};
 try{
  const plans=[],journal=auth.assurance==='supabase-auth'?createPersistenceJournal({ownerId:owner}):null;
  try{for(const row of rows){activeOwner();
   try{
    if(pisteIsActive(row))throw Object.assign(Error('Session active : arrêtez-la avant de nettoyer son historique.'),{refused:true});
    if(isProtectedSessionId(row.id)||isProtectedSessionId(operationalStore.get(row.id)?.cloudId))throw Object.assign(Error('Les 40 séances LOBO sont protégées.'),{refused:true});
    const own=pisteOwn(row),itemAction=action==='delete'&&own?'delete':'hide',localKind=row.libraryId?'track':row.kind==='operational'?'ops':null;
    const record=row.libraryId?pisteTrackItem(row.libraryId):sessionRecord(row.id);
    let key=row.selectionKey,expectedVersion=row.source==='shared'?sharedIndex.get(row.id).version:null;
    const mapping=localKind&&journal?await journal.lookup({kind:localKind,localId:row.libraryId||row.id}):null;activeOwner();
    if(mapping?.revision>0){key=localKind+':'+mapping.id;expectedVersion=mapping.revision;}
    else if(localKind&&record?.cloudId){key=localKind+':'+record.cloudId;expectedVersion=record.cloudRevision;}
    if(journal&&itemAction==='delete'&&mapping){const pending=[...await journal.pending(),...await journal.conflicts()];activeOwner();if(pending.some(c=>c.kind===localKind&&c.id===mapping.id))throw Object.assign(Error('Synchronisation en attente : terminez-la avant de supprimer.'),{refused:true});}
    backupPisteLocal(storage,owner,row.selectionKey,record);
    plans.push({row,key,action:itemAction,expectedVersion,force});
   }catch(e){pisteResults.push({key:row.selectionKey,title:row.title||row.name,status:e.refused?'refused':'failed',reason:e.message});}
  }}finally{journal?.dispose();}
  for(let start=0;start<plans.length;start+=100){
   activeOwner();const group=plans.slice(start,start+100);
   // Local-only hide markers are also account-scoped on the server. A local delete uses the store below.
   const requests=group.filter(p=>p.action==='hide'||!p.key.startsWith('local-'));
   let results=[];
   if(requests.length&&auth.assurance==='supabase-auth'){try{results=(await pisteHistory.call({operation:'batch',items:requests.map(p=>({key:p.key,action:p.action,...(Number.isSafeInteger(p.expectedVersion)?{expectedVersion:p.expectedVersion}:{}),force}))},owner)).results;activeOwner();}catch(e){activeOwner();results=requests.map(p=>({key:p.key,status:'failed',reason:'Résultat serveur non confirmé : '+e.message}));}}
   for(const plan of group){activeOwner();const {row,key}=plan;let result=results.find(r=>r.key===key)||{key,status:requests.includes(plan)&&auth.assurance==='supabase-auth'?'failed':plan.action==='hide'?'hidden':'deleted',reason:'Aucun accusé serveur : original conservé.'};
    if(['hidden','deleted','already-deleted'].includes(result.status)){
     try{
      if(plan.action==='delete'){
       if(row.libraryId){if(!recordForPisteCloudOnly(row))trackLibrary.remove(row.libraryId);}
       else if(row.source==='shared')sharedIndex.forget(row.id);
       else if(row.kind==='operational'&&!recordForPisteCloudOnly(row)){const r=operationalStore.remove(row.id,{ownerId:owner,currentSessionId:coachingDraft.session?.id});if(!r.ok)throw Error(removalError(r.reason));}
       else if(row.kind!=='operational'){const r=coachingHistoryStorage.remove(owner,row.id,{currentSessionId:coachingDraft.session?.id});if(!r.ok)throw Error(removalError(r.reason));const removed=sessionCatalog.remove(row.id,{ownerId:owner,localOwnerId:coachingHistoryOwnerId,currentSessionId:coachingDraft.session?.id});if(!removed.ok)throw Error(removed.reason);}
      }
      pisteHidden.add(row.selectionKey);pisteHidden.add(key);if(plan.action==='delete')pisteCloudRecords=pisteCloudRecords.filter(r=>r.kind+':'+r.id!==key);
     }catch(e){result={key,status:'failed',reason:(!key.startsWith('local-')?'Serveur traité ; nettoyage local à réessayer : ':'')+e.message};}
    }
    pisteResults.push({...result,title:row.title||row.name});if(result.status==='failed'&&plan.action==='delete')pisteFailed.push(row);
   }
  }
 }catch(e){pisteResults.push({key:'batch',status:'failed',reason:e.message});}
 finally{if(currentUser?.user_id===owner){pisteBusy=false;pisteSelection.clear();jumolfController=makeJumolfController();render();}else pisteBusy=false;}
}

const trackStartCommuneCache=new Map();
async function resolveTrackStartCommune(detail){
 const points=detail?.points;
 const first=points?.find(point=>point.kind==='start')||points?.[0];
 if(!first||first.space!=='wgs84'||!Number.isFinite(Number(first.x))||!Number.isFinite(Number(first.y)))return;
 const el=document.querySelector('[data-track-detail] [data-track-start-commune]');
 if(!el||!el.textContent.includes('Recherche de la commune'))return;
 const key=Number(first.y).toFixed(5)+','+Number(first.x).toFixed(5);
 if(trackStartCommuneCache.has(key)){el.textContent=trackStartCommuneCache.get(key);return;}
 try{
  const url='https://data.geopf.fr/geocodage/reverse?lon='+encodeURIComponent(first.x)+'&lat='+encodeURIComponent(first.y)+'&type=street';
  const response=await fetch(url,{headers:{Accept:'application/json'}});
  if(!response.ok)throw new Error('Geocoding unavailable');
  const data=await response.json();
  const name=data?.features?.[0]?.properties?.city||data?.features?.[0]?.properties?.municipality||null;
  if(!name)throw new Error('Unknown commune');
  trackStartCommuneCache.set(key,name);
  if(el.isConnected&&el.textContent.includes('Recherche de la commune'))el.textContent=name;
 }catch{
  if(el.isConnected&&el.textContent.includes('Recherche de la commune'))el.textContent='Non disponible';
 }
}
function renderTrackDetail(id){const cloud=pisteCloudRecords.filter(r=>r.kind==='track').map(r=>pisteTrackItem('track-cloud-'+r.id)).filter(Boolean);return TrackDetailScreen(preparedTrackForConsultation(trackDetailView(trackListView([...trackLibrary.list(),...cloud.filter(t=>!trackLibrary.list().some(l=>l.id===t.id))],sessionCatalog.list(),sharedIndex?.list()||[]),id),{ownerId:currentUser?.user_id,consents:jumolfStore.snapshot().consents}));}
const friendLiveOpening=new Set();
const liveOrganizer=item=>item?.mode!=='full_blind'&&item?.ownerId?persistentCommunity?.store.getProfile(item.ownerId)?.displayName:null;
function renderLive(route){
 if(auth.assurance==='supabase-auth'&&!hasLivePremium(jumolfAccess()))return LivePremiumGate();
 const remote=opsLiveRemote?.view();
 const retryControls=remote?.retryPaused?'<section class="card"><p role="status">Synchronisation Live en pause après plusieurs échecs. Les points GPS restent conservés sur le téléphone.</p><button class="button button-gold" data-retry-ops-live>Réessayer la synchronisation</button></section>':'';
 const match=route.match(/^\/live(?:\/(coaching|ops)\/([^/]+))?$/);
 if(!match)return LiveDetailScreen(null);
 const [,type,rawId]=match;
 if(type){const id=decodeURIComponent(rawId);if(type==='coaching'&&auth.assurance==='supabase-auth'){const idView=friendLive?.view();if(friendLive&&idView?.selected!==id&&!friendLiveOpening.has(id)){friendLiveOpening.add(id);void friendLive?.open(id).finally(()=>friendLiveOpening.delete(id));}const wide=new URLSearchParams(location.search).get('ecran')!=='0';const selected=idView?.projection?.id===id?idView.projection:null;const fullscreen=wide&&selected&&!selected.ended&&selected.status!=='ended';return (fullscreen?'':`<button class="button button-dark" data-refresh-friend-live ${idView?.loading?'disabled':''}>${idView?.loading?'Actualisation…':'Actualiser le Live'}</button><p role="status">${escapeHTML(idView?.error||'Live Coaching · lecture seule')}</p>`)+LiveDetailScreen(selected?{...selected,ownerDisplayName:liveOrganizer(selected)}:null,{wide,refreshing:idView?.loading});}if(type==='ops'&&auth.assurance==='supabase-auth'){const projection=opsLiveRemote?.projection(id),pending=remote?.invitations.find(i=>i.id===id);return retryControls+LiveDetailScreen(projection,{wide:new URLSearchParams(location.search).get('ecran')==='1',teamChat:projection?OpsTeamChatSlot(projection.sessionId):''})+(pending?`<section class="card"><p>Invitation nominative Live OPS · accès en lecture seule.</p><button class="button button-gold" data-ops-accept-invite="${escapeHTML(id)}">Accepter l’invitation Live</button></section>`:'')+opsOwnerControls(id,projection)+`<p role="status">${escapeHTML(remote?.connection==='connected'?opsLiveRemote.projection(id)?.activity?.label||'En attente GPS · aucune position récente':'Suivi indisponible ou déconnecté · aucune position récente garantie.')}</p>`;}const projection=resolveCommunityLiveProjection({type,id,viewerId:communityStore.viewerId,liveStore:communityLiveStore,coaching:{session:coachingDraft.session,searchState,preparationState,tracerState},mission:operationalStore.get(id)});return LiveDetailScreen(projection);}
 const ownSessions=[];
 if(coachingDraft.session?.id&&['LAYING','SEARCH_RUNNING'].includes(searchState.phase)&&communityLiveStore.getSessionPolicy('coaching',coachingDraft.session.id).share_live)ownSessions.push({sessionId:coachingDraft.session.id,sessionType:'coaching',title:coachingDraft.dogs.find(dog=>dog.id===coachingDraft.dogId)?.name||'Coaching en cours',ownerDisplayName:communityStore.getProfile(communityStore.viewerId)?.displayName||currentUser.name,state:searchState.phase});
 for(const mission of operationalStore.list())if(mission.status==='En cours'&&opsLivePolicy(mission.id).share_live)ownSessions.push({sessionId:mission.id,sessionType:'ops',title:mission.dog?.name||'Pistage en cours',ownerDisplayName:communityStore.getProfile(communityStore.viewerId)?.displayName||currentUser.name,state:mission.trackingState==='paused'?'Pause':'En cours'});
 const row=item=>({sessionId:item.id,ownerId:item.ownerId||opsLiveRemote.projection(item.id)?.ownerId,sessionType:'ops',title:opsLiveRemote.projection(item.id)?.dogName||'Pistage partagé',state:opsLiveRemote.projection(item.id)?.state,activity:opsLiveRemote.projection(item.id)?.activity,ownerDisplayName:opsLiveRemote.projection(item.id)?.handlerName});
 for(const item of remote?.sessions||[])if(item.ownerId===opsLiveRemoteOwner&&!ownSessions.some(s=>opsLiveRemote.publicationId(s.sessionId)===item.id))ownSessions.push(row(item));
 for(const item of friendLive?.view().sessions||[])if(item.isOwner||item.ownerId===currentUser?.user_id)ownSessions.push({sessionId:item.id,ownerId:item.ownerId,sessionType:'coaching',title:item.title,state:item.phase,activity:item.activity,mode:item.mode});
 const contacts=[...(remote?.sessions||[]).filter(item=>!opsLiveRemote.isOwn(item.id)&&opsLiveRemote.projection(item.id)?.ended!==true).map(row),...(friendLive?.view().sessions||[]).filter(item=>!item.isOwner&&item.ownerId!==currentUser?.user_id).map(item=>({sessionId:item.id,sessionType:'coaching',title:item.title,state:item.phase,activity:item.activity,mode:item.mode,ownerDisplayName:liveOrganizer(item),canHide:item.canHide}))];
 return retryControls+LiveScreen({ownSessions,contactSessions:contacts,refreshing:friendLive?.view().loading,error:friendLive?.view().error,invitations:(remote?.invitations||[]).filter(i=>!opsLiveRemote.isOwn(i.id)).map(i=>({sessionId:i.id,sessionType:'ops',title:'Invitation Live OPS',state:'À accepter'}))});
}
function opsOwnerControls(id,projection){
 if(!projection||projection.ownerId!==opsLiveRemoteOwner||projection.state==='Fin de piste')return '';
 const bound=opsLiveBindings.list().filter(b=>communityStore.getContacts().some(c=>c.id===b.alias));
 return `<details class="card"><summary>Observateurs Live OPS</summary>${bound.length?`<form data-ops-invite="${escapeHTML(projection.sessionId)}"><label>Inviter un contact à cette mission<select name="userId">${bound.map(b=>`<option value="${escapeHTML(b.userId)}">${escapeHTML(communityStore.getProfile(b.alias)?.displayName||b.alias)}</option>`).join('')}</select></label><button class="button button-dark">Inviter</button></form>${bound.map(b=>`<p>${escapeHTML(communityStore.getProfile(b.alias)?.displayName||b.alias)} <button class="button button-dark" data-ops-revoke="${escapeHTML(projection.sessionId)}" data-user-id="${escapeHTML(b.userId)}">Retirer l’accès à cette mission</button></p>`).join('')}`:'<p>Associez vos contacts à leur compte réel depuis leurs profils Communauté.</p>'}</details>`;
}
function renderPreparation(){
 const content=renderPreparationContent();
 if(!preparationState)return content;
 return content.replace('</header>',exitActions.menu()+'</header>');
}
function renderPreparationContent(){
 if(!preparationState)return `<section class="coaching-flow prep-flow" data-coaching-no-current-session>${EmptyState('Aucune session en cours','La session courante n’est plus en mémoire. Vos sessions terminées et archivées sauvegardées sur cet appareil restent accessibles dans Sessions.','route')}<a class="button button-gold" href="/sessions">Voir mes sessions</a></section>`;
 const v=preparationState?preparation.preparationView(preparationState):null;
 if(preparationState)searchState=syncSession(searchState,preparationState,tracerState);
 if(coachingDraft.session?.id&&['LAYING','SEARCH_RUNNING'].includes(searchState.phase)&&!notifiedCoachingStarts.has(coachingDraft.session.id)){
  notifiedCoachingStarts.add(coachingDraft.session.id);
  communityLiveStore.notifySessionStarted('coaching',coachingDraft.session.id,{dogName:coachingDraft.dogs.find(dog=>dog.id===coachingDraft.dogId)?.name||null});
 }
 if(isExitClosure(searchState.phase))return CoachingClosureScreen(coachingClosureView(exitSnapshot()))+(exitSavePending?'<section class="card"><p role="status">Sauvegarde locale non achevée. Les données restent en mémoire.</p><button class="button button-gold" data-session-exit="retry">Réessayer la sauvegarde</button></section>':'');
 if(!canParticipate(preparationState,preparationState.viewerId))return '<section class="coaching-flow"><header><h1>Participation arrêtée</h1><p>Votre contribution est conservée. Aucun suivi ni commande terrain ne reste actif pour vous.</p></header></section>'+ObserverScreen(searchState,preparationState,tracerState);
 if(['DEBRIEF','ARCHIVED'].includes(searchState.phase))return DebriefScreen(searchState,preparationState,tracerState,debriefUI);
 if(v?.role==='coach')return CoachScreen(searchState,preparationState,tracerState,preparationUI);
 if(v?.role==='observer')return ObserverScreen(searchState,preparationState,tracerState);
 if(v?.role==='driver'&&!searchUI.showPreparation&&!(terrainOpen&&preparationState.productScenario==='external_driver_recorded')&&(preparationState.productScenario!=='external_driver_recorded'||searchState.phase!=='PREPARATION')){const screen=SearchScreen(searchState,preparationState,{...searchUI,gps:driverGps.view(),allowGps:canUseDriverGps(gpsContext()),pose:searchState.gpsSearch?visibleGpsPoseForDriver(preparationState,tracerState):null,messages:tracer.sessionMessages(tracerState,preparationState).messages,unreadCount:tracer.sessionMessages(tracerState,preparationState).unread});return searchState.phase==='SEARCH_RUNNING'||searchUI.locked?screen:screen.replace('</header>','</header>'+SessionNotice(searchState,preparationState,tracerState));}
 if(terrainOpen&&((v?.role==='traceur'&&preparationState.traceurKind==='internal')||(v?.role==='driver'&&preparationState.productScenario==='external_driver_recorded')))return TracerScreen(tracerState,preparationState,{...tracerUI,allowGps:canUseTracerGps(gpsContext()),gps:tracerGps.view()}).replace('<section class="tracer-hud"',SessionNotice(searchState,preparationState,tracerState)+'<section class="tracer-hud"');
 return PreparationScreen(preparationState,{...preparationUI,referenceResponse:coachingReferenceResponseView(),referenceChoices:preparation.sessionReferenceChoices(preparationState,preparationState.session.traceType==='gpx'?gpxReferenceChoices(trackLibrary.list()):trackLibrary.list(),{knownPeople:qaInitialized?[]:coachingDraft.knownPeople||[]}),referenceResponseTest:!qaInitialized&&coachingReferenceAssignment?.state.sessionId===preparationState.session.id&&v?.role==='traceur'&&preparationState.viewerId===coachingDraft.session?.roles.traceur&&preparationState.scenario==='session'})+(v?.role==='driver'&&searchUI.showPreparation?'<button class="button button-dark" data-search="return">Ouvrir le cockpit Conducteur (DEV)</button>':'');
}
function filterSessions() {
 const query=(document.querySelector('[data-session-query]')?.value || '').toLocaleLowerCase('fr');
 const dogId=new URLSearchParams(location.search).get('dog')||'';
 const keys=inProgressKeys();
 const rows=sessionListView(sessionCatalog,{filter:'En cours',query,dogId,currentSessionId:coachingDraft.session?.id,operationalMissions:operationalStore.list(),...sharedOptions()}).filter(row=>keys.has(activityKey(row))).map(row=>({...outcomeForRow(row),removal:sessionPolicy(row.id)}));
 document.querySelector('#session-resume').innerHTML=SessionListResume(rows);
 document.querySelector('#session-results').innerHTML=SessionListResults(rows,{historyOnly:true,activeOnly:true,filtered:!!(query||dogId)});
}
let lastProducerOpsRoute=null;
function reconcileOpsLiveRoute(route){const next=resolveOperationalRoute(route),owner=auth.getSession().user?.user_id,id=next?.type==='mission'?next.missionId:null;if(lastProducerOpsRoute&&lastProducerOpsRoute.owner===owner&&lastProducerOpsRoute.id!==id)void opsLiveRemote?.endBroadcast(lastProducerOpsRoute.id).then(()=>opsLiveRemote?.refresh()).catch(()=>Toast('Arrêt du Live en attente de reconnexion.'));lastProducerOpsRoute=id?{owner,id}:null;}
function endLiveOnNavigation(destination){
 const next=new URL(destination,location.origin),current=resolveOperationalRoute(location.pathname),target=resolveOperationalRoute(next.pathname);
 if(current?.type==='mission'&&!(target?.type==='mission'&&target.missionId===current.missionId)){const mission=operationalStore.get(current.missionId);if(mission?.ownerUserId===currentUser?.user_id)void opsLiveRemote?.endBroadcast(mission.id).then(()=>opsLiveRemote?.refresh()).catch(()=>Toast('Arrêt du Live en attente de reconnexion.'));}
}
function pushOptions(ownerId){
 return {ownerId,getOwnerId:()=>auth.getSession().user?.user_id,call:body=>accountApi.callForOwner(ownerId,body)};
}
function syncPushAccount(id,force=false){
 const options=pushOptions(id);
 const pending=refreshPushDevice(options,force);
 if(!id)return;
 Promise.resolve(pending).then(()=>{
  if(options.getOwnerId()!==id)return;
  void syncPushDeviceStatus();
  if(location.pathname==='/')offerPush(options,syncPushDeviceStatus);
 });
}
window.addEventListener('online',()=>{if(auth.assurance==='supabase-auth')syncPushAccount(auth.getSession().user?.user_id,true)});
window.addEventListener('pageshow',event=>{if(event.persisted&&auth.assurance==='supabase-auth')syncPushAccount(auth.getSession().user?.user_id,true)});
document.addEventListener('visibilitychange',()=>{
 if(document.visibilityState!=='visible'||auth.assurance!=='supabase-auth')return;
 const id=auth.getSession().user?.user_id;
 if(!id)return;
 void hasWebPushSubscription(id).then(active=>{
  if(!active&&auth.getSession().user?.user_id===id)syncPushAccount(id,true);
 });
});
async function syncPushDeviceStatus(){
 const status=document.querySelector('[data-web-push-status]');
 if(!status)return;
 const ownerId=auth.assurance==='supabase-auth'?currentUser?.user_id:null;
 const enabled=await hasWebPushSubscription(ownerId);
 if(!status.isConnected||status.textContent||ownerId!==currentUser?.user_id)return;
 status.textContent=enabled?'Notifications activées sur cet appareil.':'Notifications inactives sur cet appareil.';
 const panel=status.parentElement;
 panel.querySelector('[data-web-push="enable"]').hidden=enabled;
 panel.querySelector('[data-web-push="disable"]').hidden=!enabled;
 panel.querySelector('[data-web-push="test"]').hidden=!enabled;
}

function handleOperationalClick(event){
 const operationalMapMode=event.target.closest('[data-operational-map-mode]');
 if(operationalMapMode){const mode=operationalMapMode.dataset.operationalMapMode;const mission=operationalStore.get(resolveOperationalRoute(location.pathname)?.missionId);if(mode==='progress'&&mission?.trackingState!=='active'){Toast('La progression est indisponible pendant la pause.');return true;}operationalUI={...operationalUI,mode:operationalUI.mode===mode?'':mode};render();return true;}
 const opsControl=event.target.closest('[data-ops]');
 if(opsControl){const action=opsControl.dataset.ops;if(action==='events')operationalUI={...operationalUI,eventsOpen:true,notice:''};else if(action==='close-events')operationalUI={...operationalUI,eventsOpen:false};else if(action==='details')operationalUI={...operationalUI,showDetails:true};else if(action==='cockpit')operationalUI={...operationalUI,showDetails:false};render();return true;}
 const savedOpsButton=event.target.closest('[data-ops-edit-saved],[data-ops-archive-saved]');
 if(savedOpsButton){
  const archiveId=savedOpsButton.dataset.opsArchiveSaved;
  savedOpsButton.disabled=true;
  void openSavedOpsMission(archiveId||savedOpsButton.dataset.opsEditSaved,{archive:!!archiveId,completion:savedOpsButton.hasAttribute('data-ops-open-completion')}).catch(error=>Toast(error.message))
    .finally(()=>{savedOpsButton.disabled=false;});
  return true;
 }
 const operationalAction=event.target.closest('[data-operational-action]');
 if(operationalAction){
  const missionId=operationalAction.closest('[data-operational-status]')?.dataset.operationalMissionId||resolveOperationalRoute(location.pathname)?.missionId;
  const action=operationalAction.dataset.operationalAction;
  const startAction=['gps-enable','gps-resume','start','resume','restart-track'].includes(action);
  const ownerId=currentUser?.user_id;
  const startScope=JSON.stringify([ownerId,missionId,new Date().toDateString()]);
  const run=()=>{
   try{
    if(startAction&&(location.pathname!==missionPath||currentUser?.user_id!==ownerId))return;
    const target=operationalStore.get(missionId),context=operationalGpsContext();
    if((target?.gpsTrack||action==='gps-enable')&&(context.route?.missionId!==missionId||context.mission?.ownerUserId!==context.user?.user_id))throw Error('Cette commande GPS ne correspond plus à votre mission.');
    if(action==='gps-enable'){tracerGps.pause();driverGps.pause();opsGps.activate();operationalUI={...operationalUI,showDetails:false};}
    else if(action==='gps-resume')opsGps.resume();
    else if(action==='start'){operationalStore.startTracking(missionId);if(operationalStore.get(missionId)?.gpsTrack){opsGps.seed();operationalUI={...operationalUI,showDetails:false};}const mission=operationalStore.get(missionId);communityLiveStore.notifySessionStarted('ops',missionId,{dogName:mission?.dog?.name||null});}
    else if(action==='pause'){operationalStore.pauseTracking(missionId);operationalUI={...operationalUI,mode:''};}
    else if(action==='resume')operationalStore.resumeTracking(missionId);
    else if(action==='restart-track'){
     if(!target?.gpsTrack||target.trackingState!=='paused')return;
     const pausedAt=target.trackingPausedAt;
     ConfirmationDialog({
      title:'Nouveau départ ici ?',
      description:'Revenez au départ ou placez-vous au nouveau point choisi. Le prochain point GPS ouvrira une autre couleur. La distance totale est conservée, hors pause.',
      cancelLabel:'Rester en pause',confirmLabel:'Démarrer D'+((target.gpsTrack.departures?.length||0)+2),
      onConfirm:()=>{
       if(location.pathname!==missionPath||currentUser?.user_id!==ownerId||operationalStore.get(missionId)?.trackingPausedAt!==pausedAt)return;
       try{operationalStore.newDeparture(missionId);render();}catch(error){Toast(error.message);}
      }
     });
     return;
    }
    else if(action==='stop'){operationalStore.stopTracking(missionId);void opsLiveRemote?.endBroadcast(missionId,{completedMission:operationalStore.get(missionId)}).then(()=>opsLiveRemote?.refresh()).catch(()=>Toast('Fin du Live en attente de reconnexion.'));opsGps.reconcile();operationalUI={...operationalUI,mode:'',terrainMissionId:null};}
    else if(action==='lock-screen'){noteOpsLifecycle('screen_locked');operationalUI={...operationalUI,terrainMissionId:missionId};}
    else if(action==='complete' && auth.assurance==='supabase-auth'){
     operationalStore.complete(missionId,{archiveNow:true});
     accountAuto?.schedule({changed:true});
     history.replaceState({},'','/sessions/'+encodeURIComponent(missionId));
     render(true);
     Toast('Mission terminée et archivée.');
     return;
    }
    else if(action==='complete')operationalStore.complete(missionId);
    else if(action==='archive')operationalStore.archive(missionId);
    if(action==='start')approvedOpsDraftStart=null;
    render();
   }catch(error){Toast(error.message);}
  };
  const missionPath=location.pathname;
  const oldDraft=startAction&&previousOperationalDraft(operationalStore.get(missionId));
  const recentConsent=oldDraft?.resume&&approvedOpsDraftStart?.scope===startScope&&
   approvedOpsDraftStart.last===oldDraft.last&&approvedOpsDraftStart.until>Date.now()&&approvedOpsDraftStart.action!==action;
  if(recentConsent)approvedOpsDraftStart=null;
  if(oldDraft&&!recentConsent&&(oldDraft.resume||approvedOpsDraftStart!==startScope)){
   ConfirmationDialog({
    title:oldDraft.resume?'Reprendre cette intervention ?':'Démarrer sur cette ancienne fiche ?',
    description:`${oldDraft.resume?'Dernier repère de suivi le':'Fiche du'} ${oldDraft.date} · ${oldDraft.place}`,
    cancelLabel:'Nouvelle intervention',
    confirmLabel:oldDraft.resume?'Reprendre cette intervention':'Reprendre ce brouillon',
    onCancel:()=>{
     if(location.pathname!==missionPath||currentUser?.user_id!==ownerId)return;
     approvedOpsDraftStart=null;
     history.pushState({},'','/operational/new');
     render(true);
    },
    onConfirm:()=>{
     if(location.pathname!==missionPath||currentUser?.user_id!==ownerId)return;
     if(oldDraft.resume&&previousOperationalDraft(operationalStore.get(missionId))?.last!==oldDraft.last)return;
     approvedOpsDraftStart=oldDraft.resume?{scope:startScope,last:oldDraft.last,until:Date.now()+120000,action}:startScope;
     run();
    }
   });
  }else if(action==='complete'&&operationalAction.closest('.ops-review')){
   void finishReview(operationalAction.closest('.ops-review'),operationalStore,opsWeather,saveSearchOutcome,()=>{
    if(location.pathname===missionPath&&ownerId===currentUser?.user_id)run();
   },Toast);
  }else run();
  return true;
 }
 const corridorToggle=event.target.closest('[data-operational-corridor-toggle]');
 if(corridorToggle){
  const missionId=corridorToggle.closest('[data-operational-mission-id]')?.dataset.operationalMissionId;
  try{operationalStore.setCorridorEnabled(missionId,corridorToggle.dataset.operationalCorridorToggle==='on');render();}catch(error){Toast(error.message);}
  return true;
 }

 const operationalGpx=event.target.closest('[data-operational-gpx-attach]');
 if(operationalGpx){
  const missionId=operationalGpx.closest('[data-operational-mission-id]')?.dataset.operationalMissionId;
  const fixtureId=document.querySelector('[data-operational-gpx-choice]')?.value;
  try{operationalStore.attachGpxDemo(missionId,fixtureId);render();}catch(error){Toast(error.message);}
  return true;
 }
 const operationalMap=event.target.closest('.prep-map[data-operational-map] svg[data-operational-interactive="true"]');
 if(operationalMap&&operationalUI.mode){
  const missionId=operationalMap.closest('[data-operational-map]')?.dataset.operationalMap;
  const rawPoint=svgClientPointToMap({clientX:event.clientX,clientY:event.clientY,rect:operationalMap.getBoundingClientRect()});
  if(rawPoint&&missionId){
   const point={x:Number((rawPoint.x/3.6).toFixed(2)),y:Number((rawPoint.y/3).toFixed(2))};
   try{
    if(operationalUI.mode==='progress')operationalStore.addProgressPoint(missionId,point);
    else if(operationalUI.mode==='event')operationalStore.addEvent(missionId,{type:operationalUI.eventType,note:operationalUI.note,point});
    operationalUI={...operationalUI,mode:'',note:''};
    render();
   }catch(error){Toast(error.message);}
  }
  return true;
 }
 return false;
}

function handleTrackClick(event){
 const cycle=event.target.closest('[data-editor-preview-cycle]');if(cycle&&trackEditor.preview){const proposals=trackSmart.view().proposals,index=proposals.findIndex(p=>p.id===trackEditor.preview.proposal.id);if(proposals.length)previewSmartProposal(proposals[(index+(cycle.dataset.editorPreviewCycle==='next'?1:-1)+proposals.length)%proposals.length].id);return true;}
 const smartCommune=event.target.closest('[data-smart-commune]');if(smartCommune&&location.pathname==='/track-builder'){try{trackSmart.chooseCommune(smartCommune.dataset.smartCommune);}catch(error){Toast(error.message);}return true;}
 const smartProposal=event.target.closest('[data-smart-proposal]');if(smartProposal&&location.pathname==='/track-builder'){selectSmartProposal(smartProposal.dataset.smartProposal);return true;}
 const smartPreview=event.target.closest('[data-smart-preview]');if(smartPreview&&location.pathname==='/track-builder'){previewSmartProposal(smartPreview.dataset.smartPreview);return true;}
 if(event.target.closest('[data-smart-cancel]')&&location.pathname==='/track-builder'){trackSmart.cancel();return true;}
 const detailBasemap=event.target.closest('[data-detail-basemap-choice]');if(detailBasemap){const selector=document.querySelector('[data-detail-basemap]');if(selector&&switchTrackEditorBasemap(detailBasemap.dataset.detailBasemapChoice)){selector.dataset.detailBasemap=detailBasemap.dataset.detailBasemapChoice;selector.querySelectorAll('[data-detail-basemap-choice]').forEach(button=>button.setAttribute('aria-pressed',String(button===detailBasemap)));}return true;}
 const editorAction=event.target.closest('[data-editor-action]');
 if(editorAction&&location.pathname==='/track-builder'){
  const action=editorAction.dataset.editorAction;
  if(trackEditor.preview&&!['open-smart','close-smart','close-menu','cancel','geo-center','locate','recenter','save-preview','adjust-preview','dismiss-preview'].includes(action)){Toast('Aperçu en lecture seule : choisissez Ajuster pour modifier cette proposition.');return true;}
  try{
   if(action==='save-preview')openProposalSave();
   else if(action==='adjust-preview')selectSmartProposal(trackEditor.preview.proposal.id);
   else if(action==='dismiss-preview'){trackEditor.preview=null;render();}
   else if(action==='confirm-save-track')ConfirmationDialog({title:'Avez-vous terminé votre tracé ?',description:'Souhaitez-vous enregistrer ce parcours dans Mes pistes ? Vous pourrez encore le modifier ensuite.',onConfirm:()=>{try{submitCurrentTrack();}catch(error){const panel=document.querySelector('[data-creator-panel]');if(panel)panel.open=true;Toast('Pour enregistrer, indiquez un nom et vérifiez que tous les segments sont calculés dans Menu.');document.querySelector('#track-editor-name')?.focus();}}});
   else if(action==='toggle-scent'){scentCorridorVisible=!scentCorridorVisible;if(scentCorridorVisible){scentWindKey='';scentWind=null;}render();}
   else if(action==='open-smart')openSmartTrackPanel();
   else if(action==='close-smart'){document.querySelector('[data-smart-panel]')?.close();trackSmart.cancel();document.querySelector('[data-editor-action="open-smart"]')?.focus();}
   else if(action==='import-gpx')document.querySelector('[data-editor-gpx-file]')?.click();
   else if(action==='close-menu'){const panel=document.querySelector('[data-creator-panel]');if(panel){panel.open=false;panel.querySelector('summary')?.focus();}}
   else if(action==='toggle-route'){if(trackEditor.draft.activeMode!=='follow'&&!(jumolfAccess().entitlement_valid&&jumolfAccess().entitlement==='premium')){trackEditor={...trackEditor,notice:'Le suivi de route est réservé aux membres Premium. Le tracé libre reste disponible.',error:''};render();}else editorChange(setTrackMode(trackEditor.draft,trackEditor.draft.activeMode==='follow'?'free':'follow'),{notice:''});}
   else if(action==='retry-routing')trackRouting.retry();
   else if(action==='recover-routing'){if(!confirm('Les segments sans itinéraire IGN seront reliés en ligne droite. Conserver les points et continuer ?'))return true;editorChange(recoverPendingTrackRoutes(trackEditor.draft),{notice:'Segments IGN non calculés convertis en lignes droites. Vérifiez le parcours avant enregistrement.'});}
   else if(action==='remove-last-segment')editorChange(removeLastTrackSegment(trackEditor.draft),{selectedPointId:null,nextPointKind:'via'});
   else if(action==='undo')editorChange(undoTrackEdit(trackEditor.draft),{selectedPointId:null});
   else if(action==='remove-point')editorChange(removeTrackPoint(trackEditor.draft,trackEditor.selectedPointId),{selectedPointId:null});
   else if(action==='clear')ConfirmationDialog({title:'Supprimer l’ensemble du parcours ?',description:'Tous les points et segments de cette piste seront supprimés. Cette action peut être annulée.',onConfirm:()=>{try{editorChange(clearTrackDraft(trackEditor.draft),{selectedPointId:null,nextPointKind:'via'});}catch(error){trackEditor={...trackEditor,error:error.message};render();}}});
   else if(action==='cancel'){if(trackEditor.draft.dirty)appNavigation.requestExit('/tracks');else{trackEditorActive=false;trackEditor={...trackEditor,draft:null,routeKey:''};history.pushState({},'','/tracks');render(true);}}
   else if(action==='geo-center'){const lat=document.querySelector('[data-editor-lat]').value.trim(),lon=document.querySelector('[data-editor-lon]').value.trim();if(!lat||!lon)throw Error('Renseignez latitude et longitude.');centerTrackEditorMap(Number(lat.replace(',','.')),Number(lon.replace(',','.')));}
   else if(action==='locate'){const key=trackEditor.routeKey,mapElement=document.querySelector('[data-editor-real-map]');if(!navigator.geolocation)throw Error('Localisation indisponible.');navigator.geolocation.getCurrentPosition(position=>{if(location.pathname==='/track-builder'&&trackEditor.routeKey===key&&document.querySelector('[data-editor-real-map]')===mapElement)centerTrackEditorMap(position.coords.latitude,position.coords.longitude);},()=>Toast('Localisation indisponible ou refusée. Déplacez la carte manuellement.'),{enableHighAccuracy:true,timeout:15000,maximumAge:0});}
   else if(action==='recenter'&&trackEditor.draft.coordinateSpace==='wgs84'){recenterTrackEditorMap();}
   else if(action==='recenter'){trackEditor={...trackEditor,draft:{...trackEditor.draft,center:{x:180,y:150}},notice:'Carte fictive recentrée.',error:''};render();}
   else if(action==='search'){const query=trackEditor.draft.searchQuery.trim().toLocaleLowerCase('fr');const results=trackPlaces.filter(place=>!query||`${place.name} ${place.subtitle}`.toLocaleLowerCase('fr').includes(query));trackEditor={...trackEditor,results,notice:results.length?'Résultats fictifs · aucun géocodage effectué.':'Aucun lieu fictif correspondant.',error:''};render();}
  }catch(error){trackEditor={...trackEditor,error:error.message};render();}
  return true;
 }
 const place=event.target.closest('[data-editor-place]');
 if(place){const result=trackEditor.results[Number(place.dataset.editorPlace)];if(result){trackEditor={...trackEditor,draft:{...trackEditor.draft,center:result.center,searchQuery:result.name},notice:`${result.name} · position fictive`,results:[]};render();}return true;}
 const mode=event.target.closest('[data-editor-mode]');if(mode){if(mode.dataset.editorMode==='follow'&&!(jumolfAccess().entitlement_valid&&jumolfAccess().entitlement==='premium')){trackEditor={...trackEditor,notice:'Le suivi de route n’est pas activé : abonnement Premium requis.',error:''};render();}else editorChange(setTrackMode(trackEditor.draft,mode.dataset.editorMode));return true;}
 const basemap=event.target.closest('[data-editor-basemap-choice]');if(basemap){if(trackEditor.terrainDetails===undefined&&basemap.dataset.editorBasemapChoice==='terrain')trackEditor.terrainDetails=true;if(trackEditor.preview)trackEditor.preview={...trackEditor.preview,draft:{...trackEditor.preview.draft,basemap:basemap.dataset.editorBasemapChoice}};else trackEditor={...trackEditor,draft:{...trackEditor.draft,basemap:basemap.dataset.editorBasemapChoice}};render();return true;}
 const placement=event.target.closest('[data-editor-placement]');if(placement){trackEditor={...trackEditor,nextPointKind:placement.dataset.editorPlacement};render();return true;}
 const pointSelect=event.target.closest('[data-editor-select-point]');if(pointSelect){trackEditor={...trackEditor,selectedPointId:pointSelect.dataset.editorSelectPoint};render();return true;}
 const fixture=event.target.closest('[data-editor-gpx-fixture]');if(fixture){const fixtureId=fixture.dataset.editorGpxFixture;const importFixture=()=>{try{const item=trackLibrary.importFixture(fixtureId);trackEditorActive=false;trackEditor={...trackEditor,draft:null,routeKey:''};history.pushState({},'',`/tracks/${encodeURIComponent(`prepared:${item.id}`)}`);render(true);}catch(error){trackEditor={...trackEditor,error:error.message};render();}};if(trackEditor.draft?.dirty)ConfirmationDialog({title:'Quitter sans enregistrer ?',description:'Les modifications de ce brouillon seront perdues.',onConfirm:importFixture});else importFixture();return true;}
 if(mapGestures.click(event))return true;
 const preparedAction=event.target.closest('[data-prepared-action]');
 if(preparedAction&&preparedAction.dataset.preparedAction!=='edit'){
  try{const id=preparedAction.dataset.trackId,item=trackLibrary.get(id);if(item.ownerId!=='self'||!currentUser?.user_id)throw Error('Piste indisponible pour ce compte.');
   if(preparedAction.dataset.preparedAction==='share')openPreparedTrackShare({track:item,call:body=>accountApi.call(body),ownerId:currentUser.user_id,getOwnerId:()=>auth.getSession().user?.user_id});
   else if(preparedAction.dataset.preparedAction==='duplicate'){const copy=trackLibrary.duplicatePreparedPlan(id);history.pushState({},'',`/tracks/${encodeURIComponent('prepared:'+copy.id)}`);render(true);Toast('Copie enregistrée, original conservé.');}
   else if(preparedAction.dataset.preparedAction==='coaching')prepareSavedTrack(item);
  }catch(error){Toast(error.message);}return true;
 }
 const trackDetailAction=event.target.closest('[data-track-action]');
 if(trackDetailAction){const action=trackDetailAction.dataset.trackAction,id=trackDetailAction.dataset.libraryId;
  if(action==='copy-session'){history.pushState({},'',`/track-builder?copy=${encodeURIComponent(trackDetailAction.dataset.trackSource)}`);render(true);return true;}
  if(action==='duplicate'){try{const item=trackLibrary.duplicatePrepared(id);history.pushState({},'',`/tracks/${encodeURIComponent(`prepared:${item.id}`)}`);render(true);}catch(error){Toast(error.message);}return true;}
  if(action==='delete')ConfirmationDialog({title:'Supprimer ce tracé mock ?',description:'Le tracé préparé sera retiré de la bibliothèque de cette visite.',onConfirm:()=>{trackLibrary.remove(id);history.pushState({},'','/tracks');render(true);}});
  return true;
 }
 return false;
}

function handleCoachingSessionClick(event){
 const exitControl=event.target.closest('[data-session-exit]');if(exitControl){exitActions.submit(exitControl.dataset.sessionExit);return true;}
 const qaReset=event.target.closest('[data-qa-reset]');
 if(qaReset){resetCoachingQa(qaMode,qaScenario);render(true);return true;}
 const qaScenarioButton=event.target.closest('[data-qa-scenario]');
 if(qaScenarioButton){const option=qaScenarioOptions.find(item=>item.id===qaScenarioButton.dataset.qaScenario);if(option)resetCoachingQa(option.mode,option.scenario);render(true);return true;}
 const qaCollapse=event.target.closest('[data-qa-collapse]');
 if(qaCollapse){qaUI={...qaUI,collapsed:!qaUI.collapsed,error:''};render();return true;}
 const qaRun=event.target.closest('[data-qa-run]');
 if(qaRun){const step=nextQaAction(searchState,preparationState,{...searchUI,terrainOpen,tracerPhase:tracerState.phase,tracerProgress:tracerState.cursor}),target=step&&document.querySelector(step.selector);if(target){qaUI={error:''};target.click();}else{qaUI={error:'Le contrôle métier correspondant n’est pas disponible dans cette vue.'};render();}return true;}
 const debriefTab=event.target.closest('[data-debrief-tab]');
 if(debriefTab&&/^\/sessions\/[^/]+\/debrief$/.test(location.pathname)){const url=new URL(location.href);url.searchParams.set('tab',debriefTab.dataset.debriefTab);history.pushState({},'',url.pathname+url.search);render(true);return true;}
 if(debriefTab&&preparationState){debriefUI={...debriefUI,tab:debriefTab.dataset.debriefTab};render();document.querySelector(`[data-debrief-tab="${debriefUI.tab}"]`)?.focus();return true;}
 const debriefAction=event.target.closest('[data-debrief]');
 if(debriefAction&&preparationState){coachingForms.archive(debriefAction);return true;}
 const coachMessage=event.target.closest('[data-coach-message]');
 if(coachMessage){coachingForms.clickCoach(coachMessage);return true;}
 const coachControl=event.target.closest('[data-coach-search]');
 if(coachControl&&preparationState){try{const action=coachControl.dataset.coachSearch;if(!['pause','resume'].includes(action))throw Error('Commande Coach inconnue.');searchState=advanceSessionSearch(searchState,preparationState,action);}catch(error){searchUI.notice=error.message;}render(true);return true;}
 const searchControl=event.target.closest('[data-search]');
 if(searchControl&&preparationState){
  const action=searchControl.dataset.search;
  try{
   if(action==='gps-enable'){driverGps.activate();}
   else if(action==='gps-resume'){driverGps.resume();}
   else if(action==='gps-center'){centerGpsMap();return true;}
   else if(action==='dev'){searchUI.devOpen=true;searchUI.confirmFinish=false;}
   else if(action==='close-dev')searchUI.devOpen=false;
   else if(action==='return')searchUI.showPreparation=false;
   else if(action==='preparation'){searchUI.showPreparation=true;searchUI.devOpen=false;}
   else if(action==='release'){if(searchState.phase!=='LAYING_WAIT')throw Error('Attente de pose requise.');searchState=search.simulateSearch(searchState,{phase:'SEARCH_READY'});searchUI.devOpen=false;}
   else if(action==='finish'){if(!search.isSearchActor(preparationState)||searchState.phase!=='SEARCH_RUNNING')throw Error('Fin non autorisée.');searchUI.confirmFinish=true;}
   else if(action==='record-pause'){if(!searchUI.devOpen||searchUI.locked)throw Error('Déplacement en pause réservé au simulateur DEV ouvert.');searchState=advanceSessionSearch(searchState,preparationState,'record-pause');}
   else if(action==='pause'||action==='resume'){searchState=advanceSessionSearch(searchState,preparationState,action);}
   else if(action==='lock-screen'){searchUI={...searchUI,locked:true,messagesOpen:false};}
   else if(action==='unlock'&&event.detail===0){searchUI={...searchUI,locked:false};}
   else if(action==='messages'){tracerState=tracer.readMessages(tracerState,preparationState);searchUI={...searchUI,messagesOpen:true};}
   else if(action==='reply'){coachingForms.replySearch(searchControl.dataset.text);return true;}
   else if(action==='close-messages')searchUI={...searchUI,messagesOpen:false};
   else if(action==='cancel-finish')searchUI.confirmFinish=false;
   else if(action==='confirm-finish'){if(!searchUI.confirmFinish)throw Error('Confirmation requise.');searchState=advanceSessionSearch(searchState,preparationState,'finish');searchUI.confirmFinish=false;}
   else if(action==='external-ready'){preparationState=markExternalTraceurInPlace(preparationState);searchState=syncSession(searchState,preparationState,tracerState);}
   else if(action==='start'&&canUseDriverGps(gpsContext())){driverGps.start(()=>{searchState=advanceSessionSearch(searchState,preparationState,'start');render();});}
   else if(['start','progress','debrief'].includes(action)){searchState=advanceSessionSearch(searchState,preparationState,action);if(action==='start'&&searchState.gpsSearch)driverGps.seed();}
   else if(action==='layers')searchUI.layersOpen=!searchUI.layersOpen;
   else if(action==='center'){const point=search.searchView(searchState,preparationState).markers.find(m=>m.id===preparationState.viewerId);if(point)searchUI.center={x:point.x,y:point.y};searchUI.notice=point?'Carte recentrée sur votre position mock.':'Aucune position disponible pour recentrer.';}
  }catch(error){searchUI.notice=error.message;}
  render();
  if(searchUI.devOpen)document.querySelector('[data-search="close-dev"]')?.focus();
  else if(searchUI.confirmFinish)document.querySelector('[data-search="cancel-finish"]')?.focus();
  else if(action==='close-dev')document.querySelector('[data-search="dev"]')?.focus();
  else if(action==='cancel-finish')document.querySelector('[data-search="finish"]')?.focus();
  else if(['start','confirm-finish','debrief'].includes(action)){window.scrollTo(0,0);document.querySelector('main')?.focus({preventScroll:true});}
  else if(action==='close-messages')document.querySelector('[data-search="messages"]')?.focus();
  return true;
 }
 return false;
}

function handleCoachingFieldClick(event){
 const terrain=event.target.closest('[data-tracer]');
 if(terrain){
  const action=terrain.dataset.tracer;
  try{
   if(action==='gps-enable'){tracerGps.activate();}
   else if(action==='gps-resume'){tracerGps.resume();}
   else if(action==='gps-center'){centerGpsMap();return true;}
   else if(action==='enter'){terrainOpen=true;tracerUI={};}
   else if(action==='back')terrainOpen=false;
   else if(action==='arrive'){const arrived=tracer.advanceTracer(tracerState,preparationState,'arrive');const atStart=preparation.simulate(preparationState,{phase:'arrived'});const ready=preparation.transition(atStart,'ready');tracerState=tracer.advanceTracer(arrived,ready,'ready');preparationState=ready;}
   else if(action==='ready'){const next=preparation.transition(preparationState,'ready');const t=tracer.advanceTracer(tracerState,next,'ready');preparationState=next;tracerState=t;}
   else if(action==='return-start'){tracerState=returnSelfTraceToStart(tracerState,preparationState);preparationState=preparation.simulate(preparationState,{viewerFunction:'driver'});terrainOpen=false;searchState=syncSession({...searchState,simulatedPhase:false},preparationState,tracerState);}
   else if(action==='external-ready'){preparationState=markExternalTraceurInPlace(preparationState,tracerState);terrainOpen=false;searchState=syncSession({...searchState,simulatedPhase:false},preparationState,tracerState);}
   else if(action==='start'&&canUseTracerGps(gpsContext())){tracerGps.start(()=>{tracerState=tracer.advanceTracer(tracerState,preparationState,'start');searchState=syncSession({...searchState,simulatedPhase:false},preparationState,tracerState);render();});}
   else if(['start','progress','finish','in-place'].includes(action)){tracerState=tracer.advanceTracer(tracerState,preparationState,action);if(action==='start'&&tracerState.gpsPose)tracerGps.seed();searchState=syncSession({...searchState,simulatedPhase:false},preparationState,tracerState);}
   else if(action==='resume'){preparationState=preparation.simulate(preparationState,{gps:'fresh'});if(tracerState.phase==='active')tracerState=tracer.advanceTracer(tracerState,preparationState,'progress');}
   else if(action==='messages'){tracerState=tracer.readMessages(tracerState,preparationState);tracerUI={...tracerUI,messagesOpen:true,devOpen:false};}
   else if(action==='close-messages')tracerUI.messagesOpen=false;
   else if(action==='dev')tracerUI.devOpen=true;
   else if(action==='close-dev')tracerUI.devOpen=false;
   else if(action==='layers')tracerUI.layersOpen=!tracerUI.layersOpen;
   else if(action==='clean')tracerUI.clean=!tracerUI.clean;
   else if(action==='center'){const point=tracer.tracerView(tracerState,preparationState).markers.find(m=>m.id===preparationState.viewerId);if(point)tracerUI.center={x:point.x,y:point.y};tracerUI.notice=point?'Vue recentrée sur votre position mock.':'Recentrage indisponible : aucune position.';}
   else if(action==='reply')tracerState=tracer.replyMock(tracerState,terrain.dataset.text,preparationState);
  }catch(error){tracerUI.notice=error.message;}
  render();
  if(tracerUI.messagesOpen)document.querySelector('[data-tracer="close-messages"]')?.focus();
  else if(action==='close-messages')document.querySelector('[data-tracer="messages"]')?.focus();
  else if(tracerUI.devOpen)document.querySelector('[data-tracer="close-dev"]')?.focus();
  else if(action==='close-dev')document.querySelector('[data-tracer="dev"]')?.focus();
  return true;
 }
 const preparationAction=event.target.closest('[data-prep-action]');
 if(preparationAction){
  try {const action=preparationAction.dataset.prepAction;if(action==='start-pose'){terrainOpen=true;tracerState=tracer.createTracer();tracerUI={};}else{const next=preparation.transition(preparationState,action);if(action==='approach'){tracerState=tracer.advanceTracer(tracerState,next,'approach');terrainOpen=true;tracerUI={};}if(action==='ready'){terrainOpen=true;tracerUI={};}preparationState=next;}preparationUI.feedback='Préparation mise à jour dans cette démonstration.';}
  catch(error){preparationUI.feedback=error.message;}
  render();return true;
 }
 return false;
}

function handleCoachingSetupClick(event){
 const choice=event.target.closest('[data-coaching-choice]');
 if(choice) {
  if(choice.dataset.coachingChoice==='preparation') {
   const items=coachingDraft.traceType==='gpx'?gpxReferenceChoices(trackLibrary.list()):trackLibrary.list();
   coachingDraft=coaching.selectPreparation(coachingDraft,items.find(t=>t.id===choice.dataset.value),coachingActionContext('reference-selection',{referenceId:choice.dataset.value,origin:coachingDraft.traceType==='gpx'?'simulation:gpx-fixture-selection':'simulation:track-library-selection'}));
  } else if(choice.dataset.coachingChoice==='trackingScenario')coachingDraft=coaching.setTrackingScenario(coachingDraft,choice.dataset.value);
  else coachingDraft=coaching.updateDraft(coachingDraft,{[choice.dataset.coachingChoice]:choice.dataset.value});
  render(); document.querySelector(`[data-coaching-choice="${choice.dataset.coachingChoice}"][data-value="${choice.dataset.value}"]`).focus({preventScroll:true}); return true;
 }
 const trackControl=event.target.closest('[data-track]');
 if(trackControl) {
  const action=trackControl.dataset.track,id=trackControl.dataset.id,item=trackLibrary.list().find(t=>t.id===id);
  if(action==='new'||action==='import')trackUI={...newTrackUI(),view:action};
  if(action==='list')trackUI=newTrackUI();
  if(action==='select')trackUI={...newTrackUI(),view:'detail',selectedId:id};
  if(action==='file'){const file=gpxFixtures.find(f=>f.id===id);trackUI={...trackUI,fileId:id,name:file.name,error:''};}
  if(action==='edit')trackUI={...newTrackUI(),view:'edit',selectedId:id,name:item.name};
  if(action==='delete') {
   ConfirmationDialog({title:'Supprimer ce tracé mock ?',description:'Il ne sera plus proposé dans cette visite. Aucune donnée réelle n’est supprimée.',onConfirm:()=>{trackLibrary.remove(id);trackUI={...newTrackUI(),notice:'Tracé mock supprimé.'};render(true);}});return true;
  }
  if(action==='use') {
   const selectionDraft=newCoachingDraft();
   coachingDraft=coaching.draftFromTrack(currentUser,[{id:'nox',...mock.dog}],item,coachingActionContext('reference-selection',{draft:selectionDraft,referenceId:item.id,origin:item.provenance==='gpx-mock'?'simulation:gpx-fixture-reuse':'simulation:track-library-reuse'}));
   history.pushState({},'','/new-session');render(true);return true;
  }
  render(action!=='file');return true;
 }
 const controlCoaching=event.target.closest('[data-coaching]');
 if(controlCoaching) {
  const action=controlCoaching.dataset.coaching;
  if(action==='copy-code'){copyMockValue(coachingDraft.session.code,document.querySelector('#session-code'),document.querySelector('[data-copy-status]'));return true;}
  if(action==='share'){showMockInvitation();return true;}
  const sequence=coaching.steps(coachingDraft),index=sequence.indexOf(coachingDraft.step);
  if(action==='creator')coachingDraft=coaching.selectCreatorRole(coachingDraft,controlCoaching.dataset.role);
  if(action==='edit'){const prior=coachingDraft.step;coachingDraft=coaching.goToStep(coachingDraft,controlCoaching.dataset.step);if(prior==='roles'&&controlCoaching.dataset.step==='prepare')coachingDraft.returnStep='roles';}
  if(action==='back')coachingDraft={...coachingDraft,step:sequence[Math.max(0,index-1)],editing:false,returnStep:null};
  if(action==='next') {
   if((coachingDraft.step==='mode'&&!coachingDraft.mode)||(coachingDraft.step==='scenario'&&!coachingDraft.trackingScenario)||(coachingDraft.step==='trace'&&!coachingDraft.traceType)||(coachingDraft.step==='prepare'&&coaching.preparation(coachingDraft)!=='delegated'&&!coachingDraft.preparationTrack)||(coachingDraft.step==='dog'&&!coachingDraft.dogId)||(coachingDraft.step==='roles'&&coaching.validateDraft(coachingDraft).length))return true;
   const needsPreparation=['mode','trace'].includes(coachingDraft.step)&&['prepared','gpx'].includes(coachingDraft.traceType)&&(coachingDraft.step==='trace'||(!coachingDraft.preparationTrack&&coaching.preparation(coachingDraft)!=='delegated'));
   const next=coachingDraft.returnStep || (coachingDraft.editing?(needsPreparation?'prepare':'review'):sequence[Math.min(sequence.length-1,index+1)]);
   coachingDraft={...coachingDraft,step:next,returnStep:null,editing:coachingDraft.editing&&next==='prepare'};
  }
  if(action==='create') {if(coaching.validateDraft(coachingDraft).length)return true;cleanupCoachingExit();exitSavePending=false;normalCoachingBeforeQa=null;qaInitialized=false;searchState=search.createSearch();searchUI={};debriefUI={tab:'summary'};const selection=coachingDraft.preparationActions?.filter(entry=>entry.type==='reference-selection').at(-1);coachingDraft=coaching.createSession(coachingDraft,coachingActionContext('session-creation',{referenceId:coachingDraft.preparationTrack?.id??null,origin:'simulation:coaching-session-creation',...(selection&&selection.referenceId===coachingDraft.preparationTrack?.id?{selectionActionId:selection.actionId}:{})}));initializeCoachingReferenceAssignment();tracerState=tracer.createTracer();tracerUI={};terrainOpen=false;preparationState=preparation.createPreparation(coachingDraft.session);preparationUI={simulatorOpen:false,feedback:''};transmitCoachingReferenceAutomatically();}
  if(action==='restart'){cleanupCoachingExit();exitSavePending=false;normalCoachingBeforeQa=null;qaInitialized=false;searchState=search.createSearch();searchUI={};debriefUI={tab:'summary'};terrainOpen=false;tracerState=tracer.createTracer();tracerUI={};coachingDraft=newCoachingDraft();preparationState=null;}
  render(action!=='creator');
  if(action==='creator')document.querySelector(`[data-coaching="creator"][data-role="${controlCoaching.dataset.role}"]`).focus({preventScroll:true});
  return true;
 }
 return false;
}

function handleOperationalForm(event){
 const reviewForm=event.target.closest('.ops-review [data-operational-details-form],.ops-review [data-operational-evaluation-form]');
 if(reviewForm){
  event.preventDefault();
  try{saveLocalReview(reviewForm,operationalStore,opsWeather);render();Toast('Modifications enregistrées.');}
  catch(error){Toast(error.message);}
  return true;
 }
 const operationalIntakeForm=event.target.closest('form[data-operational-intake-form]');
 if(operationalIntakeForm){
  event.preventDefault();
  try{
   const dog=sessionDog(operationalIntakeForm.elements.dogId.value);
   if(!dog)throw new Error('Choisissez un chien disponible.');
   const raw=Object.fromEntries(new FormData(operationalIntakeForm).entries());
   const text=value=>String(value??'').trim()||null;
   const dateValue=value=>{const valueText=text(value);if(!valueText)return null;const date=new Date(valueText);return Number.isFinite(date.getTime())?date.toISOString():null;};
   const handler={id:currentUser.user_id||'mock-current-user',name:currentUser.name};
   const prepared=operationalIntakeForm.dataset.operationalIntakeForm==='prepared';
   const details={searchedPerson:text(raw.searchedPerson),searchedPersonDescription:text(raw.searchedPersonDescription),lastKnownDescription:text(raw.lastKnownDescription),lastContactAt:text(raw.lastContactAt),context:text(raw.circumstances),environment:text(raw.environmentType),observations:text(raw.observations),notes:text(raw.additionalInfo)};
   const person={identity:text(raw.searchedPerson),age:text(raw.age),ageRange:text(raw.ageRange),sex:text(raw.sex),description:text(raw.searchedPersonDescription),clothing:text(raw.clothing),footwear:text(raw.footwear),mobility:text(raw.mobility),vulnerability:text(raw.vulnerability),expectedBehavior:text(raw.expectedBehavior),movementMethod:text(raw.movementMethod)};
   const time={disappearanceAt:dateValue(raw.disappearanceAt),lastContactAt:dateValue(raw.lastContactAt),timePrecision:text(raw.timePrecision)};
   const places={interventionAddress:text(raw.interventionAddress),interventionCommune:text(raw.interventionCommune),interventionSector:text(raw.interventionSector),lastKnownDescription:text(raw.lastKnownDescription),probableTrackStart:text(raw.probableTrackStart)};
   const context={callAt:dateValue(raw.callAt),callerName:text(raw.callerName)?.slice(0,160)||null,callerPhone:text(raw.callerPhone)?.slice(0,40)||null,callerRelation:text(raw.callerRelation)?.slice(0,160)||null,callInstructions:text(raw.callInstructions)?.slice(0,3000)||null,circumstances:text(raw.circumstances),environmentType:text(raw.environmentType),risks:text(raw.risks),observations:text(raw.observations),additionalInfo:text(raw.additionalInfo)};
   const draft=operationalStore.createDraft({dog,handler,entryMode:prepared?'prepared':'quick',details,person,time,places,context});
   operationalUI={mode:'',eventType:'Départ',note:''};
   history.pushState({},'',`/operational/missions/${encodeURIComponent(draft.id)}`);
   render(true);
  }catch(error){Toast(error.message);}
  return true;
 }

 const operationalStartForm=event.target.closest('form[data-operational-start-form]');
 if(operationalStartForm){
  event.preventDefault();
  try{
   const dog=dogsStore.get(operationalStartForm.elements.dogId.value);
   if(!dog)throw new Error('Choisissez un chien disponible.');
   const draft=operationalStore.createDraft({dog,handler:{id:currentUser.user_id||'mock-current-user',name:currentUser.name}});
   const lastKnownDescription=operationalStartForm.elements.lastKnownDescription.value;
   if(lastKnownDescription.trim())operationalStore.updateDetails(draft.id,{lastKnownDescription});
   operationalUI={mode:'',eventType:'Départ',note:''};
   history.pushState({},'',`/operational/missions/${encodeURIComponent(draft.id)}`);
   render(true);
  }catch(error){Toast(error.message);}
  return true;
 }

 const operationalDetailsForm=event.target.closest('form[data-operational-details-form]');
 if(operationalDetailsForm){
  event.preventDefault();
  const missionId=operationalDetailsForm.dataset.operationalMissionId;
  const values=Object.fromEntries(new FormData(operationalDetailsForm).entries());
  const sourceDevice={manufacturer:values.sourceManufacturer,deviceModel:values.sourceDeviceModel,sourceType:values.sourceDeviceType,importType:values.sourceImportType};
  for(const key of ['sourceManufacturer','sourceDeviceModel','sourceDeviceType','sourceImportType'])delete values[key];
  for(const key of ['disappearanceAt','lastContactAt'])if(values[key]){const parsed=new Date(values[key]);if(Number.isFinite(parsed.getTime()))values[key]=parsed.toISOString();}
  try{operationalStore.updateDetails(missionId,values);if(Object.values(sourceDevice).some(value=>String(value||'').trim()))operationalStore.setSourceDevice(missionId,sourceDevice);render();Toast('Fiche mission enregistrée en mémoire.');}catch(error){Toast(error.message);}
  return true;
 }

 const operationalEvaluationForm=event.target.closest('form[data-operational-evaluation-form]');
 if(operationalEvaluationForm){
  event.preventDefault();
  const values=Object.fromEntries(new FormData(operationalEvaluationForm).entries());
  const readGroup=scope=>Object.fromEntries(Object.entries(values).filter(([key])=>key.startsWith(`${scope}.`)).map(([key,value])=>[key.slice(scope.length+1),value]));
  const missionId=operationalEvaluationForm.dataset.operationalMissionId;
  try{operationalStore.saveEvaluation(missionId,{dog:readGroup('dog'),field:readGroup('field')});render();Toast('Évaluations enregistrées en mémoire.');}catch(error){Toast(error.message);}
  return true;
 }
 return false;
}

function handleTrackForm(event){
 if(event.target.matches('[data-smart-commune-form]')){
  event.preventDefault();
  const state=trackSmart.view();
  if(state.commune)return true;
  if(state.communes.length===1)trackSmart.chooseCommune(state.communes[0].code);
  else if(state.communes.length)document.querySelector('[data-smart-panel] [data-smart-commune]')?.focus();
  else void trackSmart.search({suggestion:true});
  return true;
 }
 if(event.target.matches('[data-smart-generate-form]')){event.preventDefault();trackSmart.setOptions(Object.fromEntries(new FormData(event.target).entries()));void trackSmart.generate();return true;}
 const editorForm=event.target.closest('form[data-track-editor-form]');
 if(editorForm){
  event.preventDefault();
  try{
   if(trackEditor.preview){openProposalSave(event.submitter?.name==='prepareCanine');return true;}
   if(trackHasPendingRoutes(trackEditor.draft.points))throw Error('Attendez le calcul des routes ou corrigez le segment en attente.');
   const values=Object.fromEntries(new FormData(editorForm).entries());
   const prepareCanine=event.submitter?.name==='prepareCanine';
   let generatedState=null;
   if(prepareCanine){
    const a=jumolfAccess();if(auth.assurance!=='supabase-auth'||!a.entitlement_valid||a.entitlement!=='premium'||trackEditor.canine?.ownerId!==currentUser?.user_id)throw Error('Préparation pédagogique indisponible ou non autorisée.');
    generatedState=coachingGeneratedTrackState({ownerId:currentUser.user_id,dogs:trackingDogs(),primaryDogId:profileStore.snapshot().primary_dog_id,dogId:values.dogId||'',track:{id:'pending',name:values.name,geometry:{points:trackEditor.draft.points}},currentState:coachingWizardState,replaceDraft:true});
   }
   let saved;
   const trainingContext=missionContext(),dogId=values.dogId||'';
   if(trainingContext&&!trainingContext.preview&&dogId&&canineTrackContext(dogId).dog){values.trainingMemory=createTrainingMemory({ownerId:currentUser.user_id,dogId,options:trainingContext.options,proposal:trainingContext.proposal,draft:trackEditor.draft,mission:missionController.snapshot(),context:canineTrackContext(dogId)});values.notes=trainingMemoryNotes(values.trainingMemory,values.notes);}
   if(prepareCanine&&!values.trainingMemory)throw Error('Choisissez explicitement un chien autorisé pour conserver la préparation JUMOLF.');
   if(trackEditor.draft.id)saved=trackLibrary.updatePrepared(trackEditor.draft.id,{...values,geometry:{points:trackEditor.draft.points}});
   else if(trackEditor.copySource)saved=trackLibrary.createCopy({name:values.name,description:values.description,category:values.category,difficulty:values.difficulty,dogId:values.dogId,notes:values.notes,sourceId:trackEditor.copySource.sourceId,sourceKind:trackEditor.copySource.kind,points:trackEditor.draft.points});
   else saved=trackLibrary.createPrepared({...values,geometry:{points:trackEditor.draft.points},source:trackEditor.draft.source||'draw',provenance:trackEditor.draft.provenance||'manual',fileName:trackEditor.draft.fileName});
   const returnState=generatedState?{...generatedState,draft:{...generatedState.draft,preparationTrack:saved}}:coachingTrackReturnState(coachingWizardState,currentUser?.user_id,location.search,saved);
   if(returnState){coachingWizardState=returnState;try{sharedIndex?.saveTrainingDraft(returnState);}catch(error){Toast(error.message);}}
   trackEditorActive=false;trackEditor={...trackEditor,draft:null,routeKey:''};history.pushState({},'',returnState?'/new-session':`/tracks/${encodeURIComponent(`prepared:${saved.id}`)}`);render(true);
  }catch(error){trackEditor={...trackEditor,error:error.message};render();document.querySelector('#track-editor-name')?.focus();}
  return true;
 }
 const trackRename=event.target.closest('form[data-track-rename]');
 if(trackRename){event.preventDefault();try{trackLibrary.rename(trackRename.dataset.trackRename,new FormData(trackRename).get('name'));render(true);}catch(error){Toast(error.message);}return true;}

 const trackForm=event.target.closest('form[data-track-form]');
 if(trackForm){
  event.preventDefault();
  try {
   const name=trackForm.elements.trackName.value;
   const item=trackForm.dataset.trackForm==='edit'?trackLibrary.rename(trackUI.selectedId,name):trackForm.dataset.trackForm==='import'?trackLibrary.importFixture(trackUI.fileId,name):trackLibrary.create(name);
   trackUI={...newTrackUI(),view:'detail',selectedId:item.id,notice:'Tracé mock enregistré en mémoire. Prêt pour une nouvelle session.'};render(true);
  } catch(error){trackUI={...trackUI,error:error.message};render();document.querySelector('#track-name').focus();}
  return true;
 }
 return false;
}

function handleDogForm(event){
 const dogForm=event.target.closest('form[data-dog-form]');
 if(dogForm){
  event.preventDefault();
  if(dogForm.dataset.dogPhotoPending)return true;
  const data=new FormData(dogForm);
  const values={
   name:data.get('name'),officialName:data.get('officialName'),breed:data.get('breed'),sex:data.get('sex')||null,
   dateOfBirth:data.get('dateOfBirth')||null,retirementDate:data.get('retirementDate')||null,notes:data.get('notes'),registrationNumber:data.get('registrationNumber'),
   specialty:data.get('specialty'),status:data.get('status'),portrait:data.get('portrait'),
   disciplines:data.getAll('disciplines')
  };
  if(dogForm.dataset.dogPhotoChanged==='true')values.personalPhotoDataUrl=dogForm.dataset.personalPhotoDataUrl||null;
  try{
   const dog=dogForm.dataset.dogForm==='update'?dogsStore.update(dogForm.dataset.dogId,{...values,...(data.get('dateOfBirth')?{age:null}:{})}):dogsStore.create(values);
   if(!dog)throw Error('Ce profil n’est plus disponible.');
   history.pushState({},'',`/dogs/${encodeURIComponent(dog.id)}`);render(true);
  }catch(error){
   const feedback=dogForm.querySelector('.dog-form-feedback');
   feedback.textContent=error.message;
   dogForm.elements.name.setAttribute('aria-invalid','true');
   dogForm.elements.name.focus();
  }
  return true;
 }
 return false;
}

document.addEventListener('click',async event=>{
 if(event.target.closest('[data-retina-toggle]')){
  if(location.pathname!=='/profile'||!retinaTrial.allowed())return;
  const saved=retinaTrial.set(!retinaTrial.active());
  render();
  Toast(!saved?'Réglage temporaire sur cet appareil.':retinaTrial.active()?'Satellite HD activé pour tes prochaines cartes.':'Fond satellite habituel rétabli.');
  return;
 }
 const inviteButton=event.target.closest('[data-admin-shell] [data-signup-link]');
 if(inviteButton){event.preventDefault();await inviteMember(inviteButton);return;}
 if(event.target.closest('[data-admin-shell]')&&adminController.handleClick(event))return;
 if(event.target.closest('[data-ops-diagnostics]')){
  const owner=operationalGpsOwnerId,log=opsDiagnostics;
  openOpsDiagnostics(log,owner,()=>opsDiagnostics===log&&owner===auth.getSession().user?.user_id&&location.pathname.replace(/\/+$/,'')==='/operational',(action,data)=>opsSupport(owner,action,data));
  return;
 }
 if(event.target.closest('[data-web-push]')){
  const button=event.target.closest('[data-web-push]'),target=document.querySelector('[data-web-push-status]');
  const test=button.dataset.webPush==='test';
  button.disabled=true;
  void configureWebPush({...pushOptions(currentUser?.user_id),enable:button.dataset.webPush!=='disable',test})
   .then(message=>{if(target?.isConnected){target.textContent=test?message:'';if(!test)void syncPushDeviceStatus()}})
   .catch(error=>{if(target)target.textContent=error.message}).finally(()=>{button.disabled=false});
  return;
 }
 if(event.target.closest('[data-dossier-edit]')){const dossier=event.target.closest('[data-session-dossier]');openReportEditor({article:dossier?.querySelector('.dossier-report'),ownerId:currentUser?.user_id,sessionId:dossier?.dataset.sessionDossier,getOwnerId:()=>auth.getSession().user?.user_id,storage});return;}
 if(event.target.closest('[data-dossier-print]')){const button=event.target.closest('[data-dossier-print]'),ownerId=currentUser?.user_id;button.disabled=true;try{await printPersonalReport({article:button.closest('[data-session-dossier]')?.querySelector('.dossier-report'),ownerId,getOwnerId:()=>auth.getSession().user?.user_id});}catch(error){Toast(error.message);}finally{button.disabled=false;}return;}
 const loboAction=event.target.closest('[data-lobo-action]');if(loboAction){event.preventDefault();await loboAccount.action(loboAction.dataset.loboAction,{backupVerified:document.querySelector('[data-lobo-backup-verified]')?.checked===true,discardConfirmed:document.querySelector('[data-lobo-discard-confirmed]')?.checked===true,download:raw=>{const url=URL.createObjectURL(new Blob([raw],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='piste-lobo-safari-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}});return;}
 const premiumDismiss=event.target.closest('[data-premium-dismiss]');if(premiumDismiss){event.preventDefault();if(premiumWelcome.dismiss(premiumDismiss.dataset.premiumOwner,auth.getSession().user?.user_id))render();return;}
 const betaDismiss=event.target.closest('[data-beta-dismiss]');if(betaDismiss){event.preventDefault();if(betaWelcome.dismiss(betaDismiss.dataset.betaOwner)){render();document.querySelector('main')?.focus();}return;}
 const accountSyncAction=event.target.closest('[data-account-sync]');if(accountSyncAction){event.preventDefault();accountSyncAction.disabled=true;const action=accountSyncAction.dataset.accountSync;void (action==='retry'?accountAuto?.cycle({forcePull:true}):accountAuto?.resolve({kind:accountSyncAction.dataset.kind,id:accountSyncAction.dataset.id,choice:action})).catch(e=>Toast(e.message)).finally(updateAccountSyncUi);return;}
 if(personalCloud?.controller.handleClick(event))return;
 const resumeLive=event.target.closest('[data-ops-resume-live]');if(resumeLive){const mission=operationalStore.get(resumeLive.dataset.opsResumeLive);resumeLive.disabled=true;void opsLiveRemote.resumeBroadcast(mission,opsLivePolicy(mission.id)).then(()=>opsLiveRemote.refresh()).then(()=>render()).catch(error=>{Toast(error.message);render();});return;}
 if(event.target.closest('[data-retry-ops-live]')){const button=event.target.closest('[data-retry-ops-live]');button.disabled=true;void opsLiveRemote?.retry().then(()=>tickOpsLive(true)).catch(e=>Toast(e.message)).finally(()=>render());return;}
 if(event.target.closest('[data-copy-ops-screen]')){
  const link=new URL(location.href);link.search='?ecran=1';link.hash='';
  if(!navigator.clipboard?.writeText){Toast('Ouvrez Grand écran puis copiez l’adresse.');return;}
  void navigator.clipboard.writeText(link.href).then(()=>Toast('Lien grand écran copié.')).catch(()=>Toast('Impossible de copier le lien. Ouvrez Grand écran puis copiez l’adresse.'));
  return;
 }
 const hideLive=event.target.closest('[data-hide-coaching-live]');if(hideLive){if(friendLive?.hide(hideLive.dataset.hideCoachingLive))Toast('Séance masquée de votre liste Live.');return;}
 if(event.target.closest('[data-refresh-friend-live]')){void Promise.all([tickFriendLive(true),opsLiveRemote?.refresh()]);return;}
 if(event.target.closest('[data-refresh-coaching-invitations]')){void coachingInvitations?.refresh();return;}
 const invitationAction=event.target.closest('[data-coaching-invitation]');if(invitationAction){event.preventDefault();const inbox=coachingInvitations,owner=coachingInvitationsOwner,id=invitationAction.dataset.sessionId,role=invitationAction.dataset.role,accept=invitationAction.dataset.coachingInvitation==='accept';try{const p=await inbox.respond(id,role,accept);if(coachingInvitations!==inbox||auth.getSession().user?.user_id!==owner)return;if(p){sharedIndex?.accept(p);history.pushState({},'','/coaching/session?session='+encodeURIComponent(p.id));render(true);}else Toast('Invitation Coaching refusée.');}catch(error){Toast(error.message);void inbox?.refresh();}return;}
 const bulk=event.target.closest('[data-piste-bulk]');
 if(bulk){
  event.preventDefault();
  if(pisteBulkUnavailable())return;
  switch(bulk.dataset.pisteBulk){
   case 'mode':pisteMode=!pisteMode;pisteSelection.clear();render();break;
   case 'all':pisteSelection.selectAll();updatePisteSelectionUi();break;
   case 'none':pisteSelection.clear();updatePisteSelectionUi();break;
   case 'confirm':{
    const {rows}=pisteCatalogue();
    confirmPisteBatch(rows.filter(row=>pisteSelection.has(row.selectionKey)));
    break;
   }
   case 'force':confirmPisteBatch(pisteFailed,true);break;
  }
  return;
 }
 const pisteCard=event.target.closest('.tracks-page .archive-main');
 if(pisteMode&&pisteCard){
  const checkbox=pisteCard.parentElement.querySelector('[data-piste-select]');
  if(checkbox){event.preventDefault();if(!pisteBulkUnavailable()){pisteSelection.toggle(checkbox.dataset.pisteSelect,!checkbox.checked);updatePisteSelectionUi(checkbox);}return;}
 }
 if(event.target.closest('[data-refresh-shared-sessions]')){sessionCloudReadAt=0;loadSessionCloudMappings();refreshSharedCatalog(true);return;}
 const help=event.target.closest('[data-coaching-help]');if(help){openCoachingHelp(document,help.dataset.coachingHelp,help);return;}
 if(profileController.handleClick(event))return;
 if(scientificContributionController.handleClick(event))return;
 if(scientificCorpusController.handleClick(event))return;
 if(event.target.closest('[data-scientific-action],[data-jumolf-action]')&&auth.assurance==='supabase-auth'){event.preventDefault();try{await accountApi.call({operation:'authorize-feature',feature:event.target.closest('[data-scientific-action]')?'science':'jumolf'});}catch(error){Toast(error.message);return;}}
 if(scientificController.handleClick(event))return;
 if(jumolfController.handleClick(event))return;
 const notificationOpen=event.target.closest('[data-notification-open]');
 const acceptOps=event.target.closest('[data-ops-accept-invite]');if(acceptOps){void opsLiveRemote.acceptInvite(acceptOps.dataset.opsAcceptInvite).then(()=>opsLiveRemote.refresh()).catch(e=>Toast(e.message));return;}
 const revokeOps=event.target.closest('[data-ops-revoke]');if(revokeOps){void opsLiveRemote.revoke(revokeOps.dataset.opsRevoke,revokeOps.dataset.userId).then(()=>opsLiveRemote.refresh()).catch(e=>Toast(e.message));return;}
 const removedContact=event.target.closest('[data-community-action="remove-contact"]');if(removedContact&&!persistentCommunity)void afterCommunityContactRemoval(removedContact.dataset.userId);
 if(notificationOpen){communityViewStore().markNotificationRead(notificationOpen.dataset.notificationOpen);communityStore.markNotificationRead(notificationOpen.dataset.notificationOpen);const notice=opsLiveRemote?.view().notifications.find(n=>n.id===notificationOpen.dataset.notificationOpen);if(notice)void opsLiveRemote.markRead(notice.session_id).then(()=>opsLiveRemote?.refresh()).catch(()=>{});}
 if(appNavigation.handleLink(event))return;
 if(communityController.handleClick(event))return;
 if(handleOperationalClick(event))return;
 if(handleTrackClick(event))return;
 if(handleCoachingSessionClick(event))return;
 if(handleCoachingFieldClick(event))return;
 if(handleCoachingSetupClick(event))return;
 const action=event.target.closest('[data-action]')?.dataset.action;
 if(action==='logout'&&operationalStore.needsLocalSave()){retryOpsIfNeeded();if(operationalStore.needsLocalSave()&&!window.confirm('Des données OPS ne sont pas sauvegardées. Se déconnecter et risquer de perdre les derniers points ?'))return;}
 if(action==='logout') {communityAutoPublication?.dispose();communityAutoPublication=null;friendLive?.dispose();friendLive=null;friendLiveOwner=null;persistentFeed?.dispose();persistentFeed=null;persistentCommunity?.dispose();persistentCommunity=null;communityOwnerId=null;communityEntryKey='';coachingWizardState=null;opsGps.pause();cleanupCoachingExit();exitSavePending=false;normalCoachingBeforeQa=null;qaInitialized=false;searchState=search.createSearch();searchUI={};debriefUI={tab:'summary'};terrainOpen=false;tracerState=tracer.createTracer();tracerUI={}; refreshPushDevice({ownerId:null});
 await leavePushAccount(pushOptions(auth.getSession().user?.user_id));
 await auth.signOut(); opsRescue?.close();opsRescue=null;operationalGpsOwnerId=null;showOpsSaveNotice(); preparationState=null;preparationUI={simulatorOpen:false,feedback:''};coachingDraft=newCoachingDraft();notifiedCoachingStarts=new Set();trackLibraryOwnerId=null;trackLibrary=createTrackLibrary();sessionCatalog.clear();operationalStore.clear();operationalStore=createOperationalMissionStore();operationalUI={mode:'',eventType:'Départ',note:''};trackUI=newTrackUI();dogsStore=createDogsStore();communityStore=createCommunityStore();communityLiveStore=createCommunityLiveStore({communityStore});communityController=makeCommunityController();jumolfStore=createJumolfStore({entitlement:'none',accessCodeCatalog:adminStore.codeCatalog(),currentUserId:null});jumolfController=makeJumolfController(); history.replaceState({},'','/auth'); render(true); return; }
 const sessionRemove=event.target.closest('[data-session-remove]');if(sessionRemove){const id=sessionRemove.dataset.sessionId,scope=sessionRemove.dataset.sessionRemove,ownerId=currentUser?.user_id,confirmation=SessionRemovalConfirmation(sessionPolicy(id),{scope});if(!confirmation){Toast('Suppression indisponible pour cette session.');return;}ConfirmationDialog({...confirmation,onConfirm:()=>{void removeSession(id,scope,ownerId).catch(error=>Toast(error.message));}});return;}
 const dogDefault=event.target.closest('[data-dog-set-default]');if(dogDefault){try{const dog=sessionDog(dogDefault.dataset.dogSetDefault);if(!dog)throw Error('Chien pisteur indisponible.');profileStore.setPrimaryDog(dog.id);jumolfController=makeJumolfController();render();Toast('Chien pisteur par défaut enregistré sur cet appareil.');}catch(error){Toast(error.message);}return;}
 const dogRemove=event.target.closest('[data-dog-remove]');if(dogRemove){const id=dogRemove.dataset.dogRemove,ownerId=currentUser?.user_id,dog=localDog(id);if(!dog||isProtectedDog(dog)){Toast('LOBO et sa démonstration sont protégés.');return;}ConfirmationDialog({title:'Supprimer ce chien ?',description:'Seule cette fiche sera retirée. Les pistes, séances et historiques, y compris partagés, restent conservés. Le prochain chien pisteur disponible deviendra le choix par défaut. Une sauvegarde cloud associée sera également supprimée si elle est identifiée.',onConfirm:()=>{void removeAccountDog(id,ownerId).catch(error=>Toast(error.message));}});return;}
 const photoReset=event.target.closest('[data-dog-photo-reset]');
 if(photoReset){const form=photoReset.closest('form[data-dog-form]');delete form.dataset.dogPhotoPending;form.dataset.dogPhotoChanged='true';form.dataset.personalPhotoDataUrl='';form.querySelector('[data-dog-photo]').value='';photoReset.hidden=true;form.querySelector('.dog-photo-pick span').textContent='Ajouter une photo';form.querySelector('.dog-photo-feedback').textContent='';refreshDogPhotoPreview(form);return;}
 if(action==='notification') Toast(mock.notification);
 if(action==='preview') ConfirmationDialog({title:'Aperçu de la préparation',description:'Ce bouton présente le futur parcours. Aucune session réelle ne sera créée.',onConfirm:()=>Toast('Démonstration uniquement · aucune session créée.')});

 const role=event.target.closest('[data-role-choice]');
 if(role) Toast('Conducteur sélectionné · rôle fictif, sans permission réelle.');
});
document.addEventListener('toggle',event=>{if(event.target.matches?.('[data-prep-simulator]'))preparationUI.simulatorOpen=event.target.open;},true);
document.addEventListener('change',event=>{
 if(event.target.matches('[data-trace-style]')){
  const saved=chooseTraceStyle(event.target.value);
  Toast(saved?'Style appliqué aux prochaines cartes.':'Style appliqué pour cette utilisation uniquement.');
  return;
 }
 const pisteCheckbox=event.target.closest('[data-piste-select]');
 if(pisteCheckbox){
  if(!pisteBulkUnavailable()){pisteSelection.toggle(pisteCheckbox.dataset.pisteSelect,pisteCheckbox.checked);updatePisteSelectionUi(pisteCheckbox);}
  return;
 }
 const field=event.target;
 if(field.matches('[data-smart-option]')){const busy=trackSmart.view().busy,key=field.dataset.smartOption;trackSmart.setOptions({[key]:field.value});if(busy||key==='objective'){render();document.querySelector(`[data-smart-option="${key}"]`)?.focus();}else{document.querySelector('.smart-proposals')?.replaceChildren();document.querySelector('.smart-feedback')?.remove();}return;}
 if(field.matches('[data-editor-gpx-file]')){const file=field.files?.[0];field.value='';if(file)void importEditorGpx(file);return;}
 if(profileController.handleChange(event))return;
 if(scientificContributionController.handleChange(event))return;
 if(scientificCorpusController.handleChange(event))return;
 if(jumolfController.handleChange(event))return;
 if(field.matches('[data-community-permission="live_access_authorized"]')&&opsLiveBindings&&!persistentCommunity){const binding=opsLiveBindings.get(field.dataset.userId);if(binding){opsLiveBindings.set(binding.alias,binding.userId,field.checked);void opsLiveRemote.setHabitual(binding.userId,field.checked).then(()=>{opsHabitualState.set(binding.userId,field.checked);return opsLiveRemote.refresh();}).catch(()=>Toast('Autorisation en attente de synchronisation.'));}else if(field.checked)Toast('Associez ce contact à son compte réel pour le Live distant.');}
 if(communityController.handleChange(event))return;
 if(field.matches('[data-notification-preference]')){communityStore.getNotificationStore().setPreferences(communityStore.viewerId,{[field.dataset.notificationPreference]:field.checked});render();return;}
 if(field.matches('[data-live-policy]')){const type=field.dataset.sessionType,id=field.dataset.sessionId,key=field.dataset.livePolicy;try{if(type==='ops'&&key==='share_live')operationalStore.setLiveSharing(id,field.checked);communityLiveStore.setSessionPolicy({sessionType:type,sessionId:id,patch:{[key]:field.checked}});}catch(error){Toast(error.message);render();return;}if(type!=='ops')render();return;}
 if(field.matches('[data-live-option]')){const id=field.dataset.sessionId,key=field.dataset.liveOption;try{const current=communityLiveStore.getSessionPolicy('ops',id);communityLiveStore.setSessionPolicy({sessionType:'ops',sessionId:id,patch:{projectionOptions:{...current.projectionOptions,[key]:field.checked}}});}catch(error){Toast(error.message);render();}return;}
 if(field.matches('[data-operational-event-type]')){operationalUI={...operationalUI,eventType:field.value};return;}
 if(field.closest?.('[data-track-editor-form]')&&field.name){if(trackEditor.preview)return;try{trackEditor.draft=updateTrackMetadata(trackEditor.draft,{[field.name]:field.value},{record:false});if(field.name==='dogId'){render();document.querySelector('[data-track-editor-form] select[name=dogId]')?.focus();return;}const root=document.querySelector('[data-track-editor]');if(root)root.dataset.dirty=String(trackEditor.draft.dirty);const save=document.querySelector('[data-track-editor-form] button[type="submit"]');if(save)save.disabled=trackEditor.draft.points.length<2||!trackEditor.draft.name.trim()||trackHasPendingRoutes(trackEditor.draft.points);}catch(error){trackEditor={...trackEditor,error:error.message};render();}return;}
 if(field.matches('[data-dog-photo]')){
  const file=field.files?.[0];if(!file)return;
  const form=field.closest('form[data-dog-form]'),feedback=form.querySelector('.dog-photo-feedback');
  if(!/^image\/(?:png|jpeg|webp|gif)$/i.test(file.type)||file.size>3*1024*1024){delete form.dataset.dogPhotoPending;feedback.textContent='Choisissez une image PNG, JPEG, WebP ou GIF de 3 Mo maximum.';field.value='';return;}
  form.dataset.dogPhotoPending='true';
  feedback.textContent='Préparation de la photo…';
  const url=URL.createObjectURL(file);
  const image=new Image();
  image.onload=()=>{
   URL.revokeObjectURL(url);
   if(!form.isConnected||field.files?.[0]!==file)return;
   delete form.dataset.dogPhotoPending;
   try{
    const canvas=document.createElement('canvas'),context=canvas.getContext('2d');
    for(const size of [960,720,480,320]){
     const scale=Math.min(1,size/Math.max(image.naturalWidth,image.naturalHeight));
     canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
     canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
     context.fillStyle='#182322';
     context.fillRect(0,0,canvas.width,canvas.height);
     context.drawImage(image,0,0,canvas.width,canvas.height);
     const photo=canvas.toDataURL('image/jpeg',.78);
     if(photo.length>120000)continue;
     form.dataset.dogPhotoChanged='true';
     form.dataset.personalPhotoDataUrl=photo;
     form.querySelector('[data-dog-photo-reset]').hidden=false;
     form.querySelector('.dog-photo-pick span').textContent='Remplacer la photo';
     feedback.textContent='Photo prête. Enregistrez le profil du chien.';
     refreshDogPhotoPreview(form);
     return;
    }
    throw Error();
   }catch{feedback.textContent='Cette photo n’a pas pu être préparée.';}
  };
  image.onerror=()=>{URL.revokeObjectURL(url);if(field.files?.[0]===file){delete form.dataset.dogPhotoPending;feedback.textContent='Cette photo n’a pas pu être lue.';}};
  image.src=url;
  return;
 }
 if(field.matches('[data-dog-status]')){const retired=['retired','archived'].includes(field.value),container=field.closest('form').querySelector('[data-dog-retirement-field]'),date=container.querySelector('input');container.hidden=!retired;date.disabled=!retired;return;}
 if(field.matches('select[name="portrait"]')){const form=field.closest('form[data-dog-form]');if(!form.dataset.personalPhotoDataUrl)refreshDogPhotoPreview(form);return;}
 if(field.matches('[data-qa-mode]')){resetCoachingQa(field.value);render(true);return;}
 if(field.matches('[data-qa-role]')){try{preparationState=selectQaPerspective(preparationState,field.value);qaUI={error:''};}catch(error){qaUI={error:error.message};}render();document.querySelector('[data-qa-role]')?.focus();return;}
 if(field.matches('[data-search-layer]')){searchUI[field.dataset.searchLayer]=field.checked;render();return;}
 if(field.matches('[data-search-sim]')){
  try{
   const key=field.dataset.searchSim,value=field.value;
   if(key==='phase'){
    let next=search.simulateSearch({...search.createSearch(),layingSegments:structuredClone(searchState.layingSegments)},{phase:['SEARCH_RUNNING','SEARCH_FINISHED','DEBRIEF'].includes(value)?'SEARCH_READY':value,fixturePose:!!searchUI.fixturePose});
    if(['SEARCH_RUNNING','SEARCH_FINISHED','DEBRIEF'].includes(value)){next=search.advanceSearch(next,preparationState,'start');for(let i=0;i<4;i++)next=search.advanceSearch(next,preparationState,'progress');}
    if(['SEARCH_FINISHED','DEBRIEF'].includes(value))next=search.advanceSearch(next,preparationState,'finish');
    if(value==='DEBRIEF')next=search.advanceSearch(next,preparationState,'debrief');
    searchState=next;
   }else if(key==='pose'){searchUI.fixturePose=field.checked;searchState=search.simulateSearch(searchState,{fixturePose:field.checked});}
   else if(key==='positions')preparationState=preparation.simulate(preparationState,{positionsPresent:field.checked});
   else {preparationState=preparation.simulate(preparationState,{[key]:value});if(key==='gps'&&searchState.phase==='SEARCH_RUNNING'){if(value!=='fresh')searchState={...searchState,gap:true,resumed:false};else if(searchState.gap)searchState=advanceSessionSearch(searchState,preparationState,'progress');}}
  }catch(error){searchUI.notice=error.message;}
  render();document.querySelector(`[data-search-sim="${field.dataset.searchSim}"]`)?.focus();return;
 }

 if(field.matches('[data-tracer-layer]')){tracerUI[field.dataset.tracerLayer]=field.checked;render();return;}
 if(field.matches('[data-tracer-sim]')){
  try{
   const key=field.dataset.tracerSim,value=field.value;
   if(key==='phase'){
    let t=tracer.createTracer(),p=preparationState;
    if(['approaching','arrived'].includes(value)){
     p=preparation.transition({...p,phase:'created'},'approach');t=tracer.advanceTracer(t,p,'approach');
     if(value==='arrived'){t=tracer.advanceTracer(t,p,'arrive');p=preparation.simulate(p,{phase:'arrived'});}
    }else{
     p=preparation.simulate(p,{phase:'ready'});
     if(value!=='before'){t=tracer.advanceTracer(t,p,'start');for(let i=0;i<4;i++)t=tracer.advanceTracer(t,p,'progress');}
     if(['finished','in_place'].includes(value))t=tracer.advanceTracer(t,p,'finish');
     if(value==='in_place')t=tracer.advanceTracer(t,p,'in-place');
    }
    preparationState=p;tracerState=t;
   }else if(key==='messages')tracerState=tracer.receiveMessages(tracerState,Number(value));
   else {preparationState=preparation.simulate(preparationState,{[key]:value});if(key==='gps'&&tracerState.phase==='active'){if(value!=='fresh')tracerState={...tracerState,gap:true,resumed:false};else if(tracerState.gap)tracerState=tracer.advanceTracer(tracerState,preparationState,'progress');}}
  }catch(error){tracerUI.notice=error.message;}
  render();document.querySelector(`[data-tracer-sim="${field.dataset.tracerSim}"]`)?.focus();return;
 }

 if(event.target.matches('[data-reference-response-test]')&&preparationState){
  const v=preparation.preparationView(preparationState);
  preparationUI.referenceResponseActor=event.target.checked&&!qaInitialized&&coachingReferenceAssignment?.state.sessionId===preparationState.session.id&&preparationState.scenario==='session'&&v.role==='traceur'&&v.viewerId===coachingDraft.session?.roles.traceur?{sessionId:preparationState.session.id,participantId:v.viewerId}:null;render();return;
 }
 const sim=event.target.closest('[data-prep-sim], [data-prep-position]');
 if(sim&&preparationState){
  const scroll=window.scrollY;
  preparationUI.referenceResponseActor=null;
  const patch=sim.dataset.prepPosition?{missingActors:[...document.querySelectorAll('[data-prep-position]')].filter(i=>!i.checked).map(i=>i.dataset.prepPosition)}:{[sim.dataset.prepSim]:sim.type==='checkbox'?sim.checked:sim.value};
  try{preparationState=preparation.simulate(preparationState,patch);preparationUI.feedback='';}catch(error){preparationUI.feedback=error.message;}
  preparationUI.simulatorOpen=true;render();window.scrollTo(0,scroll);
  document.querySelector(sim.dataset.prepPosition?`[data-prep-position="${sim.dataset.prepPosition}"]`:`[data-prep-sim="${sim.dataset.prepSim}"]`)?.focus({preventScroll:true});return;
 }
 const observer=event.target.closest('[data-coaching-observer]');
 if(observer){
  const selected=[...document.querySelectorAll('[data-coaching-observer]:checked')].map(input=>input.dataset.coachingObserver);
  for(const id of selected)coachingDraft=ensureCoachingContactParticipant(coachingDraft,id,communityStore);
  coachingDraft=coaching.setObservers(coachingDraft,selected);const position=window.scrollY;render();window.scrollTo(0,position);document.querySelector(`[data-coaching-observer="${observer.dataset.coachingObserver}"]`).focus({preventScroll:true});return;
 }
 const control=event.target.closest('[data-coaching-role]');
 if(!control)return;
 coachingDraft=ensureCoachingContactParticipant(coachingDraft,control.value,communityStore);
 coachingDraft=coaching.assignRole(coachingDraft,control.dataset.coachingRole,control.value || null,coachingActionContext('function-assignment',{beneficiaryParticipantId:control.value||null,assignedFunction:control.dataset.coachingRole,origin:'simulation:coaching-role-selection'}));
 const position=window.scrollY;render();window.scrollTo(0,position);document.getElementById(control.id).focus({preventScroll:true});
});
document.addEventListener('input',event=>{
 if(jumolfController.handleInput(event))return;
 if(event.target.closest?.('[data-community-form="post-create"]'))communityController.updatePreview(event.target.closest('form'));
 if(event.target.matches('[data-operational-event-note]'))operationalUI={...operationalUI,note:event.target.value};
 if(event.target.matches('input[name="interventionAddress"]')){const form=event.target.closest('[data-operational-intake-form]');const target=form?.querySelector('[data-operational-intake-navigation]');if(target)target.innerHTML=OperationalNavigation(event.target.value);}
 if(event.target.id==='track-name')trackUI.name=event.target.value;
 if(event.target.matches('[data-smart-query]')){
  const previous=trackSmart.view();
  if(previous.busy&&!previous.suggesting){const caret=event.target.selectionStart;trackSmart.setQuery(event.target.value);render();const field=document.querySelector('[data-smart-query]');field?.focus();field?.setSelectionRange(caret,caret);}
  const panel=document.querySelector('[data-smart-panel]');
  panel?.querySelector('.smart-proposals')?.replaceChildren();
  panel?.querySelector('.smart-feedback')?.remove();
  panel?.querySelector('.smart-selected')?.remove();
  trackSmart.suggest(event.target.value);
  return;
 }
 if(event.target.matches('[data-editor-search]'))trackEditor.draft={...trackEditor.draft,searchQuery:event.target.value};
 if(event.target.closest?.('[data-track-editor-form]')&&event.target.name){if(trackEditor.preview)return;try{trackEditor.draft=updateTrackMetadata(trackEditor.draft,{[event.target.name]:event.target.value},{record:false});const root=document.querySelector('[data-track-editor]');if(root)root.dataset.dirty=String(trackEditor.draft.dirty);const save=document.querySelector('[data-track-editor-form] button[type="submit"]');if(save)save.disabled=trackEditor.draft.points.length<2||!trackEditor.draft.name.trim()||trackHasPendingRoutes(trackEditor.draft.points);}catch(error){trackEditor.error=error.message;}}
 if(event.target.matches('[data-session-query]'))filterSessions();
});
appNavigation.mount();
render();

document.addEventListener('submit',async event=>{
 if(event.target.matches('[data-piste-filter]')){event.preventDefault();if(pisteBusy)return;const params=new URLSearchParams(new FormData(event.target));history.pushState({},'','/tracks?'+params);render(true);return;}
 if(event.target.matches('[data-ops-account-link]')){event.preventDefault();const alias=event.target.dataset.opsAccountLink,userId=event.target.elements.userId.value,enabled=communityStore.getContactPermissions(alias)?.live_access_authorized===true;try{if(!opsLiveRemote.view().directory.some(p=>p.id===userId))throw Error('Compte réel indisponible.');opsLiveBindings.set(alias,userId,enabled);await opsLiveRemote.setHabitual(userId,enabled);opsHabitualState.set(userId,enabled);Toast('Compte Live OPS associé.');render();}catch(error){Toast(error.message);}return;}
 if(event.target.matches('[data-ops-invite]')){event.preventDefault();try{await opsLiveRemote.invite(event.target.dataset.opsInvite,event.target.elements.userId.value);Toast('Invitation Live envoyée au compte choisi.');await opsLiveRemote.refresh();}catch(error){Toast(error.message);}return;}
 if(personalCloud?.controller.handleSubmit(event))return;
 if(event.target.matches('[data-ops-event-form]')){event.preventDefault();const c=operationalGpsContext();try{if(!ownsOperationalGps(c))throw Error('Repère réservé à votre mission GPS.');const fix=opsGps.view().lastFix;operationalStore.addGpsEvent(c.mission.id,{type:event.target.elements.type.value,note:event.target.elements.note.value,position:fix?{timestamp:fix.timestamp,coords:fix}:null});operationalUI={...operationalUI,notice:'Repère enregistré.'};}catch(error){operationalUI={...operationalUI,notice:error.message};}render();return;}
 if(event.target.matches('[data-ops-time-form]')){event.preventDefault();const c=operationalGpsContext();try{if(!ownsOperationalGps(c))throw Error('Mission GPS non autorisée.');const raw=event.target.elements.disappearanceAt.value,value=raw?new Date(raw).toISOString():null;operationalStore.updateDetails(c.mission.id,{disappearanceAt:value});render();}catch(error){Toast(error.message);}return;}

 if(coachingForms.submitReference(event))return;
 if(profileController.handleSubmit(event))return;
 if(dataExportController.handleSubmit(event))return;
 if(adminController.handleSubmit(event))return;
 if(scientificCorpusController.handleSubmit(event))return;
 if(event.target.closest('[data-scientific-form],[data-jumolf-form]')&&!event.target.matches('[data-jumolf-form="code"]')&&auth.assurance==='supabase-auth'){event.preventDefault();try{await accountApi.call({operation:'authorize-feature',feature:event.target.closest('[data-scientific-form]')?'science':'jumolf'});}catch(error){Toast(error.message);return;}}
 if(scientificController.handleSubmit(event))return;
 if(jumolfController.handleSubmit(event))return;
 if(communityController.handleSubmit(event))return;
 if(coachingForms.submitSession(event))return;

 const afterForm=event.target.closest('form[data-operational-after-form]');
 if(afterForm){
  event.preventDefault();if(afterForm.dataset.busy)return;const owner=currentUser?.user_id,route=location.pathname,fields=new FormData(afterForm),dog=sessionDog(fields.get('dogId'))||accountDogs().find(d=>d.id===fields.get('dogId'));afterForm.dataset.busy='true';afterForm.inert=true;
  try{if(!owner||auth.assurance!=='supabase-auth'||!dog)throw Error('Compte et chien personnel requis.');const file=fields.get('gpxFile'),parsed=file?.size?await readTrackGpxFile(file,{preserveTimes:true}):null;
   if(auth.getSession().user?.user_id!==owner||location.pathname!==route||!afterForm.isConnected)throw Error('Le compte ou la page a changé : aucune archive créée.');
   const date=value=>{if(!value)return null;const d=new Date(value);if(!Number.isFinite(d.getTime()))throw Error('Horaire invalide.');return d.toISOString();},at=new Date().toISOString();
   const retrospective=normalizeRetrospective({interventionDate:fields.get('interventionDate'),startedAt:date(fields.get('startedAt')),finishedAt:date(fields.get('finishedAt')),recordedAt:at,observations:fields.get('observations'),dogWork:fields.get('dogWork'),searchOutcome:{code:fields.get('code'),context:fields.get('context'),updatedAt:at},gpx:parsed?compactOperationalGpx(parsed):null});
   const mission=operationalStore.createRetrospective({dog,handler:{id:owner,name:currentUser.name},retrospective,address:fields.get('address')});
   accountAuto?.schedule({changed:true});history.pushState({},'','/sessions/'+encodeURIComponent(mission.id));render(true);Toast(operationalStore.persistenceWarning()||'Archive enregistrée · retrouvez le rapport PDF dans ce dossier.');
  }catch(error){afterForm.querySelector('[data-after-status]').textContent=error.message;}finally{delete afterForm.dataset.busy;afterForm.inert=false;}
  return;
 }

 if(handleOperationalForm(event))return;
 if(handleTrackForm(event))return;
 if(handleDogForm(event))return;
 const form=event.target.closest('form[data-auth]');
 if(!form)return;
 event.preventDefault();
 let invalid;
 for(const input of form.querySelectorAll('input')) {
  let message=input.validity.valueMissing?'Ce champ est requis.':input.validity.typeMismatch?'Saisissez un email valide.':form.dataset.auth==='signup'&&input.type==='password'&&input.value.length<12?'Utilisez au moins 12 caractères.':'';
  if(input.name==='confirmPassword'&&input.value!==form.elements.password.value)message='Les mots de passe ne correspondent pas.';
  input.setAttribute('aria-invalid',String(!!message));
  document.getElementById(`${input.name}-error`).textContent=message;
  if(message&&!invalid)invalid=input;
 }
 if(invalid){invalid.focus();return;}
 const button=form.querySelector('button[type="submit"]'),feedback=form.querySelector('.auth-result');
 if(button.disabled)return;button.disabled=true;feedback.textContent='Vérification…';authNotice='';
 try{
  if(form.dataset.auth==='forgot'){const result=await auth.forgot(form.elements.email.value);feedback.textContent=result.message;return;}
  const signup=form.dataset.auth==='signup';
  if(signup){const result=await auth.signUp(Object.fromEntries(new FormData(form)));form.reset();feedback.textContent=result.message;return;}
  await auth.signIn({email:form.elements.email.value,password:form.elements.password.value});
  if(!auth.getSession().authenticated){authNotice='Votre compte est connecté. L’accès au Coaching V2 attend une autorisation.';feedback.textContent=authNotice;form.elements.password.value='';return;}
  const verifiedOwner=auth.getSession().user?.user_id;
  const copy=await prepareOpsRescue(verifiedOwner);
  if(!verifiedOwner||auth.getSession().user?.user_id!==verifiedOwner){copy?.close();return;}
  opsRescue?.close();opsRescue=copy;
  form.reset();currentUser=auth.getSession().user;
  jumolfStore=accountJumolfStore();jumolfController=makeJumolfController();coachingDraft=newCoachingDraft();trackLibraryOwnerId=null;trackLibrary=createTrackLibrary();trackUI=newTrackUI();
  history.pushState({},'','/');render(true);Toast('Connecté à votre compte PISTE V2.');
 }catch(error){feedback.textContent=error.message;for(const input of form.querySelectorAll('input[type="password"]'))input.value='';}
 finally{button.disabled=false;}

});

async function copyMockValue(value,input,status) {
 try {
  if(!navigator.clipboard?.writeText)throw Error('Clipboard unavailable');
  await navigator.clipboard.writeText(value);status.textContent='Copié. Démonstration locale, aucune invitation envoyée.';
 } catch {
  input.focus();input.select();status.textContent='Sélection prête : utilisez Copier sur votre appareil. Aucun partage envoyé.';
 }
}
function showMockInvitation() {
 const invitation=coaching.mockInvitation(coachingDraft.session),link=location.origin+invitation.path;
 const trigger=document.querySelector('[data-coaching="share"]');
 const dialog=document.createElement('dialog');dialog.className='invitation-panel';
 dialog.innerHTML=`<h2>Réunir votre équipe</h2><p>${escapeHTML(invitation.text)}</p><label for="mock-invitation-link">Lien d’invitation mock</label><input id="mock-invitation-link" readonly value="${escapeHTML(link)}"><p class="coaching-local-note" data-invitation-status role="status">À terme, ce lien permettra d’inviter une personne, même hors communauté. Dans cet aperçu, il ne donne aucun accès.</p><div class="coaching-actions"><button class="button button-dark" data-close-invitation>Fermer</button><button class="button button-gold" data-copy-invitation>Copier le lien</button></div>`;
 dialog.addEventListener('close',()=>{dialog.remove();trigger?.focus({preventScroll:true});},{once:true});
 dialog.querySelector('[data-close-invitation]').addEventListener('click',()=>dialog.close());
 dialog.querySelector('[data-copy-invitation]').addEventListener('click',()=>copyMockValue(link,dialog.querySelector('input'),dialog.querySelector('[data-invitation-status]')));
 document.body.append(dialog);dialog.showModal();
}

mountCoachingPanelKeys({
  document, getTracer: () => tracerUI, getSearch: () => searchUI, render
});

document.addEventListener('keydown',event=>{if(event.key!=='Escape')return;const panel=document.querySelector('[data-creator-panel][open]');if(panel){event.preventDefault();panel.open=false;panel.querySelector('summary')?.focus();}});

// Cancel only the intelligent search when its native dialog is dismissed (Escape).
document.addEventListener('cancel',event=>{if(event.target.matches?.('[data-smart-panel]')){event.preventDefault();event.target.close();trackSmart.cancel();document.querySelector('[data-editor-action="open-smart"]')?.focus();}},true);

mountSyncLifecycle({
  window, document, navigator, refreshCatalog: refreshSharedCatalog,
  reconcileAccount: reconcileAccountAutoSync, getAccount: () => accountAuto
});
const markPersonalFormDirty=event=>{const form=event.target.closest?.('form[data-dog-form],form[data-profile-form],form[data-track-editor-form]');if(form)form.dataset.syncDirty='true';};
document.addEventListener('input',markPersonalFormDirty);document.addEventListener('change',markPersonalFormDirty);

document.addEventListener('submit',async event=>{
 const form=event.target.closest('[data-search-outcome-form]');if(!form)return;event.preventDefault();
 await saveSearchOutcome(form);
});
async function saveSearchOutcome(form){
 if(form.dataset.outcomeBusy)return;form.dataset.outcomeBusy='true';if(form.closest('.ops-review'))form.inert=true;
 const c=outcomeContext(form.dataset.domain,form.dataset.sessionId),index=sharedIndex,owner=currentUser?.user_id;
 try{if(!c?.editable)throw Error('Cette recherche n’est plus modifiable pour ce compte.');const data=new FormData(form),value=normalizeSearchOutcome({code:data.get('code'),context:data.get('context'),updatedAt:new Date().toISOString()});await index.saveOutcome(c.key,value);if(index!==sharedIndex||owner!==currentUser?.user_id)throw Error('Compte changé.');if(form.dataset.domain==='ops'&&data.has('shareLiveOutcome')){
 const outcome=value.context==='search'?value.code:value.context;
 if(outcome!=='unreported')void opsLiveRemote?.publishOutcome(c.key.slice(4),outcome).then(()=>Toast('Résultat affiché dans le Live OPS.')).catch(()=>Toast('Résultat personnel enregistré. Le partage Live a échoué.'));
 }const panel=form.closest('[data-outcome-panel]');if(form.closest('.ops-review')){
 delete form.dataset.syncDirty;
 for(const el of form.elements)delete el.dataset.edited;
 const share=form.elements.namedItem('shareLiveOutcome');if(share)share.checked=false;
 }else if(panel)panel.outerHTML=outcomePanel(form.dataset.domain,form.dataset.sessionId);const badge=document.querySelector('.session-dossier>.sessions-heading [data-search-outcome]');if(badge)badge.outerHTML=OutcomeBadge(value);const reportBadge=document.querySelector('.dossier-report [data-search-outcome]');if(reportBadge)reportBadge.outerHTML=OutcomeBadge(value);accountAuto?.schedule({changed:true});Toast('Résultat enregistré · synchronisation avec votre compte.');return true;}catch(error){Toast(error.message);return false;}finally{delete form.dataset.outcomeBusy;if(form.closest('.ops-review'))form.inert=false;}
}

document.addEventListener('change',event=>{const form=event.target.closest('[data-search-outcome-form]');if(form)form.dataset.syncDirty='true';});

document.addEventListener('input',event=>{const form=event.target.closest('[data-operational-after-form]');if(form)form.dataset.syncDirty='true';});

window.addEventListener('online',()=>{void communityAutoPublication?.retry();});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void communityAutoPublication?.retry();});


function canPullPage(path){
 if(auth.assurance!=='supabase-auth'||!currentUser?.user_id||pisteBusy||
    opsGps.view().running||tracerGps.view().running||driverGps.view().running)return false;
 if(path.startsWith('/sessions/')){
  const target=resolveConsultationRoute(path);
  if(target?.type==='session-detail')return finishedSession(sessionRecord(target.id));
  return pagePath(path)==='/sessions';
 }
 if(pagePath(path)==='/admin')return adminStore.real&&adminStore.accessFor(currentUser).allowed;
 return true;
}
syncPullPage=attachPullRefresh({
 enabled:()=>canPullPage(location.pathname),
 async refresh(path){
  const id=currentUser.user_id,url=location.href;
  const stillHere=()=>location.href===url&&auth.getSession().user?.user_id===id&&canPullPage(path)&&!document.querySelector('[data-sync-dirty="true"],dialog[open],[data-gps-live],[data-personal-cloud-form] input:checked,[data-piste-select]:checked,[data-web-push]:disabled,form:focus-within');
  if(path==='/profile/notifications'||path==='/notifications/preferences'){
   // Re-read local preferences and the current device without changing consent.
   if(!stillHere())return false;
   render();
   if(path==='/profile/notifications')await syncPushDeviceStatus();
   return stillHere();
  }
  const requests=[];
  const live=['/','/live','/notifications'].includes(path);
  const detail=/^\/(sessions|tracks|dogs)\//.test(path);
  const catalog=detail||['/','/tracks','/sessions','/statistics','/dogs','/profile/dogs','/operational','/jumolf','/scientific','/community/search'].includes(path);
  if(live){
   requests.push(tickFriendLive(true),opsLiveRemote?.refresh({auxiliaryInterval:0}),loadAccountNotices(id,true));
  }
  if(live||catalog)requests.push(coachingInvitations?.refresh());
  if(catalog)requests.push(refreshSharedCatalog(true));
  if((catalog&&path!=='/')||path==='/profile/sync'){
   requests.push(Promise.resolve(accountAuto?.cycle({forcePull:true})).then(checkSync));
  }
  if(path==='/tracks'||path==='/sessions'||path.startsWith('/sessions/')){
   sessionCloudReadAt=0;
   requests.push(loadSessionCloudMappings());
  }
  if(path==='/admin')requests.push(adminStore.refresh(path,true));
  if(path.startsWith('/community')){
   const target=resolveCommunityRoute(path);
   requests.push(persistentFeed?.refresh(target?.type==='post'?{postId:target.id}:{}));
   const instance=persistentCommunity;
   requests.push(instance?.refresh({navigation:path}).then(()=>{
    if(stillHere()&&instance===persistentCommunity&&target?.type==='profile'&&target.id!=='self'&&target.id!==id)return instance.store.resolveProfile(target.id);
   }));
  }else if(['/','/live','/notifications'].includes(path))requests.push(tickFriendshipNotifications(true));
  if(['/profile','/profile/account'].includes(path)||path.startsWith('/community')||live){
   const portraits=syncIdentities(accountClient,id,true).then(p=>{
    if(p?.id===id&&stillHere())auth.setVerifiedProfilePhoto(id,p.photo);
   });
   if(path.startsWith('/profile'))requests.push(portraits);
   else void portraits.catch(()=>{});
  }
  const results=await Promise.allSettled(requests);
  if(!stillHere())return false;
  const failed=results.some(r=>r.status==='rejected'||r.value===false)
   ||(catalog&&sharedIndex?.error())
   ||((live||catalog)&&coachingInvitations?.view().error)
   ||(live&&(friendLive?.view().error||['offline','paused','forbidden','disconnected'].includes(opsLiveRemote?.view().connection)))
   ||(path==='/admin'&&adminStore.snapshot(currentUser).loadError);
  render();
  if(failed)throw Error('Actualisation incomplète');
 }
});
