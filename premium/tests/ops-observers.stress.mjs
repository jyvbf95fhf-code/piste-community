// Simulated polling only, no outbound requests. Timings are local, excluding map and video.
import {createOperationalMissionStore} from '../src/operational-missions.mjs'
import {gpsDistance} from '../src/coaching-gps-model.mjs'
import assert from 'node:assert/strict'
const id=crypto.randomUUID(),ownerId=crypto.randomUUID(),start=1760000000000
let raw,now=start
const storage={getItem:k=>k.startsWith('piste-v2-ops-gps:')?raw??null:null,setItem:(k,v)=>raw=v}
const open=()=>createOperationalMissionStore({storage,ownerId,clock:()=>now,idFactory:()=>id})
let s=open();s.createDraft({dog:{name:'QA',id:'d'},handler:{name:'QA',id:ownerId}});s.enableGps(id,ownerId);s.startTracking(id)
const data=JSON.parse(raw),g=data.missions[0].gpsTrack
const points=Array.from({length:7200},(_,i)=>({latitude:48+i/111195,longitude:7,accuracy:4,timestamp:start+i*1000,receivedAt:start+i*1000}))
g.segments=[points];g.elapsedMs=7200000;g.distanceM=points.slice(1).reduce((sum,p,i)=>sum+gpsDistance(points[i],p),0)
raw=JSON.stringify(data);now+=7200000;s=open();assert.equal(s.get(id).gpsTrack.segments.flat().length,7200)
for(const fn of [()=>s.list(),()=>s.liveHeaders(),()=>[s.get(id),s.get(id)],()=>s.get(id)]){
 const t=performance.now();for(let i=0;i<50;i++)fn();console.log(String(fn),Math.round((performance.now()-t)*100)/100)
}
const sourceVersion='src'
const {createOpsLiveRemote}=await import('../'+sourceVersion+'/ops-live-remote.mjs')
const fixes=points.map((p,i)=>({...p,sequence:i+1,capturedAt:new Date(p.timestamp).toISOString(),segmentId:'one'}))
for(const interval of [5000,30000]){
 let n=0,calls=0,draws=0,received=0;
 const clients=Array.from({length:20},()=>createOpsLiveRemote({ownerId:crypto.randomUUID(),clock:()=>start+1000*n,storage:{getItem:()=>null},onChange:()=>draws++,call:async b=>{
 calls++
 if(b.operation==='list')return [{id,version:n,generation:1}]
 if(b.operation==='read'){const page=fixes.slice(b.after,n);received+=page.length;return {id,generation:1,version:n,lastSequence:n,points:page,lastPositionAt:fixes[n-1].capturedAt}}
 return []
 }}))
 const tick=()=>Promise.all(clients.map(c=>c.refresh({auxiliaryInterval:30000})))
 const t=performance.now()
 for(n=interval/1000;n<=7200;n+=interval/1000)await tick()
 for(const c of clients)assert.equal(c.projection(id).gpsTrack.segments.flat().length,7200)
 assert.equal(received,144000);assert.equal(calls,interval===5000?67200:19200)
 console.log({sourceVersion,interval,received,calls,draws,ms:Math.round(performance.now()-t)})
 for(const client of clients)client.dispose()
}
