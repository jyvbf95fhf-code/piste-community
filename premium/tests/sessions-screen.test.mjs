import test from 'node:test';
import assert from 'node:assert/strict';
import {SessionListScreen,SessionListResults,SessionDetailScreen} from '../src/sessions-screen.mjs';
import {HomeScreen} from '../src/screens.mjs';
import {sessionDetailView,sessionReplayView,resolveConsultationRoute} from '../src/session-views.mjs';
import {SessionReplayScreen} from '../src/session-replay-screen.mjs';
import {createSessionCatalog} from '../src/session-catalog.mjs';
import {mock} from '../src/data.mjs';
import {createCoachingQa} from '../src/coaching-qa.mjs';
import {DebriefScreen} from '../src/coaching-debrief-screen.mjs';

const rows=[
 {id:'active',href:'/coaching/session',kind:'coaching',status:'En cours',modeLabel:'Normal',title:'PC-0001',dogName:'Nox',roleLabel:'Conducteur',date:'Aucune donnée disponible',distance:'Aucune donnée disponible',duration:'Aucune donnée disponible',canResume:true},
 {id:'closed',href:'/sessions/closed',kind:'coaching',status:'Archivée',modeLabel:'Double aveugle',title:'PC-0002',dogName:'Nox',roleLabel:'Conducteur',date:'Aucune donnée disponible',distance:'Aucune donnée disponible',duration:'Aucune donnée disponible'}
];

test('session list shows only the supplied status and keeps active return in Coaching',()=>{
 const html=SessionListScreen(rows,{filter:'Toutes'});
 assert.match(html,/href="\/coaching\/session"/);
 assert.match(html,/aria-pressed="true">Toutes</);
 assert.match(html,/data-session-kind="coaching"/);
 assert.doesNotMatch(html,/data-search=|data-tracer=|prep-map-canvas/);
});

test('session list shows dog filter and a real empty state',()=>{
 assert.match(SessionListScreen(rows,{dogId:'nox',dogName:'Nox'}),/Filtre chien · Nox/);
 assert.match(SessionListScreen([]),/Aucune session ne correspond/);
});

test('Home and Sessions prioritize terrain activity over a newer preparation and drafts',()=>{
 const applying={...rows[0],id:'prepared',phase:'PREPARATION',sortAt:'2026-12-06T10:00:00Z',modeLabel:'Double aveugle',viewerId:'self',
  team:[{id:'self',name:'Moi'},{id:'coach',name:'Gaspard'},{id:'observer',name:'Timothée'},{id:'traceur',name:'Traceur — masqué'},{id:'former',name:'Ancien contact',left:true}]};
 const tracking={...rows[0],id:'ops',kind:'operational',href:'/operational/missions/ops',trackingState:'paused',placeLabel:'Colmar',sortAt:'2026-12-06T09:00:00Z'};
 const draft={...tracking,id:'draft',status:'Brouillon',trackingState:'ready',href:'/operational/missions/draft',sortAt:'2026-12-06T11:00:00Z'};
 const completion={...tracking,id:'aegon',status:'À compléter',trackingState:'stopped',dogName:'Aegon',href:'/operational/missions/aegon'};
 const sessions=[draft,applying,tracking,rows[1],completion];
 const home=HomeScreen(mock.user,sessions);
 assert.match(home,/class="session-resume-count">3</);
 assert.ok(home.indexOf('data-session-resume="ops"')>home.indexOf('class="greeting"'));
 assert.ok(home.indexOf('data-session-resume="ops"')<home.indexOf('class="discovery-hero'));
 assert.match(home,/<details class="session-resume-more" data-session-resume-more>/);
 assert.match(home,/Colmar/);
 assert.doesNotMatch(home,/\/operational\/missions\/draft/);
 const results=SessionListScreen(sessions);
 assert.ok(results.indexOf('data-session-resume="ops"')<results.indexOf('data-session-resume="prepared"'));
 assert.ok(results.indexOf('data-session-resume="prepared"')<results.indexOf('data-session-resume="aegon"'));
 assert.ok(results.indexOf('data-session-resume="aegon"')<results.indexOf('class="sessions-controls"'));
 assert.match(results,/Coaching avec Gaspard et Timothée/);
 assert.match(results,/Double aveugle/);
 assert.doesNotMatch(results,/Traceur — masqué|Ancien contact/);
 assert.match(results,/href="\/operational\/missions\/aegon\?completion=1"/);
 assert.match(HomeScreen(mock.user,[completion]),/Compléter la mission/);
 assert.match(HomeScreen(mock.user,[{...completion,cloudReadOnly:true}]),/data-ops-edit-saved="aegon" data-ops-open-completion/);
 assert.match(results,/<details class="card sessions-drafts"><summary>Brouillons \(1\)/);
 assert.match(SessionListResults([draft]),/<details class="card sessions-drafts" open>/);
 assert.match(SessionListResults([draft,applying]),/data-session-resume="prepared"/);
});

function terminalRecord(phase='DEBRIEF'){
 const qa=createCoachingQa('normal',mock.user,[{id:'nox',...mock.dog}]);
 qa.search={...qa.search,phase};
 return {session:qa.preparation.session,searchState:qa.search,preparationState:qa.preparation,tracerState:qa.tracer};
}

