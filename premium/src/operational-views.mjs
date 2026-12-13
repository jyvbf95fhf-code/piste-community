import {formatTrackAge} from './coaching-time.mjs';
import {retrospectiveMetrics} from './operational-retrospective.mjs';
const recordedTrackAgeLabel = age => {
  const minutes = age?.totalMinutes ?? (Number.isFinite(age?.elapsedMs) ? Math.floor(age.elapsedMs / 60_000) : null);
  return Number.isFinite(minutes) && minutes > 0 ? formatTrackAge(minutes * 60) : age?.label || null;
};
const encode = value => encodeURIComponent(value);
const decode = value => {
  try {
    const id = decodeURIComponent(value);
    return id && !id.includes('/') ? id : null;
  } catch {
    return null;
  }
};

import { calculateTrackAge, resolveTrackAgeReference } from './operational-time.mjs';
import { operationalAnalysisProjection } from './operational-data.mjs';

const terminal = status => status === 'Terminée' || status === 'Archivée';
const unavailable = 'Aucune donnée disponible';

export function resolveOperationalRoute(pathname) {
  const path = String(pathname || '').replace(/\/+$/, '') || '/';
  if (path === '/operational') return { type: 'entry' };
  if (path === '/operational/new') return { type: 'new' };
  if (path === '/operational/after') return { type: 'after' };
  if (path === '/operational/prepare') return { type: 'prepared' };
  const match = path.match(/^\/operational\/missions\/([^/]+)(?:\/(replay))?$/);
  if (!match) return null;
  const missionId = decode(match[1]);
  if (!missionId) return null;
  return { type: match[2] === 'replay' ? 'replay' : 'mission', missionId };
}

export function previousOperationalDraft(mission, now = new Date()) {
  if (!mission?.createdAt) return null;
  if (mission.status === 'En cours' && ['active','paused'].includes(mission.trackingState)) {
    const last = mission.trackingPausedAt ?? mission.gpsTrack?.segments?.at(-1)?.at(-1)?.timestamp ?? mission.trackingStartedAt;
    if (!Number.isFinite(last) || now.getTime()-last < 6*3600000) return null;
    return {resume:true,last,date:new Date(last).toLocaleString('fr-FR',{dateStyle:'medium',timeStyle:'short'}),
      place:mission.places?.interventionCommune || mission.places?.interventionAddress || 'Commune non renseignée'};
  }
  if (mission.status !== 'Brouillon') return null;
  const created = new Date(mission.createdAt);
  if (!Number.isFinite(created.getTime()) || created.toDateString() === now.toDateString()) return null;
  const date = created.toLocaleDateString('fr-FR', {day:'numeric', month:'long', year:'numeric'});
  const place = mission.places?.interventionCommune || mission.places?.interventionAddress || 'Commune non renseignée';
  return {date, place};
}

