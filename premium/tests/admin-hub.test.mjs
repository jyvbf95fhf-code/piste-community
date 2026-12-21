import test from 'node:test';
import assert from 'node:assert/strict';
import {makeCampaign,adminHub} from '../src/server/admin-hub.mjs';
import {MobileAdmin} from '../src/admin-mobile.mjs';
import {createRemoteAdminStore} from '../src/admin-remote-store.mjs';
import '../src/admin-hub-ui.mjs';

const one={count:1,max_uses:10,duration:'7_days',confirmed:true,label:'Club',custom:'GRAMAT2027'};
test('Individual, shared and 50 distinct one-use codes, never store plaintext',async()=>{
 const x=await makeCampaign(one);
 assert.deepEqual(x.secrets,[one.custom]);
 assert.equal(JSON.stringify(x.items).includes(one.custom),false);
 const batch=await makeCampaign({...one,custom:'',count:50,duration:'6_months'});
 assert.equal(new Set(batch.secrets).size,50);
 assert.ok(batch.items.every(i=>i.max_uses===1&&i.code_hash.length===64));
 for(const p of [{confirmed:false},{count:25},{custom:'bad'},{count:500}])await assert.rejects(makeCampaign({...one,...p}));
});
test('Repeated request never reveals a replacement secret or sends twice',async()=>{
 const admin={rpc:async()=>({data:{duplicate:true}})};
 const run=(op,payload)=>adminHub(admin,'owner',{op,payload},{notify:()=>assert.fail()},()=>assert.fail());
 assert.deepEqual(await run('campaign',one),{duplicate:true});
 assert.deepEqual(await run('announce',{audience:'one',push:true}),{duplicate:true});
 await assert.rejects(run('failure',{}));
});
test('In-app broadcasts and scheduled notices never call immediate push',async()=>{
 let sent=0;
 const run=(audience,count)=>adminHub({rpc:async()=>({data:{count}})},'owner',{op:'announce',payload:{audience,push:true,target:'a'}},{notify:()=>sent++},()=>{});
 await run('one',null);await run('premium',1);await run('all',1);assert.equal(sent,0);
 await run('one',1);assert.equal(sent,1);
});
test('Admin tools render data safely and do not invent missing indicators',()=>{
 const d={members:[],navigation:[],summary:{},hub:{sampled:new Date().toISOString(),groups:[{id:'a',name:'<script>',ids:[],seats:8}]}};
 for(const tool of ['bulk','campaign','groups','announce','health']){
  const html=MobileAdmin({type:'dashboard',path:'/admin',query:{tool}},d);
  assert.match(html,/data-hub="/);assert.ok(!html.includes('<script>'));
  assert.match(MobileAdmin({type:'dashboard',query:{tool}},{...d,hub:null}),/indisponible/);
 }
});
test('No requests allowed from a non-owner',async()=>{
 const store=createRemoteAdminStore({actor:()=>({user_id:'x',assurance:'supabase-auth',admin_role:'admin',permissions:{admin:true}}),call:()=>assert.fail()});
 await assert.rejects(store.hub('campaign',one));
});
test('Offline admin demo boots with no external data',async()=>{
 const app={innerHTML:''};
 globalThis.document={getElementById:()=>app,addEventListener(){},querySelector(){return null;}};
 globalThis.location={hash:''};globalThis.window={addEventListener(){}};
 globalThis.MutationObserver=class{observe(){}};
 const saved=globalThis.setInterval;globalThis.setInterval=()=>{};
 try{
  await import('../src/admin-sandbox.mjs');
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(app.innerHTML,/Droits groupés/);
  assert.match(app.innerHTML,/Campagnes/);
 }finally{globalThis.setInterval=saved;}
});


test('Member OPS breakdown preserves the total and supports older snapshots',async()=>{
 const {face}=await import('../src/admin-tools.mjs');
 const render=totals=>face({display_name:'QA',totals});
 assert.match(render([3,2,0,2]),/3 Coaching · 2 OPS réalisées<br>0 archivées · 2 à compléter/);
 assert.match(render([0,4,1,2]),/4 OPS réalisées<br>1 archivée · 2 à compléter/);
 assert.doesNotMatch(render([0,1]),/undefined|à compléter/);
 assert.doesNotMatch(render(null),/OPS/);
});
