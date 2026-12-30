import test from 'node:test';
import assert from 'node:assert/strict';
import video from '../api/coaching-video.mjs';
import {createCoachingHandler} from '../src/server/coaching-http.mjs';
import {COACHING_REMOTE} from '../src/coaching-remote-config.mjs';

test('Vidéo · contrôles groupés avec utilisateurs, serveur et LiveKit simulés',async t=>{
 const id=crypto.randomUUID(),uid=crypto.randomUUID(),owner=crypto.randomUUID();
 const env={VERCEL_ENV:'preview',LIVEKIT_URL:'wss://test.livekit.cloud',LIVEKIT_API_KEY:'fake',LIVEKIT_API_SECRET:'fake',PISTE_VIDEO_PILOT:'1',PISTE_VIDEO_PUBLISHER_ID:uid,PISTE_VIDEO_CONTEXT:'1'};
 const old={...process.env};
 Object.assign(process.env,env);
 t.after(()=>{for(const k in env)if(k in old)process.env[k]=old[k];else delete process.env[k]});
 let premium=true,visible=true,calls=0,auths=0,profiles=0,rooms=0;
 const state={session:{mode:'normal',control:{departures:[]}},members:[{id:uid,role:'observer'}],search:{phase:'SEARCH_RUNNING',gpsSearch:{segments:[[ {latitude:48,longitude:7} ]]}}};
 const admin={
  from(table){return {select(columns){this.columns=columns;return this},eq(){return this},async maybeSingle(){
   if(table==='coaching_remote_users'){profiles++;return {data:{id:uid,enabled:true}}}
   assert.equal(table,'coaching_remote_sessions');assert.ok(this.columns.includes('members:state->members'));
   return {data:{members:state.members,mode:state.session.mode,phase:state.search.phase,departures:state.session.control.departures,liveEndedAt:state.liveEndedAt}};
  }}},
  async rpc(name,args){assert.equal(name,'community_live_sessions');assert.equal(args.p_actor,uid);assert.equal(args.p_session_id,id);return {data:visible?[{id,owner_id:owner,state}]:[]}}
 };
 const authClient={auth:{async getUser(){auths++;return {data:{user:{id:uid,app_metadata:premium?{admin_role:'owner_admin'}:{}}}}}}};
 const handle=createCoachingHandler({admin,authClient,socialLiveEnabled:true});
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  if(String(url).endsWith('/auth/v1/user'))return Response.json({id:uid});
  if(String(url).includes('test.livekit.cloud/')){rooms++;return Response.json({participants:[]})}
  assert.equal(url,COACHING_REMOTE.endpoint);calls++;
  const response=await handle(new Request(url,options));
  const text=await response.text();
  assert.doesNotMatch(text,/latitude|segments|longitude|gpsSearch|members/);
  return new Response(text,{status:response.status});
 });
 async function check(kind='viewer',surface){
  const res={code:200,setHeader(){},status(code){this.code=code;return this},json(body){this.body=body;return this}};
  await video({method:'POST',headers:{authorization:'Bearer test'},body:{kind,sessionId:id,sessionType:'coaching',action:'check',surface}},res);
  return res.code;
 }
 for(const viewers of [10,25,50]){
  calls=auths=profiles=rooms=0;
  for(let i=0;i<3;i++)assert.ok((await Promise.all(Array.from({length:viewers},()=>check()))).every(n=>n===200));
  assert.deepEqual([calls,auths,profiles,rooms],Array(4).fill(viewers*3));
 }
 assert.equal(await check('camera'),200);
 assert.equal(await check('viewer','session'),200);
 state.session.mode='full_blind';state.members[0].role='driver';
 assert.equal(await check(),403);
 assert.equal(await check('viewer','session'),403);
 state.members=[];assert.equal(await check(),200);assert.equal(await check('camera'),403);
 visible=false;assert.equal(await check(),403);
 visible=true;state.members=[{id:uid,role:'coach'}];state.session.control.departures=[{participantId:uid}];
 assert.equal(await check(),403);assert.equal(await check('camera'),403);
 state.session.control.departures=[];state.search.phase='DEBRIEF';assert.equal(await check(),403);
 state.search.phase='SEARCH_RUNNING';premium=false;assert.equal(await check(),403);
});

test('Saturation du pool · conserver le 503 sans ajouter une écriture',async()=>{
 let reports=0;
 const admin={rpc(){reports++},from(){return {select(){return this},eq(){return this},async maybeSingle(){return {error:{code:'PGRST002'}}}}}};
 const authClient={auth:{async getUser(){return {data:{user:{id:crypto.randomUUID()}}}}}};
 const handle=createCoachingHandler({admin,authClient});
 const response=await handle(new Request('https://test.invalid',{method:'POST',headers:{authorization:'Bearer test'},body:JSON.stringify({operation:'read'})}));
 assert.equal(response.status,503);assert.equal(reports,0);
});
