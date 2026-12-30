import test from 'node:test';import assert from 'node:assert/strict';
const module=await import('../src/friend-live-client.mjs').catch(()=>({}));
test('friends Live is coalesced, throttled and clears revoked projection',async()=>{assert.equal(typeof module.createFriendLiveClient,'function');let calls=0,deny=false;const c=module.createFriendLiveClient({ownerId:'owner',call:async b=>{calls++;if(deny)throw Object.assign(Error('Retiré'),{status:403});return b.operation==='community-live-list'?{version:1,sessions:[{id:'s',ownerId:'friend',title:'Coaching',phase:'LAYING'}]}:{projection:{sessionId:'s',readOnly:true}};}});await Promise.all([c.refresh(),c.refresh()]);assert.equal(calls,1);await c.refresh();assert.equal(calls,1);assert.equal(c.view().sessions.length,1);await c.open('s');assert.equal(c.view().projection.readOnly,true);deny=true;await c.refresh(true);assert.equal(c.view().sessions.length,0);assert.equal(c.view().projection,null);});
test('account disposal ignores in-flight response',async()=>{assert.equal(typeof module.createFriendLiveClient,'function');let done;const c=module.createFriendLiveClient({ownerId:'a',call:()=>new Promise(r=>done=r)});const pending=c.refresh();c.dispose();done({version:1,sessions:[{id:'s'}]});await pending;assert.equal(c.view().sessions.length,0);});
test('hiding a verified empty Coaching Live stays local and ends when the session resumes',async()=>{
 const values=new Map(),storage={getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)};
 const activity={state:'disconnected'},empty={id:'empty',mode:'normal',version:3,activity};
 const withTrack={...empty,id:'with-track'},blind={...empty,id:'blind',mode:'full_blind'};
 let rows=[empty,withTrack,blind],reads=0;
 const call=async ({operation,sessionId})=>{
  if(operation==='community-live-list')return {version:1,sessions:rows};
  reads++;
  const row=rows.find(s=>s.id===sessionId);
  return {projection:{...row,map:{gpsPose:sessionId==='with-track'?{segments:[[{latitude:1,longitude:2}]]}:null,gpsSearch:null}}};
 };
 const make=ownerId=>module.createFriendLiveClient({ownerId,storage,call});
 const viewer=make('owner');
 await viewer.refresh(true);
 assert.deepEqual(viewer.view().sessions.filter(s=>s.canHide).map(s=>s.id),['empty']);
 await viewer.refresh(true);
 assert.equal(reads,2);
 assert.equal(viewer.hide('with-track'),false);
 assert.equal(viewer.hide('blind'),false);
 assert.equal(viewer.hide('empty'),true);
 assert.equal(viewer.view().sessions.some(s=>s.id==='empty'),false);
 const reloaded=make('owner'),other=make('other');
 await Promise.all([reloaded.refresh(true),other.refresh(true)]);
 assert.equal(reloaded.view().sessions.some(s=>s.id==='empty'),false);
 assert.equal(other.view().sessions.some(s=>s.id==='empty'),true);
 rows=[{...empty,version:4,activity:{state:'live'}},withTrack,blind];
 await reloaded.refresh(true);
 assert.equal(reloaded.view().sessions.some(s=>s.id==='empty'),true);
 assert.equal(reloaded.hide('empty'),false);
});
test('Carte ouverte · lecture directe à 5 s, sans catalogue ni chevauchement',async()=>{
 let now=0,calls=0,release;
 const c=module.createFriendLiveClient({clock:()=>now,call:async b=>{
  assert.equal(b.operation,'community-live-read');calls++;
  if(calls===2)await new Promise(r=>release=r);
  return {projection:{id:b.sessionId,version:calls,phase:'SEARCH_RUNNING'}};
 }});
 await c.open('s');now=4999;await c.tick();assert.equal(calls,1);
 now=5000;const work=c.tick();now=11000;c.tick();assert.equal(calls,2);release();await work;
 now=15000;await c.tick();assert.equal(calls,3);
 now=20000;await c.tick();assert.equal(calls,4);
 c.close();now+=10000;await c.tick();assert.equal(calls,4);
});
test('Live · temporisation après erreur, reprise et révocation',async()=>{
 let now=0,n=0;
 const c=module.createFriendLiveClient({clock:()=>now,call:async()=>{
  n++;if(n===2||n===4)throw Object.assign(Error('indisponible'),{status:n===2?503:403});
  return {projection:{id:'s',version:n,phase:'SEARCH_RUNNING'}};
 }});
 await c.open('s');now=5000;await c.tick();assert.ok(c.view().error);
 now=10000;await c.tick();assert.equal(n,2);
 now=15000;await c.tick();assert.equal(c.view().error,'');
 now=20000;await c.tick();assert.equal(c.view().projection,null);
 now=60000;await c.tick();assert.equal(n,4);
});
test('Carte · âge du point GPS autorisé, même sans mise à jour réseau',async()=>{
 const {LiveDetailScreen,updateLivePositionAge}=await import('../src/live-screen.mjs');
 const now=1700000000000;
 const projection={id:'s',mode:'normal',phase:'SEARCH_RUNNING',map:{gpsSearch:{segments:[[{latitude:48,longitude:7,timestamp:now-6000}]]}}};
 const html=LiveDetailScreen(projection,{wide:true,now});
 assert.match(html,/Dernier point il y a 6 s/);
 const node={dataset:{livePositionTime:String(now-6000)}};
 updateLivePositionAge({querySelector:()=>node},now+61000);
 assert.equal(node.textContent,'Dernier point il y a 1 min 7 s');
 assert.doesNotMatch(LiveDetailScreen({...projection,mode:'full_blind',map:{}},{wide:true,now}),/data-live-position-time/);
});
test('Retour réseau · priorité à la carte, reprise unique et respect de la révocation',async()=>{
 let now=0,n=0;
 const c=module.createFriendLiveClient({clock:()=>now,call:async b=>{
  assert.equal(b.operation,'community-live-read');
  n++;
  if(n===2)throw Error('réseau');
  if(n===4)throw Object.assign(Error('accès retiré'),{status:403});
  return {projection:{id:'s',version:n}};
 }});
 await c.open('s');now=5000;await c.tick();
 assert.equal(c.view().projection.version,1);
 now=6000;await Promise.all([c.resume(),c.resume()]);await c.resume();
 assert.equal(c.view().projection.version,3);assert.equal(n,3);
 now=11000;await c.tick();now=31000;await c.resume();
 assert.equal(c.view().projection,null);assert.equal(n,4);
});
test('Retour réseau pendant une lecture interrompue · un seul rattrapage',async()=>{
 let now=0,n=0,fail;
 const c=module.createFriendLiveClient({clock:()=>now,call:async()=>{
  if(++n===2)return new Promise((_,reject)=>{fail=reject;});
  return {projection:{id:'s',version:n}};
 }});
 await c.open('s');now=5000;const work=c.tick();
 now=9000;const resumes=[c.resume(),c.resume()];fail(Error('hors ligne'));
 await Promise.all([work,...resumes]);assert.equal(n,3);assert.equal(c.view().projection.version,3);
});
import {packLive,restoreLive,gpsCursor} from '../src/coaching-gps-delta.mjs';
function liveSample(n){
 const search={segments:[Array.from({length:n},(_,i)=>({latitude:48+i/1e6,longitude:7,accuracy:4,timestamp:1700000000000+1000*i}))]};
 return {projection:{id:'s',mode:'simple_blind',role:'observer',readOnly:true,pose:null,search,map:{gpsPose:null,gpsSearch:search,events:[]}}};
}
test('Live · compatibilité, suppression du doublon, cinq points et retrait des droits terrain',async()=>{
 const full=liveSample(2000),next=liveSample(2005);
 assert.equal(await packLive(full),full);
 const compact=await packLive(full,{format:1});
 const roundTrip=v=>JSON.parse(JSON.stringify(v));
 const base=(await restoreLive(roundTrip(compact))).projection;
 assert.deepEqual(base,full.projection);
 const request={format:1,cursor:await gpsCursor(base)};
 const delta=await packLive(next,request);
 assert.equal(delta.projection.search.segments[0].length,5);
 assert.deepEqual(await restoreLive(roundTrip(delta),base),next);
 const bytes=v=>Buffer.byteLength(JSON.stringify(v));
 console.log('Live JSON bytes',bytes(full),bytes(compact),bytes(delta));
 assert.ok(bytes(delta)<bytes(next)/50);
 const hidden=liveSample(0);hidden.projection.search=hidden.projection.map.gpsSearch=null;
 assert.deepEqual(await restoreLive(roundTrip(await packLive(hidden,request)),base),hidden);
});
test('Live · un delta altéré déclenche une seule relecture complète',async()=>{
 let now=0,n=0;
 const c=module.createFriendLiveClient({clock:()=>now,call:async body=>{
  const result=await packLive(liveSample(++n===1?40:45),body.liveTracks);
  if(n===2)result.liveTracks.delta.search='invalid';
  if(n===3)assert.equal(body.liveTracks,undefined);
  return result;
 }});
 await c.open('s');now=5000;await c.tick();
 assert.equal(n,3);assert.deepEqual(c.view().projection,liveSample(45).projection);
});
test('Live HTTP · le serveur revérifie les droits à chaque lecture compacte',async()=>{
 const {createCoachingHandler}=await import('../src/server/coaching-http.mjs');
 const id=crypto.randomUUID(),uid=crypto.randomUUID();
 let allowed=true;
 const state={session:{mode:'normal',control:{departures:[]}},members:[],search:{phase:'SEARCH_RUNNING',gpsSearch:liveSample(45).projection.search}};
 const admin={
  from(){return {select(){return this},eq(){return this},async maybeSingle(){return {data:{id:uid,enabled:true}}}}},
  async rpc(name,args){assert.equal(name,'community_live_sessions');assert.equal(args.p_actor,uid);return {data:allowed?[{id,owner_id:crypto.randomUUID(),state}]:[]}}
 };
 const authClient={auth:{getUser:async()=>({data:{user:{id:uid,app_metadata:{admin_role:'owner_admin'}}}})}};
 const handle=createCoachingHandler({admin,authClient,socialLiveEnabled:true});
 const read=cursor=>handle(new Request('https://example.test',{method:'POST',headers:{authorization:'Bearer test'},body:JSON.stringify({operation:'community-live-read',sessionId:id,liveTracks:{format:1,cursor}})}));
 const first=await (await read()).json();
 assert.equal(first.liveTracks.format,1);
 const cursor=await gpsCursor((await restoreLive(first)).projection);
 assert.equal((await (await read(cursor)).json()).projection.search.segments[0].length,0);
 allowed=false;
 const denied=await read(cursor);
 assert.equal(denied.status,403);assert.equal((await denied.json()).projection,undefined);
});