export function operationalMissionView(mission, { dogs = [] } = {}) {
  if (!mission || mission.kind !== 'operational') return null;
  const currentDog = dogs.find(dog => dog.id === mission.dogId);
  const finalized = terminal(mission.status);
  const active = mission.status === 'En cours';
  const draft = mission.status === 'Brouillon';
  const toComplete = mission.status === 'À compléter';
  const trackingState = mission.trackingState || (draft ? 'ready' : 'stopped');
  const trackingLabel = ({ ready: 'Prêt', active: 'Suivi actif', paused: 'Suivi en pause', stopped: 'Suivi arrêté' })[trackingState];
  const trackingElapsedMs = Number.isFinite(mission.trackingElapsedMs) ? mission.trackingElapsedMs : 0;
  const corridorEnabled = mission.olfactoryCorridorEnabled === true;
  const time = structuredClone(mission.time || {});
  if (time.trackAgeAtStart) time.trackAgeAtStart.label = recordedTrackAgeLabel(time.trackAgeAtStart);
  const ageReference = resolveTrackAgeReference(time);
  time.trackAgePreview = ageReference ? calculateTrackAge(ageReference.at, Date.now(), ageReference.source) : null;
  const trace = structuredClone(mission.trace || []);
  const events = structuredClone(mission.events || []);
  const journal = structuredClone(mission.journal || []);
  const timeline = journal.map(entry => ({
    ...entry,
    point: entry.pointSequence ? trace.find(point => point.sequence === entry.pointSequence) || null : null,
    event: entry.eventId ? events.find(event => event.id === entry.eventId) || null : null
  }));

  return {
    id: mission.id,
    kind: mission.kind,
    status: mission.status,
    trackingState,
    trackingLabel,
    trackingElapsedMs,
    retrospective:mission.retrospective?structuredClone(mission.retrospective):null,
    gpsTrack: mission.gpsTrack ? structuredClone(mission.gpsTrack) : null,
    readOnly: finalized,
    title: `Mission terrain · ${currentDog?.name || mission.dog?.name || unavailable}`,
    dogId: mission.dogId || null,
    dogName: currentDog?.name || mission.dog?.name || unavailable,
    dogBreed: currentDog?.breed || mission.dog?.breed || null,
    handlerName: mission.handler?.name || unavailable,
    handler: mission.handler ? structuredClone(mission.handler) : null,
    createdAt: mission.createdAt || null,
    entryMode: mission.entryMode || 'quick',
    time,
    lastKnownPoint: mission.lastKnownPoint ? structuredClone(mission.lastKnownPoint) : null,
    progress: trace,
    events,
    journal,
    timeline,
    details: structuredClone(mission.details || {}),
    result: mission.result ?? mission.details?.result ?? null,
    person: structuredClone(mission.person || {}),
    context: structuredClone(mission.context || {}),
    places: structuredClone(mission.places || {}),
    dogEvaluation: structuredClone(mission.dogEvaluation || {}),
    fieldEvaluation: structuredClone(mission.fieldEvaluation || {}),
    pauseObservations: structuredClone(mission.pauseObservations || []),
    sourceDevice: structuredClone(mission.sourceDevice || null),
    provenance: structuredClone(mission.provenance || {}),
    analysisContract: operationalAnalysisProjection(mission),
    gpxAttachment: mission.gpxAttachment ? structuredClone(mission.gpxAttachment) : null,
    weatherDemo: mission.weatherDemo ? structuredClone(mission.weatherDemo) : null,
    distance: mission.retrospective?retrospectiveMetrics(mission.retrospective).distanceM:mission.gpsTrack?.distanceM ?? null,
    duration: mission.retrospective?retrospectiveMetrics(mission.retrospective).elapsedMs:mission.gpsTrack ? mission.trackingElapsedMs ?? mission.time?.trackingActiveDurationMs ?? 0 : null,
    weatherLabel: mission.weatherDemo ? 'Démonstration · non mesuré' : unavailable,
    corridor: {
      enabled: corridorEnabled,
      label: corridorEnabled ? 'ESTIMÉ · simulation' : null
    },
    weatherDemo: mission.weatherDemo ? structuredClone(mission.weatherDemo) : null,
    canStart: draft,
    canAddProgress: active && trackingState === 'active' && !mission.gpsTrack,
    canAddEvent: active && ['active', 'paused'].includes(trackingState),
    canPause: active && trackingState === 'active',
    canResume: active && trackingState === 'paused',
    canStop: active && ['active', 'paused'].includes(trackingState),
    canCloseField: active && ['active', 'paused'].includes(trackingState),
    canComplete: toComplete,
    canArchive: mission.status === 'Terminée' && trackingState === 'stopped',
    canEditDetails: !finalized,
    canToggleCorridor: !finalized,
    canReplay: finalized
  };
}

