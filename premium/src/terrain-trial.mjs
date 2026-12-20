import {createRemoteSession,reduceRemoteSession,projectRemoteSession} from './server/coaching-service.mjs';
import {buildGpsCorridor} from './coaching-corridor-model.mjs';

export function rehearsal(offset=0){
 let now=Date.now()-300000;
 let s=createRemoteSession({id:'trial',owner:{id:'d',name:'Conducteur'},role:'driver',dogName:'Essai',scenario:'external_traceur',mode:'normal',now});
 const send=(type,payload={})=>{s=reduceRemoteSession(s,{userId:'d',type,now,payload});now+=5000};
 const fix=(x,y)=>({timestamp:now,coords:{latitude:48.278+y/111195,longitude:7.421+x/74000,accuracy:3}});
 let sequence=0;
 const move=(x,y,id)=>send('gps-batch',{kind:'search',points:[{...fix(x,y),capturedAt:now,sequence:++sequence,segmentId:id}]});
 send('external-ready');send('start-search',{fix:fix(0,0),segmentId:'one'});
 for(let i=1;i<=12;i++)move(i*8,Math.min(i,6)*6,'one');
 send('pause-search');move(104,36,'one');now+=40000;
 if(offset!=null){
  send('restart-search',{fix:fix(offset,0),segmentId:'two'});
  for(let i=1;i<=10;i++)move(offset+i*6,-i*8,'two');
  send('pause-search');
 }
 const view=projectRemoteSession(s,'d',now);
 const route=view.search.segments[0].map(({latitude,longitude})=>({latitude,longitude}));
 const corridor=buildGpsCorridor({pose:{illustrative:true,segments:[route]},weather:{wind_speed_kmh:9,wind_direction_deg:235,observedAt:now},allowed:true,now});
 return {view,corridor,retry:()=>send('restart-search',{fix:fix(0,0),segmentId:'three'})};
}