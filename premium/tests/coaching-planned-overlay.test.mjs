import test from 'node:test';
import assert from 'node:assert/strict';
import {plannedSegments,communityOverlay} from '../src/coaching-planned-overlay.mjs';
import {CommunityScreen} from '../src/community-screen.mjs';
const a={latitude:48,longitude:7},b={latitude:48.01,longitude:7.02};
const projection={id:'s',mode:'normal',phase:'ARCHIVED',reference:{geometry:{provenance:'prepared-geographic',segments:[[a,b],[b,a]]}}};
const index={ownerId:'me',get:id=>id==='s'?projection:null};
const attachment={type:'session',sourceId:'coaching:s',fields:{distance:'2280 m',map:{coordinateSpace:'wgs84',segments:[[{x:7,y:48},{x:7.1,y:48.1}]]}}};
test('overlay keeps gaps, GPS metrics and publication intact',()=>{
 const before=structuredClone(attachment);
 const fields=communityOverlay(attachment,index,'me');
 assert.equal(fields.map.plannedSegments.length,2);
 assert.deepEqual(fields.map.plannedSegments[0][1],{x:7.02,y:48.01});
 assert.deepEqual(fields.map.segments,before.fields.map.segments);
 assert.equal(fields.distance,'2280 m');
 assert.deepEqual(attachment,before);
 assert.equal(plannedSegments(projection)[0][0].planned,true);
 assert.equal(a.planned,undefined);
});
test('no planned geometry without current authorization or for blind, active and invalid sessions',()=>{
 for(const changes of [{mode:'simple'},{mode:'double'},{phase:'SEARCH'},{phase:'CANCELLED'},{reference:null},{referenceStatus:'hidden'},{qa:true},{id:'other'},{reference:{geometry:{provenance:'prepared-geographic',segments:[[a,{latitude:91,longitude:0}]]}}}])
  assert.equal(communityOverlay(attachment,{...index,get:()=>({...projection,...changes})},'me'),attachment.fields);
 for(const other of [null,{...index,ownerId:'other'},{...index,error:()=>true},{...index,get:()=>null}])
  assert.equal(communityOverlay(attachment,other,'me'),attachment.fields);
 const hidden={...attachment,fields:{distance:'1 km'}};
 assert.equal(communityOverlay(hidden,index,'me'),hidden.fields);
});
test('existing post renders both routes only for authorized viewer',()=>{
 const post={id:'post',authorId:'me',likes:[],comments:[],visibility:'contacts',attachment,createdAt:'2026-12-19T13:00:00Z',text:''};
 const store={viewerId:'me',getVisiblePost:()=>post,getProfile:()=>({id:'me',displayName:'Test'})};
 const view=sessionIndex=>CommunityScreen({route:{type:'post',id:'post'},store,sessionIndex});
 assert.match(view(index),/plannedSegments/);
 assert.match(view(index),/Parcours prévu/);
 assert.doesNotMatch(view(null),/plannedSegments|Parcours prévu/);
});
import {archivePresentation} from '../src/archive-presentation.mjs';
test('archive thumbnail has both lines without moving actual start or changing distance',()=>{
 const start={latitude:48.2,longitude:7.3};
 const p={...projection,search:{provenance:'device-geolocation',segments:[[start,b]]}};
 const row={id:'s',distance:'2280 m'};
 const card=archivePresentation(row,{projection:p});
 assert.deepEqual(card.startPoint,start);
 assert.equal(card.distance,row.distance);
 assert.equal(card.thumbnailSegments.length,3);
 assert.equal(card.thumbnailSegments[0][0].planned,true);
 assert.equal(card.thumbnailSegments[2][0].planned,undefined);
 assert.equal(archivePresentation(row,{projection:{...p,mode:'double'}}).thumbnailSegments.length,1);
});
