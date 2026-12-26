import {createHoldToUnlockController} from './operational-lock.mjs';

// A completed OPS hold has a short visual transition before returning to the map.
export function mountSessionUnlockGestures({
  document, window, searchLocked, unlockSearch, unlockTerrain, onDiagnostic=()=>{},
  schedule = setTimeout, cancelSchedule = clearTimeout
}) {
  function note(code){try{onDiagnostic(code);}catch{}}
  const holds = new Map();
  let transition = null;

  function cancel(kind) {
    if(holds.get(kind)?.controller.cancel()&&kind==='terrain')note('unlock_cancel');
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
    if (!search && transition !== null) return;
    if(holds.has(kind)){
      if(search||event.isPrimary!==true)return;
      cancel(kind);
    }
    const missionId = search ? null : control.closest('[data-operational-mission-id]')?.dataset.operationalMissionId;
    if(!search){
      note('unlock_press');
      try{control.setPointerCapture(event.pointerId);}catch{}
    }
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
        const copy=control.querySelector('[data-operational-unlock-copy]');if(copy)copy.textContent='Déverrouillage…';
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

  function backup(event){
    const button=event.target.closest?.('[data-ops-emergency]');
    if(!button)return;
    const id=button.closest('[data-operational-mission-id]')?.dataset.operationalMissionId;
    if(!id)return;
    event.preventDefault();event.stopPropagation();
    if(window.confirm('Déverrouiller et revenir à la carte sans arrêter le pistage ?')){
      reset();note('unlock_backup');unlockTerrain(id);
    }
  }
  function visibility() {
    if (document.visibilityState === 'hidden') cancelPresses();
  }
  const listeners = [
    [document, 'click', backup], [document, 'pointerdown', down], [document, 'pointerup', end],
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
