import {createOpsReserve} from './ops-write-guard.mjs';
import {splitAttempt} from './ops-departures.mjs';
import {packOps,unpackOps,unpackOpsRecord} from './ops-gps-storage.mjs';
import {normalizeRetrospective,retrospectiveMetrics} from './operational-retrospective.mjs';
import {personalChanged} from './personal-change.mjs';
import {sessionRemovalPolicy} from './session-removal.mjs';
import {validatePersistenceRecord} from './persistence-contract.mjs';
import {createGpsPose,startGpsPose,appendGpsFix,gapGpsPose,finishGpsPose,validGpsPose,normalizeGpsFix} from './coaching-gps-model.mjs';
import { gpxFixtures } from './track-library.mjs';
import { DOG_EVALUATION_CRITERIA, FIELD_EVALUATION_CRITERIA, OPERATIONAL_PAUSE_CLASSIFICATIONS, normalizeOperationalMission } from './operational-data.mjs';
import { calculateTrackAge, resolveTrackAgeReference } from './operational-time.mjs';

export const OPERATIONAL_MISSION_STATUSES = Object.freeze([
  'Brouillon',
  'En cours',
  'À compléter',
  'Terminée',
  'Archivée'
]);

export const OPERATIONAL_EVENT_TYPES = Object.freeze([
  'Départ',
  'Rupture',
  'Reprise',
  'Indice',
  'Objet trouvé',
  'Zone particulière',
  'Changement notable',
  'Fin de piste'
]);

const DETAIL_FIELDS = new Set([
  'searchedPerson',
  'searchedPersonDescription',
  'lastKnownDescription',
  'lastContactAt',
  'elapsedDelay',
  'context',
  'environment',
  'observations',
  'result',
  'notes'
]);
const PERSON_FIELDS = new Set(['identity', 'age', 'ageRange', 'sex', 'description', 'clothing', 'footwear', 'mobility', 'vulnerability', 'expectedBehavior', 'movementMethod']);
const TIME_FIELDS = new Set(['disappearanceAt', 'lastContactAt', 'timePrecision']);
const PLACE_FIELDS = new Set(['interventionAddress', 'interventionCommune', 'interventionSector', 'lastKnownDescription', 'probableTrackStart', 'confirmedTrackStart']);
const CONTEXT_FIELDS = new Set(['circumstances', 'environmentType', 'risks', 'observations', 'additionalInfo','callAt','callerName','callerPhone','callerRelation','callInstructions']);

