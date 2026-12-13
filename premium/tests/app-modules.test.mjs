import test from 'node:test';
import assert from 'node:assert/strict';
import {mountSyncLifecycle} from '../src/app-sync-lifecycle.mjs';
import {demoSessions, readJumolfSources} from '../src/jumolf-app-sources.mjs';

function setup() {
  const timers = new Map(), calls = [];
  const window = Object.assign(new EventTarget(), {
    setInterval(fn, ms) { timers.set(ms, fn); return ms; },
    clearInterval(ms) { timers.delete(ms); }
  });
  const document = Object.assign(new EventTarget(), {visibilityState: 'visible'});
  const navigator = {onLine: true};
  let time = 20_000, account;
  const switchTo = id => {
    account = {
      schedule: options => calls.push([id, 'save', options]),
      cycle: options => calls.push([id, 'sync', options])
    };
  };
  switchTo('first');
  const stop = mountSyncLifecycle({
    window, document, navigator, now: () => time, getAccount: () => account,
    refreshCatalog: force => calls.push(['catalog', force]),
    reconcileAccount: () => calls.push(['reconcile'])
  });
  function fire(name) {
    (name === 'visibilitychange' ? document : window).dispatchEvent(new Event(name));
  }
  return {timers, calls, document, navigator, switchTo, stop, fire, advance: ms => time += ms};
}

test('Foreground burst coalesces both pulls up to the exact 15 s boundary', () => {
  const s = setup();
  for (const event of ['focus','pageshow','visibilitychange','online']) s.fire(event);
  s.advance(14999);
  s.fire('focus');
  assert.deepEqual(s.calls, [['catalog',true],['reconcile'],['first','sync',{forcePull:true}]]);
  s.advance(1);
  s.switchTo('second');
  s.fire('visibilitychange');
  assert.deepEqual(s.calls.slice(3), [['catalog',true],['reconcile'],['second','sync',{forcePull:true}]]);
});

test('Hidden and offline returns do not consume the next eligible refresh', () => {
  const s = setup();
  s.document.visibilityState = 'hidden';
  s.fire('focus');
  for (const tick of s.timers.values()) tick();
  s.document.visibilityState = 'visible';
  s.navigator.onLine = false;
  s.fire('pageshow');
  assert.deepEqual(s.calls, []);
  s.fire('offline');
  s.fire('piste:personal-change');
  assert.deepEqual(s.calls, [['first','sync',undefined],['first','save',{changed:true}]]);
  s.navigator.onLine = true;
  s.fire('online');
  assert.equal(s.calls.length, 5);
});

test('Routine ticks stay unforced and dispose removes listeners and timers', () => {
  const s = setup();
  s.timers.get(15000)();
  s.timers.get(30000)();
  s.stop();
  s.stop();
  for (const event of ['focus','pageshow','online','visibilitychange','offline','piste:personal-change']) s.fire(event);
  assert.equal(s.timers.size, 0);
  assert.deepEqual(s.calls, [['first','sync',undefined],['catalog',undefined]]);
});

test('Demo projection keeps zero values, valid SVG points and skips GPS or active sessions', () => {
  const record = {session:{id:'d'},searchState:{phase:'ARCHIVED'}};
  const rows = demoSessions([record, {...record,tracerState:{gpsPose:{}}},
    {...record,searchState:{phase:'DEBRIEF',gpsSearch:{}}}, {...record,searchState:{phase:'ACTIVE'}}],
    () => ({map:{paths:[{kind:'search',d:'M0 1 L.. 2 L-2.5 3'}, {kind:'reference',d:'M2 3'}]},
      summary:{searchDistance:0,searchSeconds:0},temporal:{trackAgeAtSearchStart:0}}));
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0].trace, [{x:0,y:1},{x:-2.5,y:3}]);
  assert.deepEqual(rows[0].referenceTrace, [{x:2,y:3}]);
  assert.deepEqual(rows[0].metrics, {distanceM:0,durationSeconds:0});
  assert.equal(rows[0].trackAge.seconds, 0);
});

test('Shared analysis is rebuilt for the active account and demo skips shared stores', () => {
  const empty = {list: () => []};
  const pose = {segments:[[{latitude:48,longitude:7}]],provenance:'device-geolocation'};
  const context = {
    assurance:'supabase-auth', ownerId:'a', dogsStore:empty, sessionCatalog:empty,
    trackLibrary:empty, operationalStore:empty, sharedOptions: () => ({}),
    sharedIndex:{ownerId:'a', list:() => [{id:'one',phase:'DEBRIEF',pose,search:pose}],
      outcome:id => id === 'one' ? 'found' : null}
  };
  assert.equal(readJumolfSources(context).sessions[0].searchOutcome, 'found');
  assert.deepEqual(readJumolfSources({...context,ownerId:'b'}).sessions, []);
  assert.deepEqual(readJumolfSources({...context,assurance:'mock',sharedOptions:null}).sessions, []);
});
