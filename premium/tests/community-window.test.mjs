import test from 'node:test';
import assert from 'node:assert/strict';
import {project,preview} from '../api/community-window.mjs';
import {createCommunityFeed} from '../src/community-feed.mjs';
import {sharedCoachingCards} from '../src/community-screen.mjs';
const points=Array.from({length:400},(_,i)=>({x:7+i/1e5,y:48}));
const map={coordinateSpace:'wgs84',segments:[points],poseSegments:[points.slice(1)]};
const post=i=>({id:'p'+i,authorId:'friend',visibility:'contacts',comments:[],likes:[],
 attachment:{type:'session',sourceId:'coaching:'+i,fields:{map}}});
const feed=posts=>({version:1,ownerId:'me',profiles:[{id:'friend',displayName:'A'}],posts});
const baseStore={listProfiles:()=>[]};
test('Five cards keep secondary coaching contributions, endpoints and original geometry',()=>{
 const rows=Array.from({length:12},(_,i)=>post(i));
 rows[10].attachment.sourceId='coaching:2';
 const page=project(feed(rows),{limit:5});
 assert.equal(page.more,true);assert.equal(page.posts.length,6);
 assert.equal(sharedCoachingCards(page.posts).length,5);
 const path=preview(map).segments[0];
 assert.ok(path.length<130);assert.deepEqual(path.at(-1),points.at(-1));assert.deepEqual(path[0],points[0]);
 assert.equal(rows[0].attachment.fields.map.segments[0].length,400);
});
test('Pages, changes, revocations and like responses reuse only authorized data',async()=>{
 let rows=Array.from({length:12},(_,i)=>post(i)),sent=[],owner='me';
 const f=createCommunityFeed({ownerId:'me',baseStore,getOwnerId:()=>owner,paged:true,call:async body=>{
  if(body.action==='toggle-like')rows[0]={...rows[0],likes:['me']};
  if(body.postId&&!body.window)return feed(rows.filter(p=>p.id===body.postId));
  const result=project(feed(rows),body.window);
  sent.push(JSON.parse(JSON.stringify(result)));return result;
 }});
 await f.refresh();assert.equal(f.store.getFeed().length,5);
 await Promise.all([f.store.loadMore(),f.store.loadMore()]);
 assert.equal(sent.length,2);assert.equal(sent[1].posts.length,5);assert.equal(f.store.getFeed().length,10);
 await f.refresh();assert.equal(sent.at(-1).posts.length,0);assert.equal(sent.at(-1).profiles,undefined);
 await f.store.toggleLike('p0');assert.equal(sent.at(-1).posts.length,1);
 assert.equal(sent.at(-1).posts[0].attachment.fields.map,undefined);
 assert.ok(f.store.getVisiblePost('p0').attachment.fields.map);
 assert.equal((await f.store.fullPost('p0')).attachment.fields.map.segments[0].length,400);
 rows.shift();rows.unshift(post(100));await f.refresh();
 assert.equal(f.store.getVisiblePost('p0'),null);assert.equal(f.store.getFeed()[0].id,'p100');
 assert.equal(await f.store.fullPost('p0'),null);
 await f.store.loadMore();assert.equal(f.store.getFeed().length,12);assert.equal(f.store.getFeedStatus().more,false);
 owner='other';assert.deepEqual(f.store.getFeed(),[]);await assert.rejects(f.store.fullPost('p1'));
});
test('A denied feed clears the account cache',async()=>{
 let denied=false;
 const f=createCommunityFeed({ownerId:'me',baseStore,paged:true,call:async body=>{
  if(denied)throw Object.assign(Error('denied'),{status:403});
  return project(feed([post(0)]),body.window);
 }});
 await f.refresh();denied=true;await assert.rejects(f.refresh());assert.deepEqual(f.store.getFeed(),[]);
});

test('Photo unchanged, removed, then a different signed-in user',async t=>{
 const {syncIdentities}=await import('../src/field-identity.mjs');
 const original=globalThis.fetch;
 globalThis.document={body:{},querySelectorAll:()=>[]};
 globalThis.MutationObserver=class{observe(){}disconnect(){}};
 t.after(()=>{globalThis.fetch=original;delete globalThis.MutationObserver;delete globalThis.document});
 const photo='data:image/jpeg;base64,/9j/AAAA';
 const answers=[{photo,photoRev:'r'},{photoRev:'r'},{photo:null,photoRev:null},{photo,photoRev:'r'},{photo:null,photoRev:null}];
 const requests=[];
 let owner='a';
 globalThis.fetch=async(_,options)=>{
  requests.push(JSON.parse(options.body));
  return Response.json({items:[{id:owner,name:'Test',...answers.shift()}]});
 };
 const sync=()=>syncIdentities({auth:{getSession:async()=>({data:{session:{user:{id:owner}}}})}},owner,true);
 await sync();assert.equal((await sync()).photo,photo);
 assert.deepEqual(requests[1].knownPhotos,[['a','r']]);
 assert.equal((await sync()).photo,null);
 await sync();owner='b';await sync();assert.deepEqual(requests[4].knownPhotos,[]);
});
test('Window API rejects anonymous requests before contacting the feed',async()=>{
 const api=(await import('../api/community-window.mjs')).default;
 let code;
 await api({method:'POST',headers:{},body:{operation:'community-feed-snapshot',window:{limit:5}}},{setHeader(){},status(n){code=n;return this},json(){}});
 assert.equal(code,401);
});

import handler from '../api/community-window.mjs';
test('Verified feed commands use a bounded reply, validated actor, and no retry on error',async t=>{
 const owner='ab123456-1234-4234-8123-123456789012';
 const commandId='cd123456-1234-4234-8123-123456789012';
 const calls=[];
 const previous={...process.env};
 t.after(()=>{for(const k of ['PISTE_FEED_COMMAND_V2','SUPABASE_V2_SERVICE_ROLE_KEY']){
  if(previous[k]===undefined)delete process.env[k];else process.env[k]=previous[k];
 }});
 process.env.PISTE_FEED_COMMAND_V2='1';
 process.env.SUPABASE_V2_SERVICE_ROLE_KEY='test-only';
 let denied=false,broken=false;
 t.mock.method(globalThis,'fetch',async(url,params)=>{
  if(url.endsWith('/auth/v1/user'))return Response.json({id:owner},{status:denied?401:200});
  calls.push({url,params:JSON.parse(params.body)});
  return broken?Response.json({code:'42501'},{status:403}):Response.json({...feed([]),ownerId:owner,createdPostId:commandId});
 });
 const send=async extra=>{
  const res={setHeader(){},status(code){this.code=code;return this;},json(data){this.data=data;}};
  await handler({method:'POST',headers:{authorization:'Bearer test'},body:{operation:'community-feed-command',commandId,action:'toggle-like',postId:owner,actorId:commandId,window:{limit:5},...extra}},res);
  return res;
 };
 assert.equal((await send({})).data.ownerId,owner);
 assert.ok(calls[0].url.endsWith('/rpc/community_feed_command_window_v2'));
 assert.deepEqual(calls[0].params,{p_actor:owner,p_limit:5,p_body:{action:'toggle-like',commandId,postId:owner}});
 const ack=await send({action:'create-post',post:{type:'text',text:'bonjour'},ackOnly:true});
 assert.deepEqual(ack.data,{createdPostId:commandId});
 assert.equal(calls[1].params.p_limit,0);
 assert.equal((await send({postId:'invalid'})).code,400);
 denied=true;assert.equal((await send({})).code,401);denied=false;
 broken=true;assert.equal((await send({})).code,403);
 assert.equal(calls.length,3);
});
