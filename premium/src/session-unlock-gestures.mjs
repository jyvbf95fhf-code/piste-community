import {createHoldToUnlockController} from './operational-lock.mjs';

// A completed OPS hold has a short visual transition before returning to the map.
export function mountSessionUnlockGestures({
  document, window, searchLocked, unlockSearch, unlockTerrain,
  schedule = setTimeout, cancelSchedule = clearTimeout
}) {
  const holds = new Map();
  let transition = null;

  function cancel(kind) {
    holds.get(kind)?.controller.cancel();
    holds.delete(kind);
  }

  function cancelPresses() {
    cancel('search');
    cancel('terrain');
  }

  function reset() {
    cancelPresses();
    if (transition !== null) cancelSchedule(transition);
    transition = null;
  }

  function down(event) {
    if (event.button !== 0) return;
    const search = event.target.closest?.('[data-search-unlock]');
    const control = search || event.target.closest?.('[data-operational-unlock]');
    if (!control) return;
    event.preventDefault();
    const kind = search ? 'search' : 'terrain';
    if (holds.has(kind) || (!search && transition !== null)) return;
    const missionId = search ? null : control.closest('[data-operational-mission-id]')?.dataset.operationalMissionId;
    control.dataset.holdActive = 'true';
    if (!search) control.classList.remove('is-unlocking');
    const controller = createHoldToUnlockController({
      durationMs: 2000, schedule, cancelSchedule,
      onProgress(value) {
        if (value) return;
        control.removeAttribute('data-hold-active');
        if (!search) control.classList.remove('is-unlocking');
      },
      onUnlock() {
        holds.delete(kind);
        if (search) return unlockSearch();
        control.disabled = true;
        control.classList.add('is-unlocking');
        control.querySelector('[data-operational-unlock-copy]').textContent = 'Déverrouillage…';
        transition = schedule(() => {
          transition = null;
          unlockTerrain(missionId);
        }, 300);
      }
    });
    holds.set(kind, {controller, pointerId: event.pointerId});
    controller.press();
  }

  function end(event) {
    for (const [kind, hold] of holds) {
      if (hold.pointerId !== event.pointerId) continue;
      cancel(kind);
      if (event.type === 'pointerup' && kind === 'search' && searchLocked()) {
        const feedback = document.querySelector('.search-unlock-feedback');
        if (feedback) feedback.textContent = 'Maintenez le bouton pendant 2 secondes pour déverrouiller.';
      }
    }
  }

  function visibility() {
    if (document.visibilityState === 'hidden') cancelPresses();
  }
  const listeners = [
    [document, 'pointerdown', down], [document, 'pointerup', end],
    [document, 'pointercancel', end], [document, 'visibilitychange', visibility],
    [window, 'blur', cancelPresses], [window, 'pagehide', cancelPresses]
  ];
  for (const [target, type, fn] of listeners) target.addEventListener(type, fn);
  return {
    reset,
    cancelSearch: () => cancel('search'),
    dispose() {
      reset();
      for (const [target, type, fn] of listeners) target.removeEventListener(type, fn);
    }
  };
}
