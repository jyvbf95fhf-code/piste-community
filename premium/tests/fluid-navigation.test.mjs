import test from 'node:test';
import assert from 'node:assert/strict';
import {createCommunityFeed} from '../src/community-feed.mjs';
import {CommunityScreen,createFeedWindow} from '../src/community-screen.mjs';
import {syncIdentities} from '../src/field-identity.mjs';

const post=id=>({id,authorId:'friend',text:'bonjour',visibility:'contacts',comments:[],likes:[],createdAt:'2026-09-10T12:00:00Z'});
const response=posts=>({version:1,ownerId:'me',posts,profiles:[{id:'friend',displayName:'Test'}]});
const baseStore={getContactRequests:()=>({contacts:[]}),getFriendshipStatus:()=>({}),listProfiles:()=>[],getNotifications:()=>[],getState(){throw Error('Copie inutile du fil')}};
test('Retour au fil sans relire les anciennes fiches, même après révocation',async()=>{
 const calls=[];
 let current=null;
 const feed=createCommunityFeed({baseStore,ownerId:'me',getActivePostId:()=>current,call:async({postId})=>{
  calls.push(postId);return response([post(postId||'visible')]);
 }});
 for(let i=0;i<8;i++){current='p'+i;await feed.refresh({postId:current});}
 current=null;calls.length=0;
 await Promise.all([feed.refresh(),feed.refresh()]);
 assert.deepEqual(calls,[undefined]);
 assert.equal(feed.store.getVisiblePost('p0'),null);
 assert.match(CommunityScreen({route:{type:'feed'},store:feed.store}),/bonjour/);
});
test('La fiche active hors du fil reste vérifiée',async()=>{
 let allowed=true;
 const feed=createCommunityFeed({baseStore,ownerId:'me',getActivePostId:()=>'detail',call:async({postId})=>response(postId&&allowed?[post(postId)]:[])});
 await feed.refresh();
 assert.equal(feed.store.getVisiblePost('detail').id,'detail');
 allowed=false;await feed.refresh();
 assert.equal(feed.store.getVisiblePost('detail'),null);
});
test('Une réponse étrangère ne peut pas modifier la fiche',async()=>{
 const feed=createCommunityFeed({baseStore,ownerId:'me',call:async()=>({...response([post('private')]),ownerId:'other'})});
 await assert.rejects(feed.refresh({postId:'private'}));
 assert.equal(feed.store.getVisiblePost('private'),null);
});
test('Deux actualisations simultanées partagent la lecture des photos',async t=>{
 globalThis.document={};globalThis.MutationObserver=class{};
 t.after(()=>{delete globalThis.document;delete globalThis.MutationObserver});
 let count=0;
 const client={auth:{getSession:async()=>{count++;return {data:null}}}};
 await Promise.all([syncIdentities(client,'me'),syncIdentities(client,'me',true)]);
 assert.equal(count,1);
});
test('Quatre publications au départ puis la suite dans l’ordre sans doublon',async()=>{
 const feed=createCommunityFeed({baseStore,ownerId:'me',call:async()=>response(Array.from({length:11},(_,i)=>post(String(i))))});
 const props={route:{type:'feed'},store:feed.store};
 const win=createFeedWindow();
 assert.match(CommunityScreen({...props,feedWindow:win}),/Chargement des publications/);
 await feed.refresh();
 const expected=CommunityScreen(props);
 const first=CommunityScreen({...props,feedWindow:win});
 assert.equal(first.match(/bonjour/g).length,4);
 let extra='',next;
 const root={isConnected:true,lastElementChild:{},insertAdjacentHTML(pos,html){extra+=html;this.lastElementChild={}}};
 class Observer{
  constructor(fn){this.fn=fn}
  observe(target){next=()=>this.fn([{target,isIntersecting:true}])}
  disconnect(){}
 }
 win.mount(root,()=>{},Observer);
 const stale=next;next();stale();next();
 assert.equal(first.replace(/<\/section><\/section>$/,extra+'</section></section>'),expected);
 assert.equal(CommunityScreen({...props,feedWindow:win}),expected);
 win.reset();
 assert.equal(CommunityScreen({...props,feedWindow:win}),first);
 win.mount(root,()=>{},Observer);
 win.reset();extra='';next();assert.equal(extra,'');
});
