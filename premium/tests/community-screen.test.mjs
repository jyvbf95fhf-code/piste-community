import test from 'node:test';
import assert from 'node:assert/strict';
import {CommunityScreen} from '../src/community-screen.mjs';
import {createCommunityStore} from '../src/community-store.mjs';
import {createDogsStore} from '../src/dogs.mjs';

const dogs=createDogsStore().list();
const page=(route,options={})=>CommunityScreen({route,store:options.store||createCommunityStore(),dogs,tracks:options.tracks||[],source:options.source||null,query:options.query||''});

test('feed presents usable post cards and a direct Contacts entry',()=>{
  const html=page({type:'feed'});
  assert.match(html,/data-community-route="feed"/);
  assert.match(html,/Communauté/);
  assert.match(html,/href="\/community\/contacts"[^>]*>Contacts/);
  assert.match(html,/Travail de lecture en lisière/);
  assert.match(html,/J’aime/);
  assert.match(html,/Communauté|Contacts/);
});

test('the owner profile edits its visible name and links dog data without cloning it',()=>{
  const html=page({type:'profile',id:'self'});
  assert.match(html,/data-community-form="profile"/);
  assert.match(html,/name="displayName"/);
  assert.match(html,/href="\/community\/contacts"/);
  assert.match(html,/Nox/);
  assert.doesNotMatch(html,/data-community-action="follow"/);
  assert.doesNotMatch(html,/data-community-action="contact-request"/);
});

test('another profile separates Follow from Contact request state and hides inaccessible posts',()=>{
  const html=page({type:'profile',id:'camille'});
  assert.match(html,/Camille Dumas/);
  assert.match(html,/data-community-action="unfollow"/);
  assert.match(html,/Demande envoyée/);
  assert.doesNotMatch(html,/Note privée de préparation/);
  assert.doesNotMatch(html,/Retour terrain réservé aux contacts/);
});

test('Contacts screen exposes received, sent, accepted and suggestion actions',()=>{
  const html=page({type:'contacts'});
  for(const title of ['Mes contacts','Demandes reçues','Demandes envoyées','Suggestions'])assert.ok(html.includes(title),title);
  assert.match(html,/data-community-action="accept-contact"/);
  assert.match(html,/data-community-action="refuse-contact"/);
  assert.match(html,/data-community-action="cancel-contact"/);
});

test('Contacts screen puts an add-contact search CTA before all relationship sections',()=>{
 const html=page({type:'contacts'},{query:'Alex'});
 const cta=html.indexOf('Ajouter un ami');
 assert.ok(cta>=0);
 for(const section of ['Mes contacts','Demandes reçues','Demandes envoyées','Suggestions'])assert.ok(cta<html.indexOf(section),section);
 assert.match(html,/data-community-form="contact-search"/);
 assert.match(html,/Alex Martin/);
 assert.match(html,/Conducteur cynophile/);
});

test('accepted Contact card exposes the independent Live authorization control and copy',()=>{
 const store=createCommunityStore({contacts:[{userIds:['self','alex']}],contactRequests:[],follows:[],notifications:[]});
 const html=page({type:'contacts'},{store});
 assert.match(html,/Autoriser l’accès Live/);
 assert.match(html,/Ce contact pourra voir vos sessions que vous choisissez de partager en Live/);
 assert.match(html,/data-community-permission="live_access_authorized"/);
});

test('composer defaults to private with no source fields selected and explicit confirmation',()=>{
  const source={type:'session',id:'session-1',label:'Session terminée · Nox',availableFields:['dog','distance','trackAge'],data:{dog:{id:'nox',name:'Nox'},distance:'850 m',trackAge:'00:12:00'}};
  const html=page({type:'new'},{source});
  assert.match(html,/Session terminée · Nox/);
  assert.match(html,/data-community-form="post-create"/);
  assert.match(html,/value="private" checked/);
  assert.match(html,/name="shareFields" value="dog"/);
  assert.doesNotMatch(html,/name="shareFields" value="dog" checked/);
  assert.match(html,/APERÇU/);
  assert.match(html,/Prévisualiser et continuer/);
  assert.match(html,/Confirmer la publication/);
});

test('shared post view only shows the explicit projection and is read-only',()=>{
  const store=createCommunityStore();
  const created=store.createPost({text:'Une trace',visibility:'community',source:{type:'track',id:'track-clairiere',data:{distance:'400 m',provenance:'Préparé manuellement',points:[{x:30,y:30},{x:90,y:70}],hidden:'secret'},fields:['distance','provenance','points']}});
  const html=page({type:'post',id:created.id},{store});
  assert.match(html,/400 m/);
  assert.match(html,/Préparé manuellement/);
  assert.match(html,/Lecture seule/);
  assert.doesNotMatch(html,/secret/);
  assert.match(html,/Partager la publication/);
  assert.match(html,/Partager la piste/);
});

test('a user cannot render a private post owned by somebody else',()=>{
  const store=createCommunityStore({viewerId:'lea'});
  const html=page({type:'post',id:'post-camille-private'},{store});
  assert.match(html,/Publication indisponible/);
  assert.doesNotMatch(html,/Note privée de préparation/);
});