const clone = value => structuredClone(value);
const formatSimulationTime = elapsedMs => {
  const totalSeconds = Math.floor(Math.max(0, Number(elapsedMs) || 0) / 1000);
  const hours = String(Math.floor(totalSeconds / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `T+${hours}:${minutes}:${seconds} · simulation`;
};

function requireText(value, label) {
  const text = String(value ?? '').trim();
  if (!text) throw new Error(`Le champ ${label} est requis.`);
  return text;
}

function requireMission(records, id) {
  const mission = records.get(id);
  if (!mission) throw new Error('Mission opérationnelle introuvable.');
  if(mission.cloudReadOnly)throw new Error('Sauvegarde OPS en lecture seule.');
  return mission;
}

function requireEditable(mission) {
  if (mission.status === 'Terminée' || mission.status === 'Archivée') {
    throw new Error('Cette mission est en lecture seule.');
  }
}

function requireStatus(mission, expected, action) {
  if (mission.status !== expected) {
    throw new Error(`Transition impossible : ${action} est indisponible au statut ${mission.status}.`);
  }
}

function mockPoint(value) {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'object' || !Number.isFinite(Number(value.x)) || !Number.isFinite(Number(value.y))) {
    throw new Error('Utilisez un point de carte mock avec x et y; aucune coordonnée GPS n’est acceptée.');
  }
  if ('lat' in value || 'lon' in value || 'latitude' in value || 'longitude' in value) {
    throw new Error('Les coordonnées GPS réelles ne sont pas acceptées dans une mission mock.');
  }
  const x = Number(value.x);
  const y = Number(value.y);
  if (x < 0 || x > 100 || y < 0 || y > 100) {
    throw new Error('Le point de carte mock doit rester dans la zone 0–100.');
  }
  return { x, y, space: 'mock-map' };
}

function optionalText(value) {
  const text = String(value ?? '').trim();
  return text || null;
}

export function createOperationalMissionStore({
  idFactory = () => `operational-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  clock = () => Date.now(),
  storage = null,
  rescue = null,
  writer = null,
  onStorageState = () => {},
  onRescueChange = () => {},
  onDiagnostic = null,
  ownerId = null
} = {}) {
  if(!ownerId||rescue?.ownerId!==ownerId)rescue=null;
  const reserve=createOpsReserve(storage);
  const writable=()=>!writer||writer.writable;
  const busy='OPS en lecture seule. Fermez l’autre onglet PISTE puis rechargez cette page.';
  function warning(){
    if(!writable())return busy;
    if(persistenceError)return persistenceError;
    if(reserve.low())return 'Stockage OPS presque plein. Libérez de l’espace sans effacer les données de PISTE.';
    if(writer&&!writer.exclusive)return 'Verrouillage indisponible. Gardez un seul onglet PISTE ouvert.';
    return '';
  }
  let previousNotice='';
  function notify(){
    const message=warning();
    if(message===previousNotice)return;
    previousNotice=message;
    try{onStorageState(message);}catch{}
  }
  function diagnose(code){try{onDiagnostic?.(code);}catch{/* Diagnostics must never block the mission. */}}
  let rescueAttempt=0,recovered=false;
  const records = new Map();
  const persistenceKey=ownerId?'piste-v2-ops-gps:'+ownerId:null;
  let conflict=false,retryNeeded=false,localBlocked=false,lastSaved=null,unconfirmedWrite=null,persistenceError='',cloudBlocked=false;
  const cloudKey=ownerId?'piste-v2-ops-cloud:'+ownerId:null;
  function readCloudCopies(){
    if(!storage)throw Error('Stockage local indisponible.');
    const raw=storage.getItem(cloudKey);
    if(raw==null)return [];
    const saved=JSON.parse(raw);
    if(saved?.version!==1||saved.ownerId!==ownerId||!Array.isArray(saved.missions))
      throw Error('Sauvegardes OPS illisibles. Copies conservées.');
    const seen=new Set();
    for(const row of saved.missions){
      if(row?.cloudReadOnly!==true||row.ownerUserId!==ownerId||row.kind!=='operational'||
         !row.id||seen.has(row.id)||!Number.isSafeInteger(row.cloudRevision))
        throw Error('Copie OPS incompatible. Données conservées.');
      seen.add(row.id);
    }
    return saved.missions.map(unpackOps);
  }
  if(cloudKey&&storage)try{
    for(const row of readCloudCopies())records.set(row.id,normalizeOperationalMission(row));
  }catch{cloudBlocked=true;persistenceError='Sauvegardes OPS distantes illisibles. Originaux conservés.';}

  function readLocal(raw){
    const saved=raw==null?null:JSON.parse(raw);
    if(raw!=null&&(saved?.version!==1||saved.ownerId!==ownerId||!Array.isArray(saved.missions)))throw Error();
    const seen=new Set(),rows=[];
    if(saved?.version===1&&saved.ownerId===ownerId&&Array.isArray(saved.missions))for(const row of saved.missions.map(unpackOps)){
      if(!row||row.kind!=='operational'||row.ownerUserId!==ownerId||!OPERATIONAL_MISSION_STATUSES.includes(row.status)||!Number.isFinite(row.trackingPausedMs)||row.trackingPausedMs<0)continue;if(row.gpsTrack&&(row.gpsOwnerId!==ownerId||!validGpsPose(row.gpsTrack,'ops:'+(row.originalId||row.id),ownerId)))continue;
      const phases={ready:'before',active:'active',paused:'active',stopped:'finished'};
      if(row.gpsTrack&&phases[row.trackingState]!==row.gpsTrack.phase)continue;
      if(typeof row.id!=='string'||!row.id||seen.has(row.id))continue;
      seen.add(row.id);
      const restored=normalizeOperationalMission(row);
      if(['active','paused','ready'].includes(restored.trackingState)){if(restored.gpsTrack)restored.gpsTrack=gapGpsPose(restored.gpsTrack);restored.gpsNeedsResume=true;}
      rows.push(restored);
    }
    if(saved&&seen.size!==saved.missions.length)throw Error();
    return rows;
  }
  if(persistenceKey&&storage)try{
    lastSaved=storage.getItem(persistenceKey)??null;
    let rows=readLocal(lastSaved);
    const copy=writable()?rescue?.take():null;
    if(copy){
      try{
        if(copy.version!==1||copy.ownerId!==ownerId||typeof copy.json!=='string'||!copy.revision)throw Error();
        if(copy.json===lastSaved)void rescue.clear();
        else if(copy.base===lastSaved||lastSaved===null){
          // localStorage can lose its whole recent write batch after a process kill.
          // Normal deletion writes an explicit envelope (even when empty), never null.
          if(copy.base!==null&&typeof copy.base!=='string')throw Error();
          const prior=lastSaved===null?readLocal(copy.base):rows;
          const backup=readLocal(copy.json);
          if(!backup.length||backup.some(row=>row.cloudReadOnly||records.has(row.id))||
             prior.some(row=>!backup.some(candidate=>candidate.id===row.id)))throw Error();
          rows=backup;recovered=true;retryNeeded=true;
          persistenceError='Copie de secours OPS récupérée. Reprenez le GPS si nécessaire.';
        }else throw Error();
      }catch{
        persistenceError='Copie de secours OPS incompatible. Sauvegarde principale conservée.';
        rescue=null;
      }
    }
    for(const row of rows)records.set(row.id,row);
  }catch{localBlocked=true;persistenceError='Sauvegarde OPS locale illisible. Écriture suspendue pour préserver les données. Ne videz pas le stockage.';}
  function requireLocalStorageIntegrity(){if(!writable())throw Error(busy);if(localBlocked)throw Error(persistenceError);}
  let writeFailed=false;
  function persist(allowRescue=true){
    if(!writable())throw Error(busy);
    try{return saveSnapshot(allowRescue);}finally{notify();}
  }
  function saveSnapshot(allowRescue){
    if(!persistenceKey||localBlocked)return;
    const attempt=++rescueAttempt;
    let json;
    retryNeeded=false;
    const missions=[...records.values()].filter(m=>!m.cloudReadOnly&&m.ownerUserId===ownerId);

    try{
      if(!storage)throw Error('Stockage indisponible');
      json=JSON.stringify({version:1,ownerId,missions:missions.map(packOps)});
      // A setItem can succeed while the following verification read fails.
      // Only our exact pending envelope can advance the last confirmed snapshot.
      if(unconfirmedWrite!==null){
        const current=storage.getItem(persistenceKey)??null;
        if(current===unconfirmedWrite){
          lastSaved=current;
          unconfirmedWrite=null;
          personalChanged(ownerId);
        }else if(current===lastSaved){
          unconfirmedWrite=null;
        }else{
          conflict=true;diagnose('conflict');
          persistenceError='Sauvegarde OPS modifiée dans un autre onglet. Modifications en mémoire uniquement. Gardez cette page ouverte.';
          return;
        }
      }
      if(json!==lastSaved){
        // A second tab may have changed the envelope since we last read it.
        if((storage.getItem(persistenceKey)??null)!==lastSaved){
          conflict=true;diagnose('conflict');
          persistenceError='Sauvegarde OPS modifiée dans un autre onglet. Modifications en mémoire uniquement. Gardez cette page ouverte.';
          return;
        }
        if(missions.some(m=>m.gpsTrack&&m.trackingState!=='stopped'))reserve.prepare();
        reserve.write(persistenceKey,json);
        unconfirmedWrite=json;
        if(storage.getItem(persistenceKey)!==json)throw Error('Écriture GPS non confirmée.');
        lastSaved=json;
        unconfirmedWrite=null;
        personalChanged(ownerId);
      }
      conflict=false;
      if(writeFailed){writeFailed=false;diagnose('write_ok');}
      persistenceError='';
      void rescue?.clear();
    }catch{
      retryNeeded=true;
      if(!writeFailed){writeFailed=true;diagnose('write_failed');}
      persistenceError='Sauvegarde locale indisponible · gardez cette page ouverte.';
      if(allowRescue&&rescue&&json){
        rescue.save(lastSaved,json).then(ok=>{
          if(attempt!==rescueAttempt||!retryNeeded)return;
          persistenceError=ok?'Copie de secours OPS enregistrée sur cet appareil. Libérez de l’espace.':
            'Sauvegardes OPS indisponibles. Gardez cette page ouverte et libérez de l’espace.';
          if(ok)personalChanged(ownerId);
          notify();
          onRescueChange(persistenceError,ok);
        }).catch(()=>{});
      }
    }
  }

  const isoNow = () => new Date(clock()).toISOString();

  function trackingElapsedMs(mission, at = clock()) {
    if (!mission.trackingStartedAt) return 0;
    const end = mission.trackingStoppedAt ?? at;
    const openPause = mission.trackingPausedAt === null ? 0 : Math.max(0, end - mission.trackingPausedAt);
    return Math.max(0, end - mission.trackingStartedAt - mission.trackingPausedMs - openPause);
  }

  function appendJournal(mission, kind, { elapsedMs = trackingElapsedMs(mission), pointSequence = null, eventId = null } = {}) {
    if(mission.gpsTrack&&['tracking_started','tracking_paused','tracking_resumed','tracking_stopped'].includes(kind))diagnose(kind);
    const sequence = mission.journal.length + 1;
    mission.journal.push({
      id: `${mission.id}-journal-${sequence}`,
      sequence,
      kind,
      elapsedMs,
      timeLabel: mission.gpsTrack ? isoNow() : mission.trackingStartedAt === null ? 'Avant départ · simulation' : formatSimulationTime(elapsedMs),
      ...(pointSequence === null ? {} : { pointSequence }),
      ...(eventId === null ? {} : { eventId })
    });
  }

  function startTracking(id, { lastKnownPoint } = {}) {
    const mission = getMutable(id);
    requireStatus(mission, 'Brouillon', 'Commencer le pistage');
    if (mission.trackingState !== 'ready') throw new Error('Le suivi ne peut être démarré qu’une seule fois.');
    mission.lastKnownPoint = mockPoint(lastKnownPoint);
    const trackingStartedAt = clock();
    mission.status = 'En cours';
    mission.trackingState = 'active';
    mission.startedAt = new Date(trackingStartedAt).toISOString();
    mission.trackingStartedAt = trackingStartedAt;
    if(mission.gpsTrack)mission.gpsTrack=startGpsPose(mission.gpsTrack,trackingStartedAt);
    mission.time.trackingStartedAt = trackingStartedAt;
    const ageReference = resolveTrackAgeReference(mission.time, trackingStartedAt);
    mission.time.trackAgeAtStart = ageReference
      ? { ...calculateTrackAge(ageReference.at, trackingStartedAt, ageReference.source), provenance: 'calculated' }
      : null;
    if (mission.time.trackAgeAtStart) mission.provenance['time.trackAgeAtStart'] = 'calculated';
    else delete mission.provenance['time.trackAgeAtStart'];
    appendJournal(mission, 'tracking_started', { elapsedMs: 0 });
    return snapshot(mission);
  }

  function pauseTracking(id) {
    const mission = getMutable(id);
    requireStatus(mission, 'En cours', 'Mettre le pistage en pause');
    if (mission.trackingState !== 'active') throw new Error('Seul un suivi actif peut être mis en pause.');
    const pausedAt = clock();
    const elapsedMs = trackingElapsedMs(mission, pausedAt);
    mission.trackingPausedAt = pausedAt;
    mission.trackingState = 'paused';
    if(mission.gpsTrack)mission.gpsTrack=gapGpsPose(mission.gpsTrack);
    mission.pauseObservations.push({
      id: `${mission.id}-pause-${mission.pauseObservations.length + 1}`,
      classification: 'manual_pause', detectedAt: pausedAt, endedAt: null, duration: null,
      detectionSource: 'user_action', confirmationState: 'user_confirmed',
      confirmedBy: mission.handler.id, note: null
    });
    appendJournal(mission, 'tracking_paused', { elapsedMs });
    return snapshot(mission);
  }

  function resumeTracking(id, newAttempt=false) {
    const mission = getMutable(id);
    requireStatus(mission, 'En cours', 'Reprendre le pistage');
    if (mission.trackingState !== 'paused' || mission.trackingPausedAt === null) throw new Error('Seul un suivi en pause peut être repris.');
    const resumedAt = clock();
    const elapsedMs = trackingElapsedMs(mission, resumedAt);
    if(newAttempt===true){
      if(!mission.gpsTrack||mission.gpsOwnerId!==ownerId)throw Error('Départ GPS non autorisé.');
      splitAttempt(mission.gpsTrack,resumedAt,elapsedMs,mission.trackingPausedAt);
    }
    mission.trackingPausedMs += Math.max(0, resumedAt - mission.trackingPausedAt);
    mission.time.pauseDurationMs = mission.trackingPausedMs;
    closeManualPause(mission, resumedAt);
    mission.trackingPausedAt = null;
    mission.trackingState = 'active';
    if(mission.gpsTrack)mission.gpsTrack=gapGpsPose(mission.gpsTrack);
    appendJournal(mission, 'tracking_resumed', { elapsedMs });
    return snapshot(mission);
  }

  function stopTracking(id, trackingStoppedAt = clock(), save = true) {
    const mission = getMutable(id);
    requireStatus(mission, 'En cours', 'Arrêter le pistage');
    if (!['active', 'paused'].includes(mission.trackingState)) throw new Error('Le suivi est déjà arrêté.');
    const elapsedMs = trackingElapsedMs(mission, trackingStoppedAt);
    const track=mission.gpsTrack;
    if(track?.departures?.at(-1)?.index===track?.segments.length&&track?.departures?.length){
      const empty=track.departures.pop();
      if(!track.departures.length)delete track.departures;
      track.workEndedAt=empty.end;
    }
    if(track?.departures?.length){
      mission.gpsTrack.activeMs=elapsedMs;
      mission.gpsTrack.workEndedAt??=mission.trackingPausedAt??trackingStoppedAt;
    }
    if (mission.trackingState === 'paused' && mission.trackingPausedAt !== null) {
      mission.trackingPausedMs += Math.max(0, trackingStoppedAt - mission.trackingPausedAt);
      closeManualPause(mission, trackingStoppedAt);
      mission.trackingPausedAt = null;
    }
    mission.trackingStoppedAt = trackingStoppedAt;
    mission.trackingState = 'stopped';
    if(mission.gpsTrack){mission.gpsTrack=finishGpsPose(mission.gpsTrack,trackingStoppedAt);mission.gpsNeedsResume=false;}
    mission.status = 'À compléter';
    mission.fieldClosedAt = new Date(trackingStoppedAt).toISOString();
    mission.time.trackingStoppedAt = trackingStoppedAt;
    mission.time.trackingActiveDurationMs = elapsedMs;
    mission.time.pauseDurationMs = mission.trackingPausedMs;
    const ageReference = resolveTrackAgeReference(mission.time, trackingStoppedAt);
    mission.time.trackAgeAtStop = ageReference
      ? { ...calculateTrackAge(ageReference.at, trackingStoppedAt, ageReference.source), provenance: 'calculated' }
      : null;
    if (mission.time.trackAgeAtStop) mission.provenance['time.trackAgeAtStop'] = 'calculated';
    else delete mission.provenance['time.trackAgeAtStop'];
    const createdAtMs = Date.parse(mission.createdAt);
    mission.time.totalMissionDurationMs = Number.isFinite(createdAtMs) ? Math.max(0, trackingStoppedAt - createdAtMs) : null;
    const lastPoint = mission.trace.at(-1);
    if (lastPoint) lastPoint.isTrackingEnd = true;
    appendJournal(mission, 'tracking_stopped', { elapsedMs });
    appendJournal(mission, 'ready_to_complete', { elapsedMs });
    if (save) return snapshot(mission);
  }

  function snapshot(mission) {
    persist();
    return readSnapshot(mission);
  }
  function readSnapshot(mission) {
    return mission ? { ...clone(mission), trackingElapsedMs: mission.cloudReadOnly?(Number.isFinite(mission.trackingElapsedMs)?mission.trackingElapsedMs:null):trackingElapsedMs(mission) } : null;
  }

  function getMutable(id) {
    requireLocalStorageIntegrity();
    return requireMission(records, id);
  }

  function closeManualPause(mission, endedAt) {
    const pause = [...mission.pauseObservations].reverse().find(item => item.classification === 'manual_pause' && item.endedAt === null);
    if (pause) {
      pause.endedAt = endedAt;
      pause.duration = Math.max(0, endedAt - pause.detectedAt);
    }
  }

  function normalizedEvaluation(current, input, criteria) {
    const next = { ...current };
    for (const [key, raw] of Object.entries(input || {})) {
      if (key === 'comment') {
        next.comment = optionalText(raw);
        continue;
      }
      if (!criteria.includes(key)) throw new Error(`Critère d’évaluation inconnu : ${key}.`);
      if (raw === null || raw === undefined || raw === '') {
        next[key] = null;
        continue;
      }
      const score = Number(raw);
      if (!Number.isInteger(score) || score < 1 || score > 5) throw new Error('Les évaluations utilisent une échelle unique de 1 à 5.');
      next[key] = score;
    }
    return next;
  }

  return Object.freeze({
    // Frequently polled Live decisions need no GPS history or personal data.
    liveHeaders() {
      return Array.from(records.values(),({id,ownerUserId,status,liveSharing})=>({id,ownerUserId,status,liveSharing}));
    },
    list() {
      return [...records.values()].map(readSnapshot);
    },

    get(id) {
      return readSnapshot(records.get(id));
    },

    remove(id,{ownerId:actorId,currentSessionId=''}={}){
      if(!writable())return {ok:false,reason:'storage'};
      const mission=records.get(id);
      if(!mission)return {ok:false,reason:'not-found'};
      const policy=sessionRemovalPolicy(mission,{ownerId:actorId,currentSessionId});
      if(actorId!==ownerId||!policy.canRemoveLocal)return {ok:false,reason:policy.localReason||'owner'};
      if(!mission.cloudReadOnly&&retryNeeded)return {ok:false,reason:'storage'};
      if(mission.cloudReadOnly?cloudBlocked:localBlocked)return {ok:false,reason:'invalid'};
      const key=mission.cloudReadOnly?cloudKey:persistenceKey;
      if(key){
        try{
          if(!storage)throw Error();
          const raw=storage.getItem(key);
          if(!mission.cloudReadOnly&&(raw??null)!==lastSaved)return {ok:false,reason:'invalid'};
          if(raw!=null){
            const data=JSON.parse(raw);
            if(data?.version!==1||data.ownerId!==ownerId||!Array.isArray(data.missions))return {ok:false,reason:'invalid'};
            const target=data.missions.find(m=>m.id===id);
            if(target&&mission.cloudReadOnly&&target.cloudRevision!==mission.cloudRevision)return {ok:false,reason:'invalid'};
            if(target&&target.ownerUserId!==ownerId)return {ok:false,reason:'owner'};
            // Read the latest envelope and remove exactly one ID, preserving other tabs' records.
            const json=JSON.stringify({...data,missions:data.missions.filter(m=>m.id!==id)});
            storage.setItem(key,json);
            if(!mission.cloudReadOnly)lastSaved=json;
          }
        }catch{return {ok:false,reason:'storage'};}
      }
      records.delete(id);return {ok:true};
    },

    // The server archive is authoritative; keep the same local route identity.
    // On quota failure the old disk envelope remains untouched and the archive
    // remains visible in memory, so it can be recovered again on the next sync.
    restoreArchivedLocal(record,id){
      requireLocalStorageIntegrity();
      const r=unpackOpsRecord(validatePersistenceRecord(record)),previous=records.get(id);
      if(!ownerId||!previous||previous.ownerUserId!==ownerId||previous.cloudReadOnly||r.kind!=='ops'||r.deletedAt||r.payload.kind!=='operational'||r.payload.status!=='Archivée'||r.payload.trackingState!=='stopped')throw Error('Archive OPS incompatible.');
      const sourceId=r.payload.originalId||r.payload.id;
      if(sourceId!==(previous.originalId||previous.id)||previous.cloudId&&previous.cloudId!==r.id)throw Error('Identité OPS incompatible.');
      if(r.payload.gpsTrack&&(r.payload.gpsOwnerId!==ownerId||!validGpsPose(r.payload.gpsTrack,'ops:'+sourceId,ownerId)||r.payload.gpsTrack.phase!=='finished'))throw Error('Tracé GPS incompatible.');
      const mission=normalizeOperationalMission({...r.payload,id,originalId:sourceId,ownerUserId:ownerId,cloudReadOnly:false,cloudId:r.id,cloudRevision:r.revision,gpsNeedsResume:false});
      records.set(id,mission);
      persist();
      return readSnapshot(mission);
    },
    restoreCloud(record){
      requireLocalStorageIntegrity();
      const r=unpackOpsRecord(validatePersistenceRecord(record));if(r.kind!=='ops'||r.deletedAt||!ownerId)throw Error('Dossier distant indisponible.');if(cloudBlocked)throw Error(persistenceError);
      const copies=readCloudCopies();
      const saved=copies.find(row=>row.id==='cloud-'+r.id);
      if(saved&&saved.cloudRevision>r.revision)throw Error('Une version plus récente a déjà été restaurée.');
      const prior=records.get('cloud-'+r.id);
      if(prior&&(!prior.cloudReadOnly||prior.cloudRevision>r.revision))
        throw Error('Une version plus récente ou modifiable existe sur cet appareil.');
      const sourceId=r.payload.originalId||r.payload.id;
      if(r.payload.kind!=='operational'||typeof sourceId!=='string'||!sourceId)
        throw Error('Identifiant de mission OPS invalide.');
      if(r.payload.gpsTrack!=null&&(r.payload.gpsOwnerId!==ownerId||
         !validGpsPose(r.payload.gpsTrack,'ops:'+sourceId,ownerId)))
        throw Error('Tracé GPS incompatible. Copie précédente conservée.');
      const mission=normalizeOperationalMission({...r.payload,originalId:r.payload.originalId||r.payload.id,id:'cloud-'+r.id,cloudReadOnly:true,cloudId:r.id,cloudRevision:r.revision,ownerUserId:ownerId,gpsNeedsResume:true});
      if(!OPERATIONAL_MISSION_STATUSES.includes(mission.status))throw Error('Dossier OPS invalide.');const next=copies.filter(m=>m.id!==mission.id);next.push(mission);
      if(!storage)throw Error('Stockage local indisponible.');
      try{storage.setItem(cloudKey,JSON.stringify({version:1,ownerId,missions:next.map(packOps)}));}
      catch(error){
        if(error.name==='QuotaExceededError')throw Error('Espace insuffisant pour restaurer cette OPS. Les copies précédentes sont conservées.');
        throw error;
      }
      records.set(mission.id,mission);return readSnapshot(mission);
    },
    archiveSavedMission(id) {
      const previous = records.get(id);
      if (!ownerId || previous?.ownerUserId !== ownerId || previous.trackingState !== 'stopped' ||
          !['À compléter', 'Terminée'].includes(previous.status)) {
        throw Error('Cette mission OPS ne peut pas être archivée.');
      }
      const mission = previous.cloudReadOnly ? this.reopenSavedMission(id, {keepCompletion: true}) : previous;
      if (mission.status === 'À compléter') this.complete(id);
      return this.archive(id);
    },

    reopenSavedMission(id, {keepCompletion = false} = {}) {
      requireLocalStorageIntegrity();
      const previous = records.get(id);
      if (!ownerId || previous?.ownerUserId !== ownerId || previous.status === 'Archivée') {
        throw Error('Cette mission OPS ne peut pas être reprise.');
      }
      if (!previous.cloudReadOnly && previous.status !== 'Terminée') return snapshot(previous);
      if (previous.cloudReadOnly && cloudBlocked) throw Error(persistenceError);
      const copies=previous.cloudReadOnly?readCloudCopies():null;
      if(copies&&copies.find(row=>row.id===id)?.cloudRevision!==previous.cloudRevision)
        throw Error('Cette copie a changé dans un autre onglet. Actualisez avant de reprendre.');
      const mission = clone(previous);
      mission.trackingPausedMs??=mission.time?.pauseDurationMs??0;
      if(!Number.isFinite(mission.trackingPausedMs)||mission.trackingPausedMs<0)
        throw Error('Temps de pause incompatible. Copie précédente conservée.');
      mission.cloudReadOnly = false;
      mission.liveSharing = false;
      mission.gpsNeedsResume = mission.trackingState === 'ready';
      records.set(id, mission);
      try {
        if (mission.status === 'En cours') {
          const gps = mission.gpsTrack;
          const stopAt = Math.max(
            mission.trackingStartedAt ?? Date.parse(mission.startedAt || mission.createdAt),
            mission.trackingPausedAt ?? 0,
            gps?.segments.at(-1)?.at(-1)?.receivedAt ?? 0,
            gps?.startedAt != null ? gps.startedAt + gps.elapsedMs : 0
          );
          if (!Number.isFinite(stopAt)) throw Error('Heure du dernier enregistrement OPS indisponible.');
          stopTracking(id, stopAt, false);
        } else if (mission.status === 'Terminée' && !keepCompletion) {
          mission.status = 'À compléter';
          mission.completedAt = null;
        }
        if (previous.cloudReadOnly) {
          const otherCopies = copies.filter(row => row.id!==id);
          storage.setItem(cloudKey, JSON.stringify({version: 1, ownerId, missions: otherCopies.map(packOps)}));
        }
        persist(false);
        const reopened = readSnapshot(mission);
        if (persistenceError) throw Error(persistenceError);
        return reopened;
      } catch (error) {
        records.set(id, previous);
        if (previous.cloudReadOnly) {
          try { storage.setItem(cloudKey, JSON.stringify({version: 1, ownerId, missions: copies.map(packOps)})); } catch {}
        }
        throw error;
      }
    },
    createRetrospective({dog,handler,retrospective,address=''}={}){
      const report=normalizeRetrospective(retrospective);if(!report)throw Error('Bilan après intervention requis.');
      const draft=this.createDraft({dog,handler,details:{observations:report.observations},places:{interventionAddress:String(address||'').slice(0,240)}});
      const mission=records.get(draft.id);mission.entryMode='retrospective';mission.liveSharing=false;mission.retrospective=report;mission.gpsTrack=null;mission.status='Archivée';mission.trackingState='stopped';mission.fieldClosedAt=report.finishedAt;mission.completedAt=isoNow();mission.archivedAt=isoNow();mission.provenance.retrospective='user_declared';mission.traceMetadata={sourceType:report.gpx?'gpx_import':null,sourceDevice:null,importType:'after_intervention'};
      mission.journal=[{id:mission.id+'-after',sequence:1,kind:'recorded_after_intervention',elapsedMs:0,timeLabel:report.recordedAt}];
      mission.time.trackingActiveDurationMs=null;mission.time.totalMissionDurationMs=retrospectiveMetrics(report).elapsedMs;
      return snapshot(mission);
    },

    createDraft({ dog, handler, entryMode = 'quick', details = {}, person = {}, time = {}, places = {}, context = {} } = {}) {
      if (!dog?.id) throw new Error('Un chien est requis pour démarrer une mission.');
      if (!handler?.id) throw new Error('Un conducteur mock est requis pour démarrer une mission.');
      const id = requireText(idFactory(), 'identifiant');
      if (records.has(id)) throw new Error('L’identifiant de mission existe déjà.');
      const createdAt = isoNow();
      requireLocalStorageIntegrity();
      const mission = {
        id,
        kind: 'operational',
        ownerUserId: ownerId,
        retrospective:null,
        liveSharing:true,
        status: 'Brouillon',
        trackingState: 'ready',
        dogId: String(dog.id),
        dog: { id: String(dog.id), name: requireText(dog.name, 'nom du chien'), breed: optionalText(dog.breed) },
        handler: { id: String(handler.id), name: requireText(handler.name, 'nom du conducteur') },
        createdAt,
        startedAt: null,
        trackingStartedAt: null,
        trackingStoppedAt: null,
        trackingPausedAt: null,
        trackingPausedMs: 0,
        fieldClosedAt: null,
        completedAt: null,
        archivedAt: null,
        lastKnownPoint: null,
        trace: [],
        events: [],
        journal: [],
        details: {
          searchedPerson: null,
          searchedPersonDescription: null,
          lastKnownDescription: null,
          lastContactAt: null,
          elapsedDelay: null,
          context: null,
          environment: null,
          observations: null,
          result: null,
          notes: null,
          ...details
        },
        entryMode: entryMode === 'prepared' ? 'prepared' : 'quick',
        person,
        time,
        places,
        context,
        gpxAttachment: null,
        weatherDemo: null,
        olfactoryCorridorEnabled: false
      };
      const provenance = {};
      for (const [group, values] of Object.entries({ person, time, places, context, details })) {
        for (const [key, value] of Object.entries(values || {})) if (value !== null && value !== undefined && value !== '') provenance[`${group}.${key}`] = 'manual';
      }
      mission.provenance = provenance;
      const normalized = normalizeOperationalMission(mission);
      records.set(id, normalized);
      return snapshot(normalized);
    },


    enableGps(id,actorId){
      const mission=getMutable(id);
      requireStatus(mission,'Brouillon','Activer le GPS');
      if(!ownerId||actorId!==ownerId)throw Error('Le GPS est réservé à votre mission et votre téléphone.');
      if(mission.gpsTrack)throw Error('Le GPS est déjà activé pour cette mission.');
      if(mission.trace.length)throw Error('Une trace simulée ne peut pas devenir une trace GPS réelle.');
      mission.gpsOwnerId=actorId;mission.gpsTrack=createGpsPose('ops:'+(mission.originalId||id),actorId);mission.gpsNeedsResume=false;
      mission.traceMetadata={sourceType:'phone_gps',sourceDevice:'geolocation',importType:null};mission.provenance.gpsTrack='phone_gps';
      return snapshot(mission);
    },
    appendGpsPoint(id,position){
      const mission=getMutable(id);
      requireStatus(mission,'En cours','Enregistrer un point GPS');
      if(!mission.gpsTrack||mission.gpsOwnerId!==ownerId)throw Error('Enregistrement GPS non autorisé.');
      if(mission.trackingState==='paused')return snapshot(mission);
      if(mission.trackingState!=='active')throw Error('Enregistrement GPS arrêté.');
      const since=mission.pauseObservations.findLast(item=>item.classification==='manual_pause'&&Number.isFinite(item.endedAt))?.endedAt;
      if(since!=null&&position?.timestamp<since)return snapshot(mission);
      mission.gpsTrack=appendGpsFix(mission.gpsTrack,position,clock());return snapshot(mission);
    },
    gapGpsTrack(id){
      const mission=getMutable(id);
      if(mission.gpsTrack&&['Brouillon','En cours'].includes(mission.status)){mission.gpsTrack=gapGpsPose(mission.gpsTrack);mission.gpsNeedsResume=true;}
      return snapshot(mission);
    },
    resumeGps(id,actorId){
      const mission=getMutable(id);
      if(!mission.gpsTrack||mission.gpsOwnerId!==ownerId||actorId!==ownerId||!['Brouillon','En cours'].includes(mission.status))throw Error('Ce GPS ne peut pas être repris.');
      mission.gpsTrack=gapGpsPose(mission.gpsTrack);mission.gpsNeedsResume=false;return snapshot(mission);
    },
    addGpsEvent(id,{type,note,position}={}){
      const mission=getMutable(id);requireStatus(mission,'En cours','Ajouter un repère GPS');
      if(!mission.gpsTrack||mission.gpsOwnerId!==ownerId||!['active','paused'].includes(mission.trackingState)||!OPERATIONAL_EVENT_TYPES.includes(type))throw Error('Repère GPS non autorisé.');
      const at=clock(),fix=normalizeGpsFix(position,at),sequence=mission.events.length+1,reference=resolveTrackAgeReference(mission.time,at);
      const event={id:mission.id+'-event-'+sequence,sequence,type,note:optionalText(note),point:fix?{...fix,space:'wgs84',provenance:'phone_gps'}:null,elapsedMs:trackingElapsedMs(mission),timeLabel:new Date(at).toISOString(),occurredAt:at,trackAge:reference?{...calculateTrackAge(reference.at,at,reference.source),provenance:'calculated'}:null};
      mission.events.push(event);appendJournal(mission,'terrain_event',{eventId:event.id});return snapshot(mission);
    },
    recoveredFromRescue(){return recovered;},
    retryLocalSave(){
      if(!writable()||localBlocked)return;
      if(retryNeeded)persist();
      if(!retryNeeded&&reserve.low())reserve.check();
      notify();
    },
    needsLocalSave(){return retryNeeded||!!unconfirmedWrite||conflict;},
    storageNotice:warning,
    savedCharacters(){return lastSaved?.length||0;},
    persistenceWarning(){return persistenceError;},

    start: startTracking,
    startTracking,
    pauseTracking,
    resumeTracking,
    newDeparture(id){return resumeTracking(id,true);},
    stopTracking: id => stopTracking(id),

    trackingElapsedMs(id, at = clock()) {
      return trackingElapsedMs(requireMission(records,id), at);
    },

    setLiveSharing(id, enabled) {
      const mission=getMutable(id);
      requireEditable(mission);
      if(typeof enabled!=='boolean')throw Error('Choix de partage Live invalide.');
      mission.liveSharing=enabled;
      return snapshot(mission);
    },

    updateDetails(id, patch = {}) {
      const mission = getMutable(id);
      requireEditable(mission);
      for (const [key, value] of Object.entries(patch)) {
        const text = optionalText(value);
        if (DETAIL_FIELDS.has(key)) {
          mission.details[key] = text;
          if (key === 'searchedPerson') mission.person.identity = text;
          if (key === 'searchedPersonDescription') mission.person.description = text;
          if (key === 'lastKnownDescription') mission.places.lastKnownDescription = text;
          if (key === 'lastContactAt') mission.time.lastContactAt = text;
          if (key === 'context') mission.context.circumstances = text;
          if (key === 'environment') { mission.context.environmentType = text; mission.environment.type = text; }
          if (key === 'observations') mission.context.observations = text;
          if (key === 'notes') mission.context.additionalInfo = text;
          if (key === 'result') mission.result = text;
        } else if (PERSON_FIELDS.has(key)) {
          mission.person[key] = text;
          if (key === 'identity') mission.details.searchedPerson = text;
          if (key === 'description') mission.details.searchedPersonDescription = text;
        } else if (TIME_FIELDS.has(key)) {
          mission.time[key] = text;
          if (key === 'lastContactAt') mission.details.lastContactAt = text;
        } else if (PLACE_FIELDS.has(key)) {
          if (key === 'confirmedTrackStart') mission.places[key] = text ? { description: text, point: null, confirmationState: 'user_confirmed', provenance: 'user_confirmed' } : null;
          else mission.places[key] = text;
          if (key === 'lastKnownDescription') mission.details.lastKnownDescription = text;
        } else if (CONTEXT_FIELDS.has(key)) {
          mission.context[key] = text;
          if (key === 'circumstances') mission.details.context = text;
          if (key === 'environmentType') { mission.details.environment = text; mission.environment.type = text; }
          if (key === 'observations') mission.details.observations = text;
          if (key === 'additionalInfo') mission.details.notes = text;
        } else {
          throw new Error(`Champ de mission non modifiable : ${key}.`);
        }
        const provenanceKey=`${PERSON_FIELDS.has(key)?'person':TIME_FIELDS.has(key)?'time':PLACE_FIELDS.has(key)?'places':CONTEXT_FIELDS.has(key)?'context':'details'}.${key}`;
        if (text !== null) mission.provenance[provenanceKey] = key === 'confirmedTrackStart' ? 'user_confirmed' : 'manual';
        else delete mission.provenance[provenanceKey];
      }
      return snapshot(mission);
    },

    recordPauseClassification(id, input = {}) {
      const mission = getMutable(id);
      requireEditable(mission);
      const classification = input.classification;
      if (!OPERATIONAL_PAUSE_CLASSIFICATIONS.includes(classification) || classification === 'manual_pause') {
        throw new Error('Classification d’immobilité automatique invalide.');
      }
      const confirmationState = ['pending', 'confirmed', 'ignored', 'unconfirmed'].includes(input.confirmationState) ? input.confirmationState : 'pending';
      const duration = input.duration === null || input.duration === undefined ? null : Number(input.duration);
      if (duration !== null && (!Number.isFinite(duration) || duration < 0)) throw new Error('La durée d’immobilité doit être positive ou indisponible.');
      mission.pauseObservations.push({
        id: `${mission.id}-pause-${mission.pauseObservations.length + 1}`,
        classification,
        detectedAt: input.detectedAt ?? null,
        endedAt: input.endedAt ?? null,
        duration,
        detectionSource: optionalText(input.detectionSource),
        confirmationState,
        confirmedBy: optionalText(input.confirmedBy),
        note: optionalText(input.note)
      });
      return snapshot(mission);
    },

    saveEvaluation(id, { dog = {}, field = {} } = {}) {
      const mission = getMutable(id);
      requireEditable(mission);
      mission.dogEvaluation = normalizedEvaluation(mission.dogEvaluation, dog, DOG_EVALUATION_CRITERIA);
      mission.fieldEvaluation = normalizedEvaluation(mission.fieldEvaluation, field, FIELD_EVALUATION_CRITERIA);
      mission.provenance.dogEvaluation = 'manual';
      mission.provenance.fieldEvaluation = 'manual';
      return snapshot(mission);
    },

    addProgressPoint(id, point) {
      const mission = getMutable(id);
      if(mission.gpsTrack)throw Error('Les points simulés ne peuvent pas être ajoutés au suivi GPS réel.');
      requireEditable(mission);
      requireStatus(mission, 'En cours', 'Ajouter une progression');
      if (mission.trackingState !== 'active') throw new Error('La progression est suspendue pendant la pause.');
      const normalized = mockPoint(point);
      if (!normalized) throw new Error('Un point de carte mock est requis.');
      const sequence = mission.trace.length + 1;
      const elapsedMs = trackingElapsedMs(mission);
      mission.trace.push({ ...normalized, sequence, role: sequence === 1 ? 'departure' : 'progress', elapsedMs, label: sequence === 1 ? 'Départ' : `Progression ${sequence - 1}` });
      appendJournal(mission, 'progress', { elapsedMs, pointSequence: sequence });
      return snapshot(mission);
    },

    addEvent(id, { type, note, point } = {}) {
      const mission = getMutable(id);
      if(mission.gpsTrack)throw Error('Utilisez un repère GPS réel pour cette mission.');
      requireEditable(mission);
      requireStatus(mission, 'En cours', 'Ajouter un événement');
      if (!['active', 'paused'].includes(mission.trackingState)) throw new Error('Aucun événement ne peut être ajouté après l’arrêt du suivi.');
      if (!OPERATIONAL_EVENT_TYPES.includes(type)) throw new Error('Type d’événement terrain invalide.');
      const normalizedPoint = mockPoint(point);
      const sequence = mission.events.length + 1;
      const elapsedMs = trackingElapsedMs(mission);
      const occurredAt = clock();
      const trackAgeReference = resolveTrackAgeReference(mission.time, occurredAt);
      const event = {
        id: `${mission.id}-event-${sequence}`,
        sequence,
        type,
        note: optionalText(note),
        point: normalizedPoint,
        elapsedMs,
        timeLabel: formatSimulationTime(elapsedMs),
        occurredAt,
        trackAge: trackAgeReference ? { ...calculateTrackAge(trackAgeReference.at, occurredAt, trackAgeReference.source), provenance: 'calculated' } : null
      };
      mission.events.push(event);
      appendJournal(mission, 'terrain_event', { elapsedMs, eventId: event.id });
      return snapshot(mission);
    },

    setCorridorEnabled(id, enabled) {
      const mission = getMutable(id);
      requireEditable(mission);
      if (typeof enabled !== 'boolean') throw new Error('L’état du couloir doit être activé ou désactivé.');
      mission.olfactoryCorridorEnabled = enabled;
      mission.olfactoryCorridor = {
        enabled,
        provenance: enabled ? 'estimated' : null,
        label: enabled ? 'ESTIMÉ · simulation' : null
      };
      if (enabled) mission.provenance.olfactoryCorridor = 'estimated';
      else delete mission.provenance.olfactoryCorridor;
      return snapshot(mission);
    },

    setWeatherDemo(id, enabled) {
      const mission = getMutable(id);
      requireEditable(mission);
      if (typeof enabled !== 'boolean') throw new Error('L’état météo doit être activé ou désactivé.');
      mission.weatherDemo = enabled ? {
        source: 'demo',
        provenance: 'demo',
        label: 'Démonstration · non mesuré',
        wind: 'Ouest · simulation',
        speed: '8 km/h · simulation',
        temperature: '16 °C · simulation'
      } : null;
      if (enabled) mission.provenance.weatherDemo = 'demo';
      else delete mission.provenance.weatherDemo;
      return snapshot(mission);
    },

    attachGpxDemo(id, fixtureId) {
      const mission = getMutable(id);
      requireStatus(mission, 'À compléter', 'Associer un GPX de démonstration');
      const fixture = gpxFixtures.find(item => item.id === fixtureId);
      if (!fixture) throw new Error('Choisissez un GPX de démonstration existant.');
      mission.gpxAttachment = {
        fixtureId: fixture.id,
        fileName: fixture.fileName,
        name: fixture.name,
        provenance: 'fixture',
        metadata: { sourceType: 'external_gps', importType: 'mock_fixture', manufacturer: null, deviceModel: null },
        geometry: null
      };
      mission.traceMetadata = { sourceType: 'gpx_import', sourceDevice: null, importType: 'mock_fixture' };
      mission.provenance.gpxAttachment = 'fixture';
      return snapshot(mission);
    },

    setSourceDevice(id, input = {}) {
      const mission = getMutable(id);
      requireStatus(mission, 'À compléter', 'Enregistrer la provenance de l’appareil');
      const value = key => optionalText(input[key]);
      const sourceType = value('sourceType');
      if (sourceType && !['external_gps', 'phone_gps', 'gpx_import'].includes(sourceType)) throw new Error('Type de source d’appareil inconnu.');
      mission.sourceDevice = {
        manufacturer: value('manufacturer'),
        deviceModel: value('deviceModel'),
        sourceType,
        importType: value('importType')
      };
      mission.provenance.sourceDevice = 'manual';
      return snapshot(mission);
    },

    closeField(id) {
      return stopTracking(id);
    },

    complete(id, {archiveNow=false}={}) {
      const mission = getMutable(id);
      requireStatus(mission, 'À compléter', 'Terminer');
      if (mission.trackingState !== 'stopped') throw new Error('Arrêtez le pistage avant de terminer la mission.');
      // Prepare both journal entries before persisting, without copying the GPS trace.
      const next = archiveNow ? {...mission,journal:[...mission.journal]} : mission;
      next.status = 'Terminée';
      next.completedAt = isoNow();
      appendJournal(next, 'mission_completed');
      if (!archiveNow) return snapshot(next);
      if (mission.cloudReadOnly || !ownerId || mission.ownerUserId !== ownerId) throw Error('Mission OPS non modifiable.');
      next.status = 'Archivée';
      next.archivedAt = isoNow();
      appendJournal(next, 'mission_archived');
      records.set(id,next);
      try {
        persist(false);
        if (persistenceError) throw Error(persistenceError);
      } catch(error) {
        records.set(id,mission);
        throw error;
      }
      return readSnapshot(next);
    },

    archive(id) {
      const mission = getMutable(id);
      requireStatus(mission, 'Terminée', 'Archiver');
      if (mission.trackingState !== 'stopped') throw new Error('Seule une mission terminée dont le suivi est arrêté peut être archivée.');
      mission.status = 'Archivée';
      mission.archivedAt = isoNow();
      appendJournal(mission, 'mission_archived');
      return snapshot(mission);
    },

    clear() {
      records.clear();
    }
  });
}
