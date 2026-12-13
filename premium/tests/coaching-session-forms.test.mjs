import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './coaching-exit-fixtures.mjs';
import {simulate} from '../src/coaching-preparation.mjs';
import {createCoachingSessionForms} from '../src/coaching-session-forms.mjs';

function setup(role, phase = 'PREPARATION') {
  const {preparationState, searchState, tracerState} = fixture({phase});
  const state = {
    route: '/coaching/session', preparation: simulate(preparationState, {viewerRole:role}),
    search: searchState, tracer: tracerState, searchUI: {}, preparationUI: {}, tracerUI: {},
    debriefUI: {tab:'notes'}, effects: []
  };
  const handlers = createCoachingSessionForms({
    read: () => state,
    setSearch: next => state.search = next,
    setTracer: next => state.tracer = next,
    setPreparationUI: next => state.preparationUI = next,
    setDebriefUI: next => state.debriefUI = next,
    render: focus => state.effects.push(['render',focus]),
    focus: selector => state.effects.push(['focus',selector]),
    confirmDialog: options => state.dialog = options,
    references: Object.fromEntries(['response','assignment','delegation','tracer'].map(key =>
      [key, form => state.effects.push([key,form.dataset.authorId])]))
  });
  const dataset = {
    authorId: state.preparation.viewerId, sessionId: state.preparation.session.id,
    revision:'0', beneficiaryId: state.preparation.session.roles.coach
  };
  function submit(name, value = '', patch = {}) {
    let count = 0;
    const event = {
      target: {
        matches: selector => selector === '[data-' + name + ']',
        dataset: {...dataset,...patch}, elements: {reply:{value},note:{value}}
      },
      preventDefault() { count++; }
    };
    const handled = handlers.submitReference(event) || handlers.submitSession(event);
    assert.equal(count, handled ? 1 : 0);
    return handled;
  }
  return Object.assign(state, {submit, dataset,
    coach: (action, text) => handlers.clickCoach({dataset:{...dataset,coachMessage:action,text}}),
    archive: (debrief, revision = '0') => handlers.archive({dataset:{...dataset,debrief,revision}})
  });
}

test('Four reference forms dispatch once and unrelated forms pass through', () => {
  const s = setup('traceur');
  for (const name of ['reference-response','reference-assignment','reference-delegation','tracer-reference']) {
    assert.equal(s.submit(name), true);
  }
  assert.equal(s.submit('ops-time-form'), false);
  assert.equal(s.submit('jumolf-form'), false);
  assert.deepEqual(s.effects, ['response','assignment','delegation','tracer'].map(k => [k,s.dataset.authorId]));
});

for (const [role, target] of [['traceur','tracer'],['coach','coach'],['driver','search']]) {
  test(role + ' reply is attributed once and focus follows render', () => {
    const s = setup(role);
    if (role === 'coach') s.coach('open');
    if (role === 'driver') s.searchUI.messagesOpen = true;
    const count = s.tracer.messages.length;
    assert.equal(s.submit(target + '-reply','  reçu  '),true);
    assert.equal(s.tracer.messages.length,count+1);
    const message = s.tracer.messages.at(-1);
    assert.equal(message.participantId,s.dataset.authorId);
    assert.equal(message.sessionId,s.dataset.sessionId);
    assert.equal(message.text,'reçu');
    assert.deepEqual(s.effects.slice(-2),[['render',undefined],['focus','#'+target+'-reply']]);
    s.submit(target + '-reply','x'.repeat(121));
    assert.equal(s.tracer.messages.length,count+1);
  });
}

test('Coach close prevents a quick reply and stale author cannot reopen', () => {
  const s = setup('coach');
  s.coach('open');
  s.coach('reply','ok');
  assert.equal(s.tracer.messages.at(-1).text,'ok');
  s.coach('close');
  const previous = s.tracer;
  s.coach('reply','refused');
  assert.match(s.preparationUI.messageNotice,/Ouvrez/);
  s.preparation = simulate(s.preparation,{viewerRole:'driver'});
  s.coach('open');
  assert.match(s.preparationUI.messageNotice,/refusée/);
  assert.equal(s.preparationUI.messagesOpen,false);
  assert.equal(s.tracer,previous);
});

test('Driver must have an open, unlocked panel', () => {
  const s = setup('driver','SEARCH_RUNNING');
  const before = s.tracer;
  s.submit('search-reply','no');
  s.searchUI = {messagesOpen:true,locked:true};
  s.submit('search-reply','no');
  assert.equal(s.tracer,before);
  assert.match(s.searchUI.notice,/déverrouillé/);
});

for (const role of ['driver','coach']) {
  test(role + ' note saves once and stale revision keeps draft without overwriting', () => {
    const s = setup(role,'DEBRIEF');
    const name = role + '-debrief-note';
    s.submit(name,'  premier  ');
    const saved = s.search[role+'DebriefNote'];
    assert.equal(saved.text,'premier');
    assert.equal(saved.revision,1);
    s.submit(name,'second');
    assert.equal(s.search[role+'DebriefNote'],saved);
    assert.equal(s.debriefUI.noteDraft.text,'second');
    assert.equal(s.debriefUI.noteDraft.role,role);
    assert.equal(s.debriefUI.tab,'notes');
    s.submit(name,'second',{revision:'1'});
    assert.equal(s.search[role+'DebriefNote'].revision,2);
    assert.equal(s.debriefUI.noteDraft,undefined);
  });
}

test('Different route, author or session cannot save the note', () => {
  const s = setup('driver','DEBRIEF');
  const before = s.search;
  s.submit('driver-debrief-note','draft',{authorId:'other'});
  s.submit('driver-debrief-note','draft',{sessionId:'other'});
  s.route = '/';
  s.submit('driver-debrief-note','draft');
  assert.equal(s.search,before);
  assert.equal(s.debriefUI.noteDraft.text,'draft');
});

test('Archiving checks the current viewer again at confirmation', () => {
  const s = setup('traceur','DEBRIEF');
  s.archive('archive');
  s.preparation = simulate(s.preparation,{viewerRole:'driver'});
  s.dialog.onConfirm();
  assert.equal(s.search.phase,'DEBRIEF');
  assert.match(s.searchUI.notice,/expirée/);
});

test('Grant, reject stale revocation, revoke and archive at the current revision', () => {
  const s = setup('traceur','DEBRIEF');
  s.archive('grant-archive');
  s.dialog.onConfirm();
  assert.equal(s.search.archiveAuthorization.status,'active');
  s.dialog = null;
  s.archive('revoke-archive');
  assert.equal(s.dialog,null);
  s.archive('revoke-archive','1');
  s.dialog.onConfirm();
  assert.equal(s.search.archiveAuthorization.status,'revoked');
  s.archive('archive','2');
  s.dialog.onConfirm();
  assert.equal(s.search.phase,'ARCHIVED');
  assert.deepEqual(s.effects.at(-1),['render',true]);
});