test('search shows matching profile and track result types with visible relation actions',()=>{
  const html=page({type:'search'},{query:'Alex'});
  assert.match(html,/Alex Martin/);
  assert.match(html,/data-community-result="profile"/);
  const trackHtml=page({type:'search'},{query:'trace'});
  assert.match(trackHtml,/data-community-result="track"/);
});

test('accepted contacts expose access controls and keep removal secondary',()=>{
 const html=page({type:'contacts'});
 assert.match(html,/<details class="community-access-menu"><summary>Accès accordés à ce contact<\/summary>/);
 assert.match(html,/<details class="community-contact-menu"><summary[^>]*>Options<\/summary><div><button[^>]*data-community-action="remove-contact"/);
 assert.doesNotMatch(html,/<details class="community-access-menu" open/);
 assert.match(html,/aucun rôle Coaching/);
});

test('Prototype describes demo content only, never the real account Contacts view',()=>{
 const store=createCommunityStore();
 assert.match(page({type:'contacts'},{store}),/Prototype · contacts de démonstration/);
 const real=new Proxy(store,{get(target,key){return key==='getFriendshipStatus'?()=>({ready:true,loading:false,pending:false,message:''}):target[key];}});
 assert.doesNotMatch(page({type:'contacts'},{store:real}),/Prototype/);
 assert.doesNotMatch(page({type:'feed'},{store:real}),/Prototype/);
});

test('add friend search precedes requests and contacts for real accounts',()=>{const base=createCommunityStore();const store=new Proxy(base,{get(t,k){return k==='getFriendshipStatus'?()=>({message:'Synchronisé'}):t[k];}});const html=page({type:'contacts'},{store});const search=html.indexOf('community-contact-search');assert.ok(search>=0);for(const heading of ['Demandes reçues','Demandes envoyées','Mes contacts'])assert.ok(search<html.indexOf(heading),heading);assert.equal((html.match(/data-community-form="contact-search"/g)||[]).length,1);});

test('Community groups visible publications of one Coaching session with their map layers',()=>{
 const line=[{x:7,y:48},{x:7.01,y:48.01}],pose=[{x:7,y:48},{x:7.02,y:48.02}];
 const post=(id,authorId,role,map,visibility='contacts')=>({
  id,authorId,type:'session',text:'',visibility,likes:[],comments:[],
  attachment:{type:'session',sourceId:'coaching:shared',role,fields:{trackAge:'1572 min',...(map?{map}:{} )}}
 });
 const posts=[
  post('observer','o','observer'),
  post('driver','d','driver',{coordinateSpace:'wgs84',segments:[line]}),
  post('traceur','t','traceur',{coordinateSpace:'wgs84',segments:[],poseSegments:[pose],corridor:{provenance:'estimated',polygons:[[...pose,line[1]]]}}),
  post('private','self','coach',null,'private')
 ];
 const store={
  ...createCommunityStore(),
  getFeed:()=>posts,
  getProfile:id=>({id,displayName:({d:'Alice',t:'Bob',o:'Camille',self:'Privé'})[id]})
 };
 const html=page({type:'feed'},{store});
 assert.equal((html.match(/data-community-post=/g)||[]).length,2);
 for(const member of ['Alice · Conducteur','Bob · Traceur','Camille · Observateur'])assert.ok(html.includes(member));
 assert.match(html,/1 j 02 h 12 min/);
 assert.match(html,/&quot;poseSegments&quot;/);
 assert.match(html,/&quot;corridor&quot;/);
});

test('Coaching card identifies the initiator and every role when the reader only knows the observer',()=>{
 const post={
  id:'coaching-post',authorId:'driver',type:'session',text:'',visibility:'contacts',likes:[],comments:[],
  attachment:{type:'session',sourceId:'coaching:shared',role:'driver',fields:{title:'Coaching Bobby'}},
  coachingTeam:{initiator:'Sébastien Lobstein',participants:[
   {name:'Sébastien Lobstein',roles:['coach']},
   {name:'Alice Klein',roles:['driver','traceur']},
   {name:'Camille Dupont',roles:['observer']}
  ],via:['Camille Dupont']}
 };
 const store={...createCommunityStore(),getFeed:()=>[post],getVisiblePost:()=>post,
  getProfile:id=>({id,displayName:'Alice Klein'})};
 const html=page({type:'feed'},{store});
 assert.match(html,/Séance initiée par <strong>Sébastien Lobstein<\/strong>/);
 assert.match(html,/Alice Klein<\/strong> · Conducteur et Traceur/);
 assert.match(html,/Camille Dupont<\/strong> · Observateur/);
 assert.match(html,/Visible dans ton fil grâce à Camille Dupont/);
 assert.match(html,/data-community-action="like" data-post-id="coaching-post"/);
 const detail=page({type:'post',id:post.id},{store});
 assert.match(detail,/Séance initiée par <strong>Sébastien Lobstein<\/strong>/);
 assert.doesNotMatch(detail,/Visible dans ton fil/);
});
