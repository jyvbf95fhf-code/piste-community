import {GPS_LIMITS} from './coaching-gps-model.mjs';
import {attemptHud,breaks} from './ops-departures.mjs';
import {OpsTeamChatSlot} from './ops-team-chat.mjs';
import {DepartureNavigation,operationalDeparture} from './operational-intake.mjs';
import {fieldMediaControls,fieldMediaPremiumLink} from './field-media.mjs';
import {coachingVideoSlot} from './coaching-video-pilot.mjs';
import {escapeHTML as e} from './components.mjs';
import {GpsButton,GpsMapStage,GpsTouchLockMarkup,gpsIcon} from './coaching-gps-ui.mjs';
import {GpsMapMarkup} from './coaching-gps-screen.mjs';
import {OPERATIONAL_EVENT_TYPES} from './operational-missions.mjs';
import {resolveTrackAgeReference} from './operational-time.mjs';
export function formatOperationalGpsClock(ms){const n=Math.floor(Math.max(0,ms)/1000);return n>=3600?`${Math.floor(n/3600)}:${String(Math.floor(n%3600/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`:`${String(Math.floor(n/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`;}
export const operationalGpsStatusText=s=>s?.gpsAlert||({fresh:'Position GPS disponible',recovering:'Signal GPS perdu · nouvelle position attendue',denied:'Localisation refusée · autorisez Safari puis reprenez le GPS',hidden:'GPS suspendu · reprise explicite nécessaire',poor:'Point écarté · précision insuffisante',stale:'Position ancienne · coupure conservée',unsupported:'Localisation indisponible',unavailable:'GPS indisponible',acquiring:'Acquisition GPS en cours',idle:'GPS à reprendre'}[s?.status]||'GPS à reprendre');
const button=(id,label,extra='')=>GpsButton('operational-action',id,label,extra);
const stopButton=()=>button('finish','Terminer le pistage').replace('data-operational-action="finish"','data-operational-action="stop"');
const localTime=v=>{const at=Date.parse(v||'');if(!Number.isFinite(at))return '';const d=new Date(at);return new Date(at-d.getTimezoneOffset()*60000).toISOString().slice(0,16);};
export function opsFieldDiagnostic(status,{preflight=false,offline=false,low=false}={}){
 const gps=operationalGpsStatusText(status);
 const issues=[];
 if(offline)issues.push('Hors réseau · Live indisponible');
 if(low)issues.push('Stockage à surveiller');
 if(!preflight)return {text:[gps,...issues].join(' · ')};
 const accuracy=status.lastFix?.accuracy;
 const valid=status.running&&status.status==='fresh'&&!status.gpsAlert&&Number.isFinite(accuracy)&&accuracy>0&&accuracy<=GPS_LIMITS.accuracyM;
 const danger=!!status.warning||['denied','unsupported','unavailable'].includes(status.status);
 const level=danger?'risk':!valid||accuracy>10||issues.length?'check':'ready';
 const details=valid?'GPS ± '+Math.ceil(accuracy)+' m':status.status==='fresh'&&!status.gpsAlert?'Position à renouveler':gps;
 if(valid&&accuracy>10)issues.unshift('Précision à surveiller');
 if(status.warning)issues.unshift('Vérifier la sauvegarde');
 return {level,text:[level==='ready'?'Prêt au départ':level==='risk'?'Vérification requise':'Avant le départ',details,...issues].join(' · ')};
}
export function OperationalGpsScreen(v,status={},ui={}){
 const p=v.gpsTrack,active=['active','paused'].includes(v.trackingState),paused=v.trackingState==='paused',reference=resolveTrackAgeReference(v.time),referenceAt=reference?new Date(reference.at).toISOString():'';
 const diagnostic=opsFieldDiagnostic(status,{preflight:!active,offline:globalThis.navigator?.onLine===false});
 const events=v.events.filter(event=>event.point?.space==='wgs84').map(event=>({id:event.id,type:event.type,point:event.point}));
 const videoControl=ui.realMode&&ui.mediaPremium?coachingVideoSlot(active?ui.videoPublicationId:null,'camera','ops',v.id):'';
 const marker=active?'<button type="button" data-ops="events">Repères</button>':'';
 const attempts=breaks(p);
 const canRestart=p.segments.length>(attempts.at(-1)?.index||0);
 const restart=paused?button('restart-track','Nouveau départ',canRestart?'':'disabled title="Position GPS nécessaire"')
  .replace(gpsIcon('play'),'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 5v6h-6M20 11a8 8 0 1 0-1.6 6.1"/></svg>')
  .replace('aria-label="Nouveau départ"','aria-label="'+(canRestart?'Nouveau départ · D'+(attempts.length+2):'Nouveau départ · Position GPS nécessaire')+'"'):'';
 return `<section class="coaching-flow tracer-gps" data-gps-live data-gps-kind="ops" data-ops-retry="${!!status.retryAvailable}" data-gps-running="${!!status.running}" data-gps-session-id="${e(p.sessionId)}" data-gps-corridor-allowed="true" data-gps-corridor-basis="ops-recorded-path" data-gps-corridor-reference-at="${e(referenceAt)}" data-operational-status="${e(v.status)}" data-operational-mission-id="${e(v.id)}"><header class="coaching-heading"><span class="eyebrow">PISTAGE OPÉRATIONNEL</span><h1>${e(v.dogName)} · GPS réel</h1><p>Votre téléphone · Safari ouvert, écran allumé.</p><details class="session-exit-menu"><summary>Mission ▾</summary><div><button type="button" data-ops="details">Fiche mission</button>${DepartureNavigation(operationalDeparture(v))}<a href="/operational">Retour aux missions</a></div></details></header><p class="ops-gps-status" role="status" data-ops-gps-status${active?'':` data-ops-preflight data-level="${diagnostic.level}"`}>${e(diagnostic.text)}</p>${GpsMapStage(GpsMapMarkup(p,null,events),videoControl,ui.realMode&&ui.mediaPremium?v.id:null)}<section class="card tracer-hud gps-hud"><div><strong data-gps-distance>${(p.distanceM/1000).toFixed(2).replace('.',',')} km</strong><strong data-gps-clock data-operational-chrono>${formatOperationalGpsClock(v.trackingElapsedMs)}</strong></div>${attemptHud(p)}</section><div class="gps-actions">${active?GpsButton('gps','touch-lock','Verrouiller l’écran tactile'):''}${!status.running?button('gps-resume','Reprendre le GPS'):status.retryAvailable?button('gps-resume','Relancer le GPS'):''}${!active?button('start','Démarrer le pistage'):button(paused?'resume':'pause',paused?'Reprendre':'Pause')+stopButton()}${restart}${OpsTeamChatSlot(ui.chatPublicationId)}${active&&ui.realMode?(ui.mediaPremium?fieldMediaControls(v.id,'ops'):fieldMediaPremiumLink()):''}</div><details class="gps-tools"><summary>Options terrain</summary><div>${marker}<p>Gardez PISTE visible pendant le suivi. Écran verrouillé, le GPS est suspendu. Au retour, PISTE tente de reprendre un pistage actif. Vérifiez la position et utilisez « Reprendre le GPS » si nécessaire. Le verrouillage tactile ci-dessous conserve la carte ouverte.</p><p data-ops-storage-warning role="status" ${status.warning?'':'hidden'}>${e(status.warning||'')}</p><form data-ops-time-form><label>Heure de disparition<input type="datetime-local" name="disappearanceAt" value="${e(localTime(v.time?.disappearanceAt))}"></label><button type="submit">Enregistrer l’heure</button></form><small>Couloir calculé autour du trajet GPS du binôme, avec l’âge de piste renseigné. La trajectoire de la personne recherchée reste inconnue.</small><button type="button" data-ops="details">Ouvrir la fiche mission</button></div></details>${GpsTouchLockMarkup(true)}${ui.eventsOpen&&active?`<div class="tracer-shade"></div><section class="tracer-sheet" role="dialog" aria-modal="true" aria-labelledby="ops-event-title"><header><h2 id="ops-event-title">Repères terrain</h2><button type="button" data-ops="close-events">Fermer</button></header><form data-ops-event-form><label>Type de repère<select name="type">${OPERATIONAL_EVENT_TYPES.map(type=>`<option>${e(type)}</option>`).join('')}</select></label><label>Note facultative<input name="note" maxlength="300"></label><p>${status.lastFix?'Position GPS fraîche disponible.':'Position indisponible · le repère sera enregistré sans coordonnées.'}</p><button type="submit">Ajouter le repère</button></form>${ui.notice?`<p role="status">${e(ui.notice)}</p>`:''}${v.events.map(event=>`<p><strong>${e(event.type)}</strong> · ${e(event.note||'Sans note')}${event.point?.space==='wgs84'?' · GPS réel':' · sans position GPS'}</p>`).join('')}</section>`:''}</section>`;
}
