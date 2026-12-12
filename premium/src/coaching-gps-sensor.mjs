import {gpsDelay} from './gps-continuity.mjs';
// Browser capability boundary. No location access until the user's explicit start.
import {normalizeGpsFix,isGpsJump} from './coaching-gps-model.mjs';
export function createGpsSensor({clock=Date.now,canResume=()=>false,verifyResume=null,navigator=globalThis.navigator,document=globalThis.document,onFix=()=>{},onStatus=()=>{},onGap=()=>{}}={}){
 let watchId=null,epoch=0,wake=null,active=false;
 let suspended=null,checking=false,restored=null;
 const alert=()=>{
  if(suspended!==null)return 'GPS interrompu · vérification de la reprise…';
  if(!restored)return '';
  if(restored.end===null)return 'GPS interrompu · nouvelle position attendue';
  return clock()-restored.end<15000?'GPS repris · application masquée '+gpsDelay(restored.hiddenMs):'';
 };
 const stop=()=>{suspended=null;checking=false;restored=null;epoch++;active=false;if(watchId!==null)navigator?.geolocation?.clearWatch(watchId);watchId=null;const lock=wake;wake=null;lock?.release().catch(()=>{});};
 const start=(recovery=null)=>{if(active)return;
  suspended=null;checking=false;restored=recovery;if(document?.visibilityState==='hidden'){onStatus('hidden');return;}if(!navigator?.geolocation){restored=null;onStatus('unsupported');return;}const token=++epoch;active=true;onStatus('acquiring');
  let previous=null;
  try{watchId=navigator.geolocation.watchPosition(position=>{
   if(!active||token!==epoch)return;
   const fix=normalizeGpsFix(position,clock());
   if(fix&&previous&&(fix.timestamp<=previous.timestamp||isGpsJump(previous,fix)))return;
   if(restored&&fix&&fix.timestamp<restored.since)return;
   if(fix&&restored&&restored.end===null)restored.end=clock();
   if(fix)previous=fix;
   // Forward invalid readings so controllers can show accuracy warnings.
   onFix(position);
  },error=>{if(!active||token!==epoch)return;stop();onGap();onStatus(error.code===1?'denied':error.code===3?'stale':'unavailable');},{enableHighAccuracy:true,maximumAge:0,timeout:15000});}catch{stop();onGap();onStatus('unavailable');return;}
  if(navigator.wakeLock?.request)navigator.wakeLock.request('screen').then(lock=>{if(active&&token===epoch){wake=lock;onStatus('wake-active');lock.addEventListener?.('release',()=>{if(wake===lock){wake=null;onStatus('wake-unavailable');}});}else lock.release().catch(()=>{});}).catch(()=>{if(active&&token===epoch)onStatus('wake-unavailable');});else onStatus('wake-unavailable');
 };
 const visibility=async()=>{
  if(document.visibilityState==='hidden'){
   if(checking){epoch++;checking=false;}
   if(!active)return;
   let resume=false;const at=clock();
   try{resume=canResume();}catch{/* Always stop a hidden watch. */}
   stop();
   if(resume)suspended=at;
   onGap();onStatus('hidden');return;
  }
  if(document.visibilityState!=='visible'||suspended===null||checking||active)return;
  const token=epoch,since=clock(),hiddenMs=since-suspended;
  checking=true;
  let ok=false;
  try{ok=canResume()&&(!verifyResume||await verifyResume())&&token===epoch&&canResume();}catch{ok=false;}
  if(token!==epoch||active)return;
  checking=false;
  if(document.visibilityState!=='visible')return;
  suspended=null;
  if(!ok){onStatus('hidden');return;}
  start({since,hiddenMs,end:null});
 };
 document?.addEventListener('visibilitychange',visibility);
 return {start:()=>start(),stop,alert,running:()=>active,destroy(){stop();document?.removeEventListener('visibilitychange',visibility);}};
}
