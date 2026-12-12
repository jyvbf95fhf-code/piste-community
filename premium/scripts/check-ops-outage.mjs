// Offline diagnostic. Run manually with node scripts/check-ops-outage.mjs.
// Use an in-memory adapter to isolate the journal and replay protocol from
// IndexedDB serialization, disk quotas, and cloud throughput.
import assert from 'node:assert/strict';
import {createPersistenceJournal} from '../src/persistence-journal.mjs';
import {createPersistenceSync} from '../src/persistence-sync.mjs';
import {outageSnapshot} from '../tests/fixtures/ops-outage.mjs';

const start=1760000000000,ownerId=crypto.randomUUID();
const ops=n=>outageSnapshot(ownerId,start,n);
let data;
const storage={update(_,f){return data=f(data);}};
const open=()=>createPersistenceJournal({ownerId,storage});
const journal=open();
for(let i=30;i<=7200;i+=30){
 await journal.stageChanged(ops(i));
 if([1800,3600,7200].includes(i)) console.log({seconds:i,commands:data.commands.length,queueBytes:Buffer.byteLength(JSON.stringify(data.commands)),latestBytes:Buffer.byteLength(JSON.stringify(data.commands.at(-1)))});
}
// The first checkpoint stays replayable and the latest one contains all fixes.
assert.equal(data.commands.length,2);
assert.ok(Buffer.byteLength(JSON.stringify(data.commands))<1000000);
const expected=ops(7200).payload,acks=new Map(),midpoint=Math.ceil(data.commands.length/2);
let latest,replayed=0,interrupted=false;
const repository={async put(command){
 if(acks.has(command.commandId)){
  replayed++;assert.equal(latest.revision,acks.get(command.commandId));
  assert.deepEqual(command.payload,latest.payload);
  return latest;
 }
 assert.equal(command.expectedRevision,acks.size);
 latest={schemaVersion:1,kind:'ops',id:command.id,revision:acks.size+1,updatedAt:new Date(start+7200000).toISOString(),deletedAt:null,payload:JSON.parse(JSON.stringify(command.payload))};
 acks.set(command.commandId,latest.revision);
 if(!interrupted&&latest.revision===midpoint){
  interrupted=true;throw Error('response lost after commit');
 }
 return latest;
}};
await assert.rejects(createPersistenceSync({ownerId,journal,repository}).flush(),/response lost/);
const restarted=open();
await createPersistenceSync({ownerId,journal:restarted,repository}).flush();
assert.deepEqual(await restarted.pending(),[]);
assert.equal(replayed,1);
assert.deepEqual(latest.payload.gpsTrack,expected.gpsTrack);
assert.deepEqual(latest.payload.journal,expected.journal);
console.log({accepted:acks.size,replayed,remaining:data.commands.length,points:latest.payload.gpsTrack.segments.flat().length});
