import {retrospectivePoints} from './operational-retrospective.mjs';
import {resolveTrackAgeReference} from './operational-time.mjs';
import {MapShell} from './map-shell.mjs';
export function OperationalMap(view,{fullscreen=false}={}){
 if(!view||view.kind!=='operational'&&!view.id)return '';
 if(view.retrospective)return MapShell({geographicRoute:retrospectivePoints(view.retrospective)},{postSession:true,fullscreen});
 if(view.gpsTrack){
  const reference=resolveTrackAgeReference(view.time);
  const speedPauses=['finished','stopped'].includes(view.gpsTrack.phase)&&view.trackingState==='stopped'
   ?(view.pauseObservations||[]).filter(pause=>pause.classification==='manual_pause'&&Number.isFinite(pause.detectedAt))
    .map(pause=>({at:pause.detectedAt,duration:pause.duration})).sort((a,b)=>a.at-b.at)
   :null;
  return MapShell({gpsSearch:view.gpsTrack,events:view.events||[],synthetic:view.synthetic,corridorContext:{basis:'ops-recorded-path',weather:view.weatherSnapshot?.weather??view.weatherSnapshot,referenceAt:reference?new Date(reference.at).toISOString():''}},{postSession:true,fullscreen,speedPauses});
 }
 return MapShell({trace:view.progress||view.trace||[],events:view.events||[],showStart:false},{operational:{missionId:view.id}});
}
