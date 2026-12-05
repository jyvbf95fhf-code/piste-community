import {createCoachingHandler} from '../src/server/coaching-http.mjs';
import {createCommunityFeed} from '../src/community-feed.mjs';
import {createCommunityStore} from '../src/community-store.mjs';
import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {PGlite} from '@electric-sql/pglite';
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',C='33333333-3333-4333-8333-333333333333',D='44444444-4444-4444-8444-444444444444';
test('actual SQL: email, reciprocal acceptance, feed privacy, replay, role grants and account deletion',async()=>{const db=new PGlite();try{
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;grant usage on schema auth to service_role;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);create function auth.uid() returns uuid language sql as $$select null::uuid$$;create schema realtime;create table realtime.messages(extension text);create function realtime.topic() returns text language sql as $$select ''::text$$;create function realtime.send(jsonb,text,text,boolean) returns void language sql as $$select$$;grant usage on schema realtime to service_role;`);
 for(const p of ['supabase/migrations/20261015054625_coaching_remote_core.sql','docs/community-friendships/01-friendships-final.proposed.sql','supabase/migrations/20261016081506_ops_live_v2.sql','docs/social-live/2026-10-28-social-live.sql','docs/contacts/2026-10-28-contact-options.sql','docs/community-feed/community-feed.sql','docs/community-feed/automatic-publication.sql','docs/community-feed/refresh-session-map.sql','supabase/migrations/20261205100000_coaching_feed_participant_visibility.sql'])await db.exec(await readFile(new URL('../'+p,import.meta.url),'utf8'));
 for(const [id,name] of [[A,'Alpha'],[B,'Bravo'],[C,'Charlie'],[D,'Delta']]){await db.query('insert into auth.users values($1,$2,now())',[id,id+'@example.test']);await db.query('insert into coaching_remote_users values($1,$2,true,true)',[id,name]);}await db.exec('update private.community_friendship_control set enabled=true');
 const rpc=async(n,a)=>(await db.query(`select public.${n}(${Object.keys(a).map((k,i)=>k+'=> $'+(i+1)).join(',')}) result`,Object.values(a))).rows[0].result;
 const snap=actor=>rpc('community_feed_snapshot',{p_actor:actor}),command=(actor,body)=>rpc('community_feed_command',{p_actor:actor,p_body:{commandId:crypto.randomUUID(),...body}}),contact=(actor,peer,action,v,id=crypto.randomUUID())=>rpc('community_contact_command',{p_actor:actor,p_peer:peer,p_action:action,p_command_id:id,p_expected:v,p_live:false,p_coaching:true});
 await db.exec('set role service_role');assert.equal((await rpc('community_member_search',{p_actor:A,p_query:(B+'@EXAMPLE.TEST')}))[0].id,B);assert.equal((await rpc('community_member_search',{p_actor:B,p_query:'alpha'}))[0].id,A);
 await contact(A,B,'contact-request',-1);const cid=crypto.randomUUID();await contact(B,A,'accept-contact',0,cid);await contact(B,A,'accept-contact',0,cid);assert.deepEqual((await rpc('community_social_snapshot',{p_actor:A})).following,[B]);assert.deepEqual((await rpc('community_social_snapshot',{p_actor:B})).following,[A]);
 const postCommand=crypto.randomUUID(),pub={text:'Amis',visibility:'contacts',type:'text',attachment:null};const created=await command(A,{action:'create-post',commandId:postCommand,post:pub});assert.equal(created.createdPostId,postCommand);assert.equal((await command(A,{action:'create-post',commandId:postCommand,post:pub})).posts.length,1);assert.equal((await snap(B)).posts.length,1);assert.equal((await snap(C)).posts.length,0);
 await command(A,{action:'create-post',post:{...pub,text:'Privé',visibility:'private'}});assert.equal((await snap(B)).posts.length,1);
 const like={action:'toggle-like',postId:postCommand,commandId:crypto.randomUUID()};await command(B,like);await command(B,like);assert.deepEqual((await snap(A)).posts.find(p=>p.id===postCommand).likes,[B]);
 await command(B,{action:'add-comment',postId:postCommand,text:'Commentaire'});const comment=(await snap(A)).posts.find(p=>p.id===postCommand).comments[0];await assert.rejects(command(A,{action:'delete-comment',postId:postCommand,commentId:comment.id}));
 const sessionId=crypto.randomUUID();
 const sessionState={
  search:{phase:'DEBRIEF'},
  members:[{id:C,role:'driver'},{id:B,role:'observer'}],
  session:{roles:{driver:C,traceur:C,observers:[B]}},
 };
 await db.exec('reset role');
 await db.query('insert into public.coaching_remote_sessions(id,owner_id,state) values($1,$2,$3)',[sessionId,C,sessionState]);
 await db.exec('set role service_role');
 const sessionPost={text:'Coaching terminé',visibility:'contacts',type:'session',attachment:{
  type:'session',sourceId:'coaching:'+sessionId,role:'observer',fields:{title:'Entraînement'},readOnly:true
 }};
 const coachingPost=(await command(C,{action:'create-post',post:sessionPost})).createdPostId;
 const readPost=(actor,id=coachingPost)=>rpc('community_feed_snapshot',{p_actor:actor,p_post_id:id});
 assert.deepEqual((await readPost(A)).posts[0].coachingTeam,{
  initiator:'Charlie',participants:[{name:'Charlie',roles:['driver','traceur']},{name:'Bravo',roles:['observer']}],
  via:['Bravo']
 });
 assert.equal((await readPost(A)).posts[0].authorId,C);
 assert.deepEqual((await readPost(B)).posts,[]);
 await command(A,{action:'toggle-like',postId:coachingPost});
 assert.deepEqual((await readPost(C)).posts[0].likes,[A]);
 const forged=(await command(D,{action:'create-post',post:sessionPost})).createdPostId;
 assert.deepEqual((await readPost(A,forged)).posts,[]);
 assert.equal((await readPost(D,forged)).posts[0].coachingTeam,undefined);
 await db.exec('reset role');
 await db.query('update public.coaching_remote_sessions set state=$2 where id=$1',[sessionId,{...sessionState,search:{phase:'SEARCH_IN_PROGRESS'}}]);
 assert.deepEqual((await readPost(A)).posts,[]);
 await db.query('update public.coaching_remote_sessions set state=$2 where id=$1',[sessionId,sessionState]);
 await command(C,{action:'create-post',post:{...sessionPost,visibility:'private'}});
 assert.deepEqual((await readPost(A)).posts,[]);
 await db.query("update public.community_feed_posts set publication=jsonb_set(publication,'{visibility}','\"contacts\"') where id=$1",[coachingPost]);
 assert.equal((await readPost(A)).posts.length,1);
 await db.query('delete from community_feed_likes where post_id=$1',[coachingPost]);
 await db.exec('set role service_role');
 await rpc('community_social_command',{p_actor:A,p_peer:B,p_action:'remove-contact',p_command_id:crypto.randomUUID(),p_expected:1});assert.deepEqual((await readPost(A)).posts,[]);assert.equal((await snap(B)).posts.length,0);await assert.rejects(command(B,{action:'toggle-like',postId:postCommand}));
 await command(C,{action:'create-post',post:{...pub,text:'Autre auteur',visibility:'community'}});await db.exec('reset role');await db.query('delete from community_feed_likes where actor_id=$1',[B]);await db.query('delete from community_feed_comments where author_id=$1',[B]);await db.query('delete from community_social_commands where actor_id=$1',[A]);await db.query('delete from community_social_edges where owner_id=$1 or peer_id=$1',[A]);await db.query('delete from community_friendships where user_low=$1 or user_high=$1',[A]);
 await db.query('delete from community_friendship_events where actor_id=$1 or peer_id=$1',[A]);await db.query('delete from coaching_remote_users where id=$1',[A]);assert.equal((await snap(C)).posts.length,2);
 for(const role of ['anon','authenticated']){await db.exec('set role '+role);await assert.rejects(db.query('select * from community_feed_posts'));await assert.rejects(db.query('select community_feed_snapshot($1)',[B]));await db.exec('reset role');}

 const source={text:'',visibility:'contacts',type:'session',attachment:{type:'session',sourceId:'ops:new',fields:{title:'Piste OPS'},readOnly:true}};
 const first=await command(C,{action:'create-post',post:source});const again=await command(C,{action:'create-post',post:source});assert.equal(again.createdPostId,first.createdPostId);
 const duplicateId=crypto.randomUUID();await db.query('insert into public.community_feed_posts(id,author_id,publication) values($1,$2,$3)',[duplicateId,C,source]);
 await command(C,{action:'create-post',post:{...source,visibility:'private'}});assert.equal((await snap(C)).posts.find(p=>p.id===duplicateId).visibility,'private');assert.equal((await snap(C)).posts.find(p=>p.id===first.createdPostId).visibility,'private');
 await command(C,{action:'create-post',post:source});assert.equal((await snap(C)).posts.find(p=>p.id===first.createdPostId).visibility,'private');
 await command(C,{action:'delete-post',postId:first.createdPostId});assert.equal((await command(C,{action:'create-post',post:source})).createdPostId,first.createdPostId);assert.ok(!(await snap(C)).posts.some(p=>p.id===first.createdPostId));
 const line=[{x:7,y:48},{x:7.01,y:48.01}];
 const coaching={...source,attachment:{...source.attachment,sourceId:'coaching:shared',fields:{map:{coordinateSpace:'wgs84',segments:[line]}}}};
 const shared=await command(C,{action:'create-post',post:coaching});
 const updated={...coaching.attachment,role:'traceur',fields:{map:{coordinateSpace:'wgs84',segments:[],poseSegments:[line]}}};
 const refresh=(actor)=>rpc('community_feed_refresh_session_map',{p_actor:actor,p_attachment:updated});
 await db.exec('set role service_role');
 assert.deepEqual(await refresh(B),{updated:false});
 assert.deepEqual(await refresh(C),{updated:true});
 const refreshed=(await snap(C)).posts.find(p=>p.id===shared.createdPostId);
 assert.equal(refreshed.visibility,'contacts');
 assert.deepEqual(refreshed.attachment.fields.map.segments,[line]);
 assert.deepEqual(refreshed.attachment.fields.map.poseSegments,[line]);
 await command(C,{action:'create-post',post:{...coaching,visibility:'private'}});
 assert.deepEqual(await refresh(C),{updated:false});
 await db.exec('set role authenticated');
 await assert.rejects(refresh(C));
 await db.exec('reset role');
 const admin={rpc:async(name,args)=>{try{return {data:await rpc(name,args)};}catch(e){return {error:{code:e.code}};}},from(table){assert.equal(table,'coaching_remote_users');let id;const q={select(){return q;},eq(k,v){if(k==='id')id=v;return q;},async maybeSingle(){return {data:(await db.query('select * from coaching_remote_users where id=$1 and enabled',[id])).rows[0]};}};return q;}};
 const handler=createCoachingHandler({admin,authClient:{auth:{getUser:async token=>({data:{user:token===C?{id:C}:null}})}},friendshipsEnabled:true,socialLiveEnabled:true});
 const call=async body=>{const response=await handler(new Request('https://shnwqdkiapgcftbnhilh.supabase.co/functions/v1/coaching',{method:'POST',headers:{authorization:'Bearer '+C,'content-type':'application/json'},body:JSON.stringify(body)}));const data=await response.json();if(!response.ok)throw Error(data.error);return data;};
 const base=createCommunityStore({viewerId:C,profiles:[{id:C,displayName:'Charlie'}],posts:[],contacts:[],contactRequests:[],follows:[],notifications:[]});const client=createCommunityFeed({baseStore:base,ownerId:C,call});
 const actual=await client.store.createPost({text:'Chaîne client, HTTP et SQL',visibility:'private'});assert.equal(actual.authorId,C);assert.equal(actual.text,'Chaîne client, HTTP et SQL');assert.ok(actual.id);
 await client.store.deleteOwnPost(actual.id);assert.equal(client.store.getVisiblePost(actual.id),null);
 }finally{await db.close();}});