export function operationalReplayView(mission) {
  if (!mission || mission.kind !== 'operational' || !terminal(mission.status)&&!mission.cloudReadOnly) return null;
  const corridorEnabled = mission.olfactoryCorridorEnabled === true;
  const trace = structuredClone(mission.trace || []);
  const events = structuredClone(mission.events || []);
  const journal = structuredClone(mission.journal || []);
  const timeline = journal.map(entry => ({
    ...entry,
    point: entry.pointSequence ? trace.find(point => point.sequence === entry.pointSequence) || null : null,
    event: entry.eventId ? events.find(event => event.id === entry.eventId) || null : null
  }));
  return {
    id: mission.id,
    kind: 'operational',
    title: `Mission terrain · ${mission.dog?.name || unavailable}`,
    status: mission.status,
    trackingState: mission.trackingState || 'stopped',
    trackingElapsedMs: Number.isFinite(mission.trackingElapsedMs) ? mission.trackingElapsedMs : 0,
    retrospective:mission.retrospective?structuredClone(mission.retrospective):null,
    gpsTrack: mission.gpsTrack ? structuredClone(mission.gpsTrack) : null,
    readOnly: true,
    entryMode: mission.entryMode || 'quick',
    time: structuredClone(mission.time || {}),
    places: structuredClone(mission.places || {}),
    person: structuredClone(mission.person || {}),
    context: structuredClone(mission.context || {}),
    dogEvaluation: structuredClone(mission.dogEvaluation || {}),
    fieldEvaluation: structuredClone(mission.fieldEvaluation || {}),
    pauseObservations: structuredClone(mission.pauseObservations || []),
    sourceDevice: structuredClone(mission.sourceDevice || null),
    provenance: structuredClone(mission.provenance || {}),
    analysisContract: operationalAnalysisProjection(mission),
    dog: mission.dog ? structuredClone(mission.dog) : null,
    handler: mission.handler ? structuredClone(mission.handler) : null,
    details: structuredClone(mission.details || {}),
    result: mission.result ?? mission.details?.result ?? null,
    lastKnownPoint: mission.lastKnownPoint ? structuredClone(mission.lastKnownPoint) : null,
    trace,
    events,
    journal,
    timeline,
    gpxAttachment: mission.gpxAttachment ? structuredClone(mission.gpxAttachment) : null,
    distance: mission.retrospective?retrospectiveMetrics(mission.retrospective).distanceM:mission.gpsTrack?.distanceM ?? null,
    duration: mission.retrospective?retrospectiveMetrics(mission.retrospective).elapsedMs:mission.gpsTrack ? mission.trackingElapsedMs ?? mission.time?.trackingActiveDurationMs ?? 0 : null,
    weather: mission.weatherDemo ? { ...structuredClone(mission.weatherDemo), label: 'Démonstration · non mesuré' } : null,
    olfactoryCorridor: corridorEnabled
      ? { enabled: true, label: 'ESTIMÉ · simulation', geometry: 'mock-overlay' }
      : null
  };
}

export function operationalSessionRows(missions = []) {
  return (missions || []).filter(mission => mission?.kind === 'operational').map(mission => {
    const finalized = terminal(mission.status);
    const encodedId = encode(mission.id);
    return {
      id: mission.id,
      kind: 'operational',
      provenance: mission.retrospective?'Mission ajoutée après intervention':'Mission opérationnelle',
      href: finalized ? `/sessions/${encodedId}` : `/operational/missions/${encodedId}`,
      replayHref: finalized ? `/sessions/${encodedId}/replay` : null,
      title: `Mission terrain · ${mission.dog?.name || unavailable}`,
      status: mission.status,
      trackingState: mission.trackingState || null,
      cloudReadOnly: mission.cloudReadOnly === true,
      placeLabel: mission.places?.interventionCommune || '',
      trackingLabel: mission.trackingState === 'paused' ? 'Suivi en pause' : null,
      dogId: mission.dogId || null,
      dogName: mission.dog?.name || unavailable,
      modeLabel: 'Mission opérationnelle',
      roleLabel: mission.handler?.name ? `Conducteur · ${mission.handler.name}` : 'Conducteur',
      sortAt:mission.retrospective?Date.parse(mission.retrospective.interventionDate+'T00:00:00Z'):Date.parse(mission.createdAt||''),
      date: mission.retrospective?.interventionDate || mission.createdAt || unavailable,
      trackAge: recordedTrackAgeLabel(mission.time?.trackAgeAtStart),
      distance: mission.retrospective?retrospectiveMetrics(mission.retrospective).distanceM:mission.gpsTrack?.distanceM ?? null,
      duration: mission.retrospective?(retrospectiveMetrics(mission.retrospective).elapsedMs===null?null:Math.floor(retrospectiveMetrics(mission.retrospective).elapsedMs/60000)+' min écoulées · '+(retrospectiveMetrics(mission.retrospective).timeSource==='gpx'?'GPX':'déclarées')):Number.isFinite(mission.time?.trackingActiveDurationMs) ? `${Math.floor(mission.time.trackingActiveDurationMs / 60_000)} min${mission.gpsTrack?'':' · simulation'}` : null,
      canResume: false,
      readOnly: finalized
    };
  });
}
