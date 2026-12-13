import test from 'node:test';
import assert from 'node:assert/strict';
import {createOpsRefreshGate} from '../src/ops-connectivity.mjs';
import {createPisteAccount} from '../src/piste-account-auth.mjs';
import {COACHING_REMOTE} from '../src/coaching-remote-config.mjs';

test('OPS reconnects once after overlapping signals, never queues periodic polls',()=>{
 const gate=createOpsRefreshGate();
 assert.equal(gate.enter(false),true);
 for(let i=0;i<20;i++)assert.equal(gate.enter(false),false);
 assert.equal(gate.leave(),false);
 assert.equal(gate.enter(true),true);
 for(let i=0;i<20;i++)assert.equal(gate.enter(true),false);
 assert.equal(gate.leave(),true);
 assert.equal(gate.enter(true),true);
 assert.equal(gate.leave(),false);
});

function account(getUser,loadProfile){
 const auth={getUser,onAuthStateChange:()=>({})};
 return createPisteAccount({client:{supabaseUrl:COACHING_REMOTE.url,auth},loadProfile});
}
test('OPS never unlocks a session on transient network failures',async()=>{
 for(const error of [{status:503},{name:'AuthRetryableFetchError'},new TypeError('fetch failed')]){
  const auth=account(async()=>({error}));
  await assert.rejects(auth.initialize({reportUnavailable:true}),{unavailable:true});
  assert.equal(auth.getSession().authenticated,false);
  assert.equal((await auth.initialize()).authenticated,false);
 }
});
test('OPS preserves signed-out and denied access without a reconnect loop',async()=>{
 for(const error of [{status:401},{status:403},{name:'AuthSessionMissingError',status:400}]){
  const auth=account(async()=>({error}));
  assert.equal((await auth.initialize({reportUnavailable:true})).authenticated,false);
 }
 const auth=account(async()=>({data:{user:{id:'qa'}}}),async()=>{throw {status:403};});
 assert.equal((await auth.initialize({reportUnavailable:true})).access,'pending');
});
test('OPS profile retry verifies the identity again and rejects another profile',async()=>{
 let count=0;
 const auth=account(async()=>({data:{user:{id:'qa'+(++count)}}}),async()=>{
  if(count===1)throw {unavailable:true};
  return {id:'qa1'};
 });
 await assert.rejects(auth.initialize({reportUnavailable:true}),{unavailable:true});
 await assert.rejects(auth.initialize({reportUnavailable:true}),/impossible/);
 assert.equal(count,2);
 assert.equal(auth.getSession().authenticated,false);
});
