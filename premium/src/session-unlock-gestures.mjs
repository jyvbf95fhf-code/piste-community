import {createHoldToUnlockController} from './operational-lock.mjs';

// OPS requires a continuous hold, release, then a separate confirmation.
export function mountSessionUnlockGestures({
  document, window, searchLocked, unlockSearch, unlockTerrain, onDiagnostic=()=>{},
  schedule = setTimeout, cancelSchedule = clearTimeout
}) {
  function note(code){try{onDiagnostic(code);}catch{}}
  const holds = new Map();
  function cancel(kind) {
    const hold=holds.get(kind);
    if(!hold)return;
    holds.delete(kind);
    hold.controller.cancel();
    if(kind==='terrain'){hold.restore();note('unlock_cancel');}
  }
  function reset(){cancel('search');cancel('terrain');}
  function down(event){
    if(event.button!==0)return;
    const search=event.target.closest?.('[data-search-unlock]');
    const backup=!search&&event.target.closest?.('[data-ops-emergency]');
    const control=search||backup||event.target.closest?.('[data-operational-unlock]');
    if(!control)return;
    event.preventDefault();
    const kind=search?'search':'terrain';
    if(holds.has(kind)){
      if(search)return;
      cancel(kind);
    }
    if(!search&&event.isPrimary===false)return;
    const missionId=!search&&control.closest('[data-operational-mission-id]')?.dataset.operationalMissionId;
    if(!search&&!missionId)return;
    const copy=search?null:control.querySelector('[data-operational-unlock-copy]');
    const original=copy?.textContent;
    const hold={pointerId:event.pointerId,started:event.timeStamp,missionId,backup,control,ready:false,
      restore(){
        control.removeAttribute('data-hold-active');
        if(copy)copy.textContent=original;
      }
    };
    if(!search){
      note('unlock_press');
      try{control.setPointerCapture(event.pointerId);}catch{}
      if(copy)copy.textContent='Maintenez encore…';
    }
    control.dataset.holdActive='true';
    hold.controller=createHoldToUnlockController({
      durationMs:2000,schedule,cancelSchedule,
      onProgress(value){if(!value&&search)hold.restore();},
      onUnlock(){
        if(holds.get(kind)!==hold)return;
        if(search){holds.delete(kind);return unlockSearch();}
        hold.ready=true;
        if(copy)copy.textContent='Relâchez pour confirmer';
      }
    });
    holds.set(kind,hold);
    hold.controller.press();
  }
  function outside(hold,event){
    const r=hold.control.getBoundingClientRect?.();
    return r&&(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom);
  }
  function move(event){
    const hold=holds.get('terrain');
    if(hold&&hold.pointerId===event.pointerId&&outside(hold,event))cancel('terrain');
  }
  function end(event){
    for(const [kind,hold] of holds){
      if(hold.pointerId!==event.pointerId)continue;
      if(kind==='search'){
        cancel(kind);
        if(event.type==='pointerup'&&searchLocked()){
          const feedback=document.querySelector('.search-unlock-feedback');
          if(feedback)feedback.textContent='Maintenez le bouton pendant 2 secondes pour déverrouiller.';
        }
        continue;
      }
      const elapsed=event.timeStamp-hold.started;
      if(event.type!=='pointerup'||!hold.ready||elapsed<2000||outside(hold,event)||
          document.visibilityState==='hidden'||!hold.control.isConnected){
        cancel(kind);continue;
      }
      holds.delete(kind);hold.restore();
      const message=hold.backup?'Confirmer le déverrouillage de secours et revenir à la carte ?':'Confirmer le déverrouillage et revenir à la carte ?';
      if(!window.confirm(message)||!hold.control.isConnected||document.visibilityState==='hidden'){
        note('unlock_cancel');return;
      }
      if(hold.backup)note('unlock_backup');
      unlockTerrain(hold.missionId);
    }
  }
  function visibility(){if(document.visibilityState==='hidden')reset();}
  function lost(event){
    if(holds.get('terrain')?.pointerId===event.pointerId)cancel('terrain');
  }
  const listeners=[
    [document,'pointerdown',down],[document,'pointermove',move],[document,'pointerup',end],
    [document,'pointercancel',end],[document,'lostpointercapture',lost],
    [document,'visibilitychange',visibility],[window,'blur',reset],[window,'pagehide',reset]
  ];
  for(const [target,type,fn] of listeners)target.addEventListener(type,fn);
  return {reset,cancelSearch:()=>cancel('search'),dispose(){
    reset();for(const [target,type,fn] of listeners)target.removeEventListener(type,fn);
  }};
}
