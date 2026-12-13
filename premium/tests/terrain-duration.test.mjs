import test from 'node:test';
import assert from 'node:assert/strict';
import {createGpsPose,startGpsPose,appendGpsFix,finishGpsPose,validGpsPose} from '../src/coaching-gps-model.mjs';
import {createCoachingRemoteQueue} from '../src/coaching-remote-queue.mjs';

const origin=Date.UTC(2026,1,1);
function point(second) {
  return {timestamp:origin+second*1000,coords:{latitude:48,longitude:7+second/100000,accuracy:4}};
}

test('12h trace at 10s intervals survives a serialized restart and preserves a real gap',()=>{
  let trace=startGpsPose(createGpsPose('s','t'),origin);
  for(let second=0;second<=43200;second+=10){
    if(second===21600){trace=JSON.parse(JSON.stringify(trace));continue;}
    const fix=point(second);
    trace=appendGpsFix(trace,fix,fix.timestamp);
  }
  trace=finishGpsPose(trace,origin+43200000);
  assert.equal(trace.elapsedMs,43200000);
  assert.deepEqual(trace.segments.map(s=>s.length),[2160,2160]);
  assert.ok(validGpsPose(trace,'s','t'));
});

test('3h offline at 1Hz: restore all 10800 points, retry full local store, acknowledge exact batches',async()=>{
  const disk=new Map();
  let full=false;
  const storage={async update(key,change){
    if(full)throw Error('quota');
    const next=change(disk.get(key)??[]);
    disk.set(key,next);
    return next;
  }};
  const open=()=>createCoachingRemoteQueue({storage,userId:'driver',sessionId:'s'});
  let queue=open();
  for(let second=0;second<10800;second++){
    if(second===5400){
      full=true;
      await assert.rejects(queue.appendPoint('search',point(second)),/quota/);
      full=false;
      await queue.retryLocal();
    }else await queue.appendPoint('search',point(second));
  }
  const batches=await queue.sealPending();
  assert.equal(batches.length,180);
  queue=open();
  assert.deepEqual(await queue.sealPending(),batches);
  assert.deepEqual(batches.flatMap(b=>b.points),Array.from({length:10800},(_,i)=>point(i)));
  for(const batch of batches)await queue.acknowledge(batch.batchId);
  assert.deepEqual(await open().listPending(),[]);
});

test('100 simultaneous logical queues cannot mix points or acknowledgements in shared storage',async()=>{
  const disk=new Map();
  const storage={async update(key,fn){const rows=fn(disk.get(key)??[]);disk.set(key,rows);return rows;}};
  const queues=Array.from({length:100},(_,i)=>createCoachingRemoteQueue({storage,userId:'driver',sessionId:'s'+i}));
  await Promise.all(queues.map(async(q,i)=>{
    for(let n=0;n<61;n++)await q.appendPoint('search',point(i*100+n));
  }));
  assert.equal(disk.size,100);
  await Promise.all(queues.map(async(q,i)=>{
    const rows=await q.sealPending();
    assert.deepEqual(rows.flatMap(r=>r.points),Array.from({length:61},(_,n)=>point(i*100+n)));
    await q.acknowledge(rows[0].batchId);
    assert.deepEqual(await q.listPending(),[rows[1]]);
  }));
});
