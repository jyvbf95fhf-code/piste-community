import {gpsReferenceEligible} from './coaching-geographic-reference.mjs';
// Canonical device coordinates, never drawing units or simulated counters.
export const GPS_LIMITS=Object.freeze({accuracyM:30,ageMs:15000,futureMs:5000,gapMs:15000});
const clone=x=>structuredClone(x),finite=Number.isFinite;
export function gpsDistance(a,b){const rad=Math.PI/180,dlat=(b.latitude-a.latitude)*rad,dlon=(b.longitude-a.longitude)*rad,h=Math.sin(dlat/2)**2+Math.cos(a.latitude*rad)*Math.cos(b.latitude*rad)*Math.sin(dlon/2)**2;return 6371000*2*Math.atan2(Math.sqrt(Math.min(1,h)),Math.sqrt(Math.max(0,1-h)));}
// Foot tracking heuristic. Allow both accuracy radii and never bridge a long gap.
export function isGpsJump(previous,fix){
 if(!previous||!fix)return false;
 const dt=fix.timestamp-previous.timestamp;
 return dt>0&&dt<=GPS_LIMITS.gapMs&&gpsDistance(previous,fix)>12*dt/1000+previous.accuracy+fix.accuracy;
}
export function normalizeGpsFix(position,now){const c=position?.coords,t=position?.timestamp;if(!finite(now)||!finite(t)||!finite(c?.latitude)||Math.abs(c.latitude)>90||!finite(c?.longitude)||Math.abs(c.longitude)>180||!finite(c?.accuracy)||c.accuracy<=0||c.accuracy>GPS_LIMITS.accuracyM||now-t>GPS_LIMITS.ageMs||t-now>GPS_LIMITS.futureMs)return null;return {latitude:c.latitude,longitude:c.longitude,accuracy:c.accuracy,timestamp:t,receivedAt:now};}
export function createGpsPose(sessionId,actorId){if(!sessionId||!actorId)throw Error('Session et Traceur requis.');return {version:1,sessionId,actorId,provenance:'device-geolocation',phase:'before',startedAt:null,endedAt:null,elapsedMs:0,distanceM:0,segments:[],gap:true};}
export function startGpsPose(p,now){if(p.phase!=='before'||!finite(now))throw Error('Pose GPS déjà commencée ou figée.');return {...clone(p),phase:'active',startedAt:now,gap:true};}
export function gapGpsPose(p){return p.phase==='active'?{...clone(p),gap:true}:clone(p);}
export function appendGpsFix(p,position,now){if(p.phase!=='active')return clone(p);const fix=normalizeGpsFix(position,now),s=clone(p);s.elapsedMs=Math.max(s.elapsedMs,now-s.startedAt);if(!fix)return {...s,gap:true};const previous=s.segments.at(-1)?.at(-1);if(fix.timestamp<s.startedAt||previous&&fix.timestamp<=previous.timestamp)return s;if(!s.gap&&isGpsJump(previous,fix))return s;if(s.gap||!previous||fix.timestamp-previous.timestamp>GPS_LIMITS.gapMs)s.segments.push([fix]);else{s.distanceM+=gpsDistance(previous,fix);s.segments.at(-1).push(fix);}s.gap=false;return s;}
export function finishGpsPose(p,now,phase='finished'){if(p.phase!=='active'&&p.phase!=='before')return clone(p);if(!['finished','stopped'].includes(phase)||!finite(now))throw Error('Arrêt GPS invalide.');return {...clone(p),phase,endedAt:now,elapsedMs:p.startedAt===null?0:Math.max(p.elapsedMs,now-p.startedAt),gap:true};}
export function validGpsPose(p,sessionId=p?.sessionId,actorId=p?.actorId){try{
 if(p.version!==1||p.provenance!=='device-geolocation'||typeof p.sessionId!=='string'||!p.sessionId||typeof p.actorId!=='string'||!p.actorId||p.sessionId!==sessionId||p.actorId!==actorId||!['before','active','finished','stopped'].includes(p.phase)||typeof p.gap!=='boolean'||!finite(p.elapsedMs)||p.elapsedMs<0||!finite(p.distanceM)||p.distanceM<0||!Array.isArray(p.segments))return false;
 if(p.phase==='before'?(p.startedAt!==null||p.elapsedMs!==0||p.segments.length):p.startedAt!==null&&!finite(p.startedAt))return false;
 if(p.phase==='active'&&p.startedAt===null||['before','active'].includes(p.phase)&&p.endedAt!==null||['finished','stopped'].includes(p.phase)&&(!finite(p.endedAt)||p.startedAt!==null&&p.endedAt<p.startedAt))return false;
 let last=-Infinity,distance=0;for(const segment of p.segments){if(!Array.isArray(segment)||!segment.length)return false;let prev=null;for(const point of segment){if(!normalizeGpsFix({timestamp:point.timestamp,coords:point},point.receivedAt)||point.timestamp<=last||p.startedAt===null||point.timestamp<p.startedAt||p.endedAt!==null&&point.receivedAt>p.endedAt)return false;if(prev){if(point.timestamp-prev.timestamp>GPS_LIMITS.gapMs)return false;distance+=gpsDistance(prev,point);}last=point.timestamp;prev=point;}}return Math.abs(distance-p.distanceM)<.001;
 }catch{return false;}}
export function validGpsTracer(t,p,phase){if(t?.gpsPose===undefined)return true;return validGpsPose(t.gpsPose,p?.session?.id,p?.session?.roles?.traceur)&&p.traceurKind==='internal'&&gpsReferenceEligible(p.session)&&t.segments.length===0&&t.distance===0&&t.cursor===0&&(!['CANCELLED','INTERRUPTED','DEBRIEF','ARCHIVED'].includes(phase)||['finished','stopped'].includes(t.gpsPose.phase))&&(t.phase!=='active'||['active','stopped'].includes(t.gpsPose.phase))&&(!['finished','in_place'].includes(t.phase)||t.gpsPose.phase==='finished');}
