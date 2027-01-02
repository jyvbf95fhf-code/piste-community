import test from 'node:test';
import assert from 'node:assert/strict';
import {projectCommunityLive} from '../src/server/community-live-service.mjs';
import {gpsCursor,packLive,restoreLive} from '../src/coaching-gps-delta.mjs';
import {buildAccountAnalysisSources} from '../src/account-analysis-sources.mjs';
import {accountCommunitySourceOptions} from '../src/community-sources.mjs';
import {normalizeCommunityPublication} from '../src/community-publication.mjs';
import {preview} from '../api/community-window.mjs';
import {sharedCoachingCards} from '../src/community-screen.mjs';
const a={latitude:48,longitude:7},b={latitude:48.1,longitude:7.1};
const search={provenance:'device-geolocation',segments:[[a,b],[a],[b,a],[a,b]],departures:[{index:3,time:500}]};
test('Restart numbers follow shared runs after dropping singleton fixes',()=>{
 const raw=buildAccountAnalysisSources({ownerId:'me',sharedOwnerId:'me',sharedSessions:[{id:'sample',phase:'DEBRIEF',role:'driver',mode:'full_blind',search}]});
 raw.operational.push({id:'ops:1',kind:'operational',status:'Terminée',gpsTrack:search});
 const sources=accountCommunitySourceOptions(raw);
 assert.equal(sources.length,2);
 for(const source of sources){
  const map=source.data.map;
  assert.deepEqual(map.departures,[2]);assert.equal(map.segments.length,3);
  assert.deepEqual(preview(map).departures,[2]);
  const post={attachment:{sourceId:source.id,type:'session',fields:{map}}};
  assert.deepEqual(normalizeCommunityPublication(post).attachment.fields.map,map);
  for(const d of [[0],[1,1],[3],[1.2],['2'],[{index:1}]]){
   assert.throws(()=>normalizeCommunityPublication({...post,attachment:{...post.attachment,fields:{map:{...map,departures:d}}}}));
  }
 }
 const entry=(role,map)=>({visibility:'contacts',attachment:{type:'session',sourceId:'coaching:sample',role,fields:{map}}});
 const merged=sharedCoachingCards([entry('driver',{coordinateSpace:'wgs84',segments:[]}),entry('coach',sources[0].data.map)]);
 assert.deepEqual(merged[0].post.attachment.fields.map.departures,[2]);
});
test('Normal live shares only prepared geometry, reuses it and drops it on mode change',async()=>{
 const state={session:{mode:'normal',traceType:'prepared',preparation:{name:'PRIVATE',geometry:{points:[a,b].map(p=>({space:'wgs84',x:p.longitude,y:p.latitude}))}}},search:{phase:'SEARCH_RUNNING',gpsSearch:search},members:[]};
 const project=()=>projectCommunityLive({state,id:'sample',owner_id:'me'},'other');
 const p=project();
 assert.equal(p.map.geographicRoute.length,2);assert.ok(!JSON.stringify(p).includes('PRIVATE'));
 assert.deepEqual(p.map.gpsSearch.departures,[{index:3}]);
 const cursor=await gpsCursor(p);
 const packed=await packLive({projection:project()},{format:1,cursor});
 assert.ok(!packed.projection.map.geographicRoute);
 assert.deepEqual((await restoreLive(packed,p)).projection.map.geographicRoute,p.map.geographicRoute);
 await assert.rejects(restoreLive(packed,{...p,id:'other'}));
 for(const mode of ['simple_blind','full_blind']){
  state.session.mode=mode;
  const wire=await packLive({projection:project()},{format:1,cursor});
  assert.equal((await restoreLive(wire,p)).projection.map.geographicRoute,undefined);
 }
});
