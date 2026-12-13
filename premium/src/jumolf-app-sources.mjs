import {debriefView} from './coaching-session-flow.mjs';
import {buildAccountAnalysisSources} from './account-analysis-sources.mjs';

// SVG coordinates belong only to local demonstrations.
function parsePath(path) {
  if (!path) return [];
  const points = [];
  for (const [, x, y] of String(path).matchAll(/[ML]\s*(-?[\d.]+)\s+(-?[\d.]+)/g)) {
    if (Number.isFinite(Number(x)) && Number.isFinite(Number(y))) {
      points.push({x: Number(x), y: Number(y)});
    }
  }
  return points;
}

export function demoSessions(records, reportFor = debriefView) {
  const sessions = [];
  for (const {session, searchState, preparationState, tracerState} of records) {
    if (tracerState?.gpsPose || searchState?.gpsSearch ||
        !['DEBRIEF', 'ARCHIVED'].includes(searchState?.phase)) continue;
    const report = reportFor(searchState, preparationState, tracerState);
    if (!report?.map) continue;
    const paths = report.map.paths || [];
    const traceFor = kind => paths.filter(path => path.kind === kind).flatMap(path => parsePath(path.d));
    const reference = traceFor('reference');
    const {dog, status, searchDistance, searchSeconds} = report.summary ?? {};
    const age = report.temporal?.trackAgeAtSearchStart;
    sessions.push({
      id: session.id, kind: 'coaching', title: session.code || session.title || 'Session terminée',
      status: status || searchState.phase,
      dog: dog ? {id: dog.id, name: dog.name, breed: dog.breed} : null,
      dogId: dog?.id || null, terrain: session.terrain || null,
      trace: traceFor('search'), referenceTrace: reference.length ? reference : null,
      events: (report.events || []).map(event => ({
        type: event.text || event.type, timestamp: event.at || null
      })),
      metrics: {
        ...(Number.isFinite(searchDistance) ? {distanceM: searchDistance} : {}),
        ...(Number.isFinite(searchSeconds) ? {durationSeconds: searchSeconds} : {})
      },
      trackAge: Number.isFinite(age) ? {seconds: age, provenance: 'calculated'} : null,
      provenance: {trace: 'calculated', referenceTrace: 'calculated', distance: 'calculated'}
    });
  }
  return sessions;
}

// Read current stores for every request. Never retain a previous account's dataset.
export function readJumolfSources({
  assurance, ownerId, localOwnerId, tracksOwnerId, dogsStore, sessionCatalog,
  trackLibrary, operationalStore, sharedIndex, sharedOptions, opsWeather
}) {
  if (assurance !== 'supabase-auth') {
    const sessions = demoSessions(sessionCatalog.list());
    const operational = operationalStore.list().map(m => ({
      ...m, trackingElapsedMs: operationalStore.trackingElapsedMs(m.id)
    }));
    return {dogs: dogsStore.list(), sessions, tracks: trackLibrary.list(), operational};
  }

  const raw = buildAccountAnalysisSources({
    ownerId, localOwnerId, sharedOwnerId: sharedIndex?.ownerId, tracksOwnerId,
    dogs: dogsStore.list(), coachingRecords: sessionCatalog.list(),
    sharedSessions: sharedIndex?.list() || [], dogIds: sharedOptions().dogIds,
    operationalMissions: operationalStore.list().map(m => ({
      ...m, trackingElapsedMs: m.cloudReadOnly ? m.trackingElapsedMs : operationalStore.trackingElapsedMs(m.id)
    })),
    tracks: trackLibrary.list(), weatherForMission: m => opsWeather.snapshot(m)
  });
  raw.sessions = raw.sessions.map(row => ({
    ...row, searchOutcome: sharedIndex?.outcome(row.id.replace(/^coaching:/, ''))
  }));
  raw.operational = raw.operational.map(row => {
    const id = row.id.replace(/^ops:/, '');
    const mission = operationalStore.get(id);
    const shared = sharedIndex?.outcome('ops:' + (mission?.originalId || id));
    return {...row, searchOutcome: shared || mission?.retrospective?.searchOutcome || null};
  });
  return raw;
}
