import {preparePersistenceCandidate} from '../../src/persistence-domain-adapters.mjs';
import {createGpsPose,startGpsPose,gpsDistance} from '../../src/coaching-gps-model.mjs';

export function outageSnapshot(ownerId,start,count){
 const id='outage',gpsTrack=startGpsPose(createGpsPose('ops:'+id,ownerId),start);
 for(let i=0;i<count;i++){
  const timestamp=start+i*1000,pt={latitude:48+i/1e5,longitude:7+i/2e5,accuracy:4,timestamp,receivedAt:timestamp};
  if(i===0||i===3600)gpsTrack.segments.push([]);
  const s=gpsTrack.segments.at(-1);
  if(s.length)gpsTrack.distanceM+=gpsDistance(s.at(-1),pt);
  s.push(pt);
 }
 gpsTrack.elapsedMs=count*1000;gpsTrack.gap=false;
 return preparePersistenceCandidate({kind:'ops',localId:id,value:{id,kind:'operational',status:'En cours',trackingState:'active',gpsOwnerId:ownerId,gpsTrack,journal:[{sequence:1,kind:'start'}]}},{ownerId});
}