test('consultation routes parse encoded IDs and reject trailing segments',()=>{
 assert.deepEqual(resolveConsultationRoute('/sessions/mock%2D1/debrief'),{type:'session-debrief',id:'mock-1'});
 assert.deepEqual(resolveConsultationRoute('/sessions'),{type:'session-list'});
 assert.deepEqual(resolveConsultationRoute('/tracks/track-1'),{type:'track-detail',id:'track-1'});
 assert.equal(resolveConsultationRoute('/sessions/mock-1/unknown/extra'),null);
});

test('post-session detail reuses debrief data and is explicitly read-only',()=>{
 const catalog=createSessionCatalog(),record=terminalRecord('ARCHIVED');
 record.session={...record.session,title:'Forêt du matin'};catalog.capture(record);
 const view=sessionDetailView(catalog.get(record.session.id));
 const html=SessionDetailScreen(view);
 assert.equal(view.status,'Archivée');
 assert.equal(view.readOnly,true);
 assert.equal(view.dog.name,'Nox');
 assert.ok(view.participants.length>0);
 assert.match(html,/Forêt du matin/);
 assert.match(html,/Lecture seule/);
 assert.match(html,/href="\/community\/new\?sourceType=session&amp;sourceId=/);
 assert.match(html,/Aucune donnée disponible|Recherche/);
 assert.doesNotMatch(html,/Modifier|Supprimer|data-search=|data-tracer=/);
});

test('session detail presents the creator role with its French product label',()=>{
 const record=terminalRecord('ARCHIVED');
 assert.equal(sessionDetailView(record).creatorRole,'Conducteur');
});

test('active session detail exposes only a return to current Coaching, never spatial layers',()=>{
 const catalog=createSessionCatalog(),record=terminalRecord('SEARCH_RUNNING');
 catalog.capture(record);
 const view=sessionDetailView(catalog.get(record.session.id),{currentSessionId:record.session.id});
 const html=SessionDetailScreen(view);
 assert.equal(view.canResume,true);
 assert.match(html,/href="\/coaching\/session"/);
 assert.doesNotMatch(html,/Partager dans la Communauté/);
 assert.doesNotMatch(html,/prep-map-canvas|data-map-path|data-search=|data-tracer=/);
});

test('historical debrief uses the existing report but suppresses current-session archive controls',()=>{
 const record=terminalRecord('DEBRIEF');
 const html=DebriefScreen(record.searchState,record.preparationState,record.tracerState,{tab:'summary'},{readOnly:true});
 assert.match(html,/Synthèse de session/);
 assert.match(html,/data-debrief-tab="map"/);
 assert.doesNotMatch(html,/data-debrief="archive"/);
});

test('static replay retains model paths but never interprets drawing fixtures as geographic GPS',()=>{
 const record=terminalRecord('DEBRIEF');
 record.tracerState={...record.tracerState,segments:[[{x:65,y:240},{x:95,y:210}]]};
 record.searchState={...record.searchState,layingSegments:record.tracerState.segments,actorId:'self',segments:[[{x:70,y:242},{x:100,y:220}]]};
 const view=sessionReplayView(record);
 const html=SessionReplayScreen(view);
 assert.deepEqual(view.map.paths.map(path=>path.kind).filter(kind=>['pose','search'].includes(kind)),['pose','search']);
 assert.match(html,/data-real-map-reader/);
 assert.match(html,/Fond de carte de contexte uniquement/);
 assert.doesNotMatch(html,/data-map-path=|65[, ]240|70[, ]242/);
 assert.match(html,/Lecture seule/);
});

test('static coaching replay exposes pause timeline and separate active and paused durations',()=>{
 const record=terminalRecord('DEBRIEF');record.searchState={...record.searchState,searchDuration:360,searchActiveDuration:300,searchPausedDuration:60,searchPauseCount:1,searchPauseIntervals:[{pausedAt:'2026-10-07T09:10:00.000Z',resumedAt:'2026-10-07T09:11:00.000Z',durationMs:60_000}],events:[{id:1,type:'SEARCH_PAUSED',phase:'SEARCH_RUNNING',text:'La recherche est en pause',source:'driver',at:'2026-10-07T09:10:00.000Z'},{id:2,type:'SEARCH_RESUMED',phase:'SEARCH_RUNNING',text:'La recherche a repris',source:'driver',at:'2026-10-07T09:11:00.000Z'}]};
 const view=sessionReplayView(record),html=SessionReplayScreen(view);
 assert.equal(view.temporal.searchActiveDuration,300);assert.equal(view.temporal.searchPausedDuration,60);assert.equal(view.temporal.searchPauseCount,1);
 assert.ok(view.events.some(event=>event.type==='SEARCH_PAUSED'));assert.match(html,/Durée active recherche/);assert.match(html,/Durée cumulée des pauses/);assert.match(html,/La recherche est en pause/);assert.match(html,/La recherche a repris/);
});

test('replay unavailable labels do not create fake paths and active sessions cannot replay',()=>{
 const record=terminalRecord('DEBRIEF');
 const view=sessionReplayView(record),html=SessionReplayScreen(view);
 assert.equal(view.map.poseUnavailable,true);
 assert.equal(view.map.paths.some(path=>path.kind==='pose'),false);
 assert.equal(view.map.paths.some(path=>path.kind==='search'),false);
 assert.match(html,/Tracé de pose indisponible/);
 assert.match(html,/Tracé de relève indisponible/);
 assert.equal(sessionReplayView(terminalRecord('SEARCH_RUNNING')),null);
});
