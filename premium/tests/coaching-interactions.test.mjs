import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './coaching-exit-fixtures.mjs';
import {createCoachingExitActions} from '../src/coaching-exit-actions.mjs';
import {mountCoachingPanelKeys} from '../src/coaching-panel-keys.mjs';

function setup(phase = 'PREPARATION') {
  const state = {
    current: fixture({phase}), route: '/coaching/session', locked: false, qa: false,
    notices: [], saves: [], writes: [], historyOk: true, conflict: false
  };
  state.user = {participantId: state.current.session.creatorParticipantId};
  const document = {
    body: {append(node) { state.dialog = node; }},
    createElement() {
      const fields = {};
      return Object.assign(new EventTarget(), {
        querySelector(key) { return fields[key] ??= {value: '  test  '}; },
        showModal() { this.open = true; },
        close() { this.open = false; this.dispatchEvent(new Event('close')); },
        remove() { this.removed = true; }
      });
    }
  };
  const actions = createCoachingExitActions({
    document, route: () => state.route, ready: () => !!state.current, locked: () => state.locked,
    snapshot: () => state.current, actor: () => state.user, isQa: () => state.qa,
    storage: () => ({
      ownerId: 'owner', records: [],
      sessionStore: {
        save(owner, value) {
          state.writes.push(value);
          return state.conflict ? {ok:false, reason:'conflict'} : {ok:true};
        },
        clear() { state.cleared = true; return {ok:true}; }
      },
      historyStorage: {check: () => ({ok:true}), save: () => ({ok:state.historyOk})}
    }),
    apply(next) { state.current = next; actions.invalidate(); },
    home() { state.home = true; actions.invalidate(); },
    reportSave(ok, retry) { state.saves.push([ok, retry]); },
    notify(message) { state.notices.push(message); }
  });
  return Object.assign(state, actions, {
    confirm() { state.dialog.querySelector('[data-exit-confirm]').onclick(); }
  });
}

test('Cancel commits before clearing and dismissing closes without a write', () => {
  const s = setup();
  assert.match(s.menu(), /data-session-exit="cancel"/);
  s.submit('cancel');
  s.dialog.querySelector('[data-exit-cancel]').onclick();
  assert.equal(s.dialog.removed, true);
  assert.equal(s.writes.length, 0);
  s.submit('cancel');
  s.confirm();
  assert.equal(s.current.searchState.phase, 'CANCELLED');
  assert.equal(s.cleared, true);
  assert.deepEqual(s.saves, [[true,false]]);
});

test('Interrupted session retries the same action after history write fails', () => {
  const s = setup('LAYING');
  s.historyOk = false;
  s.submit('interrupt');
  s.confirm();
  assert.equal(s.current.searchState.phase, 'INTERRUPTED');
  assert.equal(s.cleared, undefined);
  s.historyOk = true;
  s.submit('retry');
  assert.deepEqual(s.saves, [[false,false],[true,true]]);
  assert.deepEqual(s.writes[0].session.control.actions, s.writes[1].session.control.actions);
  assert.equal(s.cleared, true);
});

test('Another tab winning the write keeps the session open', () => {
  const s = setup();
  s.conflict = true;
  s.submit('cancel');
  s.confirm();
  assert.match(s.notices[0], /autre onglet/);
  assert.equal(s.current.searchState.phase, 'PREPARATION');
  assert.equal(s.saves.length, 0);
  assert.equal(s.dialog.removed, true);
});

for (const change of ['route','lock','session','actor','epoch']) {
  test('Pending confirmation is rejected after change of ' + change, () => {
    const s = setup();
    s.submit('cancel');
    if (change === 'route') s.route = '/';
    if (change === 'lock') s.locked = true;
    if (change === 'session') s.current = fixture({phase:'LAYING'});
    if (change === 'actor') s.user = null;
    if (change === 'epoch') s.invalidate();
    s.confirm();
    assert.equal(s.writes.length, 0);
    assert.equal(s.notices.length, 1);
    assert.equal(s.dialog.removed, true);
  });
}

test('QA participant leaves individually without writing an archive', () => {
  const s = setup();
  s.route = '/qa/coaching';
  s.qa = true;
  s.user = {participantId:s.current.preparationState.team.find(p => p.id !== s.user.participantId).id};
  s.submit('cancel');
  assert.equal(s.dialog, undefined);
  s.submit('leave');
  s.confirm();
  assert.equal(s.current.session.control.departures.length, 1);
  assert.equal(s.writes.length, 0);
});

test('Locked home is inert, unlocked home never persists a closure', () => {
  const s = setup();
  s.locked = true;
  assert.equal(s.menu(), '');
  s.submit('home');
  assert.equal(s.home, undefined);
  s.locked = false;
  s.submit('home');
  assert.equal(s.home, true);
  assert.equal(s.writes.length, 0);
});

for (const [selector, trigger, field] of [
  ['.tracer-sheet','[data-tracer="messages"]','messagesOpen'],
  ['.tracer-dev','[data-tracer="dev"]','devOpen'],
  ['.search-confirm','[data-search="finish"]','confirmFinish'],
  ['.search-dev','[data-search="dev"]','devOpen']
]) {
  test(selector + ' wraps Tab and restores focus after Escape', () => {
    const document = new EventTarget();
    const node = () => ({focus() { document.activeElement = this; }});
    const first = node(), last = node(), button = node();
    const panel = {contains: n => [first,last].includes(n), querySelectorAll: () => [first,last]};
    const tracer = selector.startsWith('.tracer');
    const ui = {[field]:true};
    const nodes = {[selector]:panel, [trigger]:button, '.tracer-terrain':tracer};
    document.querySelector = key => nodes[key];
    let renders = 0;
    const stop = mountCoachingPanelKeys({document, getTracer:() => tracer ? ui : {},
      getSearch:() => tracer ? {} : ui, render:() => renders++});
    function press(key, shiftKey = false) {
      const event = Object.assign(new Event('keydown',{cancelable:true}), {key,shiftKey});
      document.dispatchEvent(event);
      return event.defaultPrevented;
    }
    assert.equal(press('Tab'), true);
    assert.equal(document.activeElement, first);
    assert.equal(press('Tab'), false);
    press('Tab',true);
    assert.equal(document.activeElement, last);
    press('Tab');
    assert.equal(document.activeElement, first);
    press('Escape');
    assert.equal(document.activeElement, button);
    assert.equal(ui[field], false);
    assert.equal(renders, 1);
    stop();
    ui[field] = true;
    press('Escape');
    assert.equal(renders, 1);
  });
}
